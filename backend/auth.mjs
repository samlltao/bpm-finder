const sessionSeconds = 30 * 24 * 3600;
const stateSeconds = 600;
const sessionName = '__Host-bpm_session';
const nonceName = '__Host-bpm_oauth';
const callbackPath = '/api/auth/google/callback';
const now = () => Math.floor(Date.now() / 1000);
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}
const tokenFormat = /^[\w-]{43}$/;
const cookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
function readCookie(request, name) {
  return (request.headers.get('Cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1) || '';
}
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const failure = (error, status) => json({ error }, status);
function redirect(location, status, ...cookies) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status, headers });
}
export function authReady(env) {
  return Boolean(env.DB && env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
}
function returnTarget(value) {
  if (value === '/' || value === '/pricing/' || value === '/api/pay/checkout?plan=plus' || value === '/api/pay/checkout?plan=plus-year') return value;
  return null;
}
export async function sessionAccount(request, env) {
  const token = readCookie(request, sessionName);
  if (!tokenFormat.test(token)) return null;
  if (!env.DB) throw new Error('D1 unavailable');
  const row = await env.DB.prepare('SELECT account_id FROM auth_sessions WHERE token_hash = ? AND expires_at > ?').bind(await digest(token), now()).first();
  return row?.account_id ?? null;
}
async function permittedAttempt(request, env, action) {
  const window = Math.floor(now() / stateSeconds);
  const address = request.headers.get('CF-Connecting-IP') || 'local';
  const key = await digest(`${env.GOOGLE_CLIENT_SECRET}:${window}:${address}`);
  const [, result] = await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_rate_limits WHERE window < ?').bind(window),
    env.DB.prepare('INSERT INTO auth_rate_limits (action, source_hash, window, hits) VALUES (?, ?, ?, 1) ON CONFLICT(action, source_hash, window) DO UPDATE SET hits = hits + 1 WHERE hits < 10 RETURNING hits').bind(action, key, window),
  ]);
  return Boolean(result.results.length);
}
async function start(request, env, url) {
  const target = returnTarget(url.searchParams.get('return_to') ?? '/');
  if (!target) return failure('invalid_return_to', 400);
  if (!authReady(env)) {
    if (request.headers.get('Accept')?.includes('text/html')) return redirect('/pricing/', 302);
    return failure('google_auth_not_configured', 409);
  }
  if (!await permittedAttempt(request, env, 'start')) return failure('rate_limited', 429);
  const state = random(), nonce = random(), verifier = random();
  const [stateHash, nonceHash, challenge] = await Promise.all([digest(state), digest(nonce), digest(verifier)]);
  const time = now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_oauth_states WHERE expires_at <= ?').bind(time),
    env.DB.prepare('INSERT INTO auth_oauth_states (state_hash, browser_nonce_hash, pkce_verifier, return_to, expires_at) VALUES (?, ?, ?, ?, ?)').bind(stateHash, nonceHash, verifier, target, time + stateSeconds),
  ]);
  const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  google.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + callbackPath, response_type: 'code', scope: 'openid', state, code_challenge: challenge, code_challenge_method: 'S256' });
  return redirect(google.href, 302, cookie(nonceName, nonce, stateSeconds));
}
async function googleSubject(code, verifier, origin, env) {
  // Never forward OAuth credentials to a redirect; the ok checks reject 3xx.
  const token = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: origin + callbackPath, grant_type: 'authorization_code', code_verifier: verifier }),
  });
  if (!token.ok) return null;
  const { access_token: accessToken } = await token.json();
  if (typeof accessToken !== 'string' || !accessToken) return null;
  const profile = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${accessToken}` }, redirect: 'manual', signal: AbortSignal.timeout(8000) });
  if (!profile.ok) return null;
  const { sub } = await profile.json();
  return typeof sub === 'string' && sub.length > 0 && sub.length <= 255 ? sub : null;
}
async function callback(request, env, url) {
  const state = url.searchParams.get('state') || '';
  const nonce = readCookie(request, nonceName);
  if (!tokenFormat.test(state) || !tokenFormat.test(nonce)) return failure('invalid_oauth_state', 400);
  if (!authReady(env)) return failure('google_not_connected', 503);
  if (!await permittedAttempt(request, env, 'callback')) return failure('rate_limited', 429);
  const consumed = await env.DB.prepare('DELETE FROM auth_oauth_states WHERE state_hash = ? AND browser_nonce_hash = ? AND expires_at > ? RETURNING pkce_verifier, return_to').bind(await digest(state), await digest(nonce), now()).first();
  if (!consumed) return failure('invalid_oauth_state', 400);
  const clearNonce = cookie(nonceName, '', 0);
  if (url.searchParams.has('error')) {
    const path = consumed.return_to.startsWith('/api/') ? '/pricing/' : consumed.return_to;
    return redirect(`${path}?sign_in=cancelled`, 303, clearNonce);
  }
  const code = url.searchParams.get('code');
  if (!code || code.length > 2048) return failure('invalid_oauth_response', 400);
  let subject;
  try { subject = await googleSubject(code, consumed.pkce_verifier, url.origin, env); }
  catch { return failure('google_unavailable', 502); }
  if (!subject) return failure('google_unavailable', 502);
  const token = random();
  const time = now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO accounts (id, google_sub, created_at) VALUES (?, ?, ?) ON CONFLICT(google_sub) DO NOTHING').bind(crypto.randomUUID(), subject, time),
    env.DB.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').bind(time),
    env.DB.prepare('INSERT INTO auth_sessions (token_hash, account_id, expires_at) SELECT ?, id, ? FROM accounts WHERE google_sub = ?').bind(await digest(token), time + sessionSeconds, subject),
  ]);
  return redirect(consumed.return_to, 303, clearNonce, cookie(sessionName, token, sessionSeconds));
}
export async function handleAuth(request, env) {
  const url = new URL(request.url);
  const endpoint = url.pathname;
  const methods = { '/api/auth/config': 'GET', '/api/auth/google/start': 'GET', [callbackPath]: 'GET', '/api/auth/me': 'GET', '/api/auth/logout': 'POST' };
  if (!Object.hasOwn(methods, endpoint)) return failure('not_found', 404);
  if (request.method !== methods[endpoint]) return json({ error: 'method_not_allowed' }, 405, { Allow: methods[endpoint] });
  try {
    switch (endpoint) {
      case '/api/auth/config': return json({ sign_in_ready: authReady(env) });
      case '/api/auth/google/start': return await start(request, env, url);
      case callbackPath: return await callback(request, env, url);
      case '/api/auth/me': {
        const accountId = await sessionAccount(request, env);
        return json({ signed_in: Boolean(accountId), account_id: accountId, plan: 'free' });
      }
      case '/api/auth/logout': {
        if (request.headers.get('Origin') !== url.origin) return failure('invalid_origin', 403);
        const token = readCookie(request, sessionName);
        if (tokenFormat.test(token)) await env.DB.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').bind(await digest(token)).run();
        return json({ signed_in: false }, 200, { 'Set-Cookie': cookie(sessionName, '', 0) });
      }
    }
  } catch {
    return failure('database_unavailable', 503);
  }
}
