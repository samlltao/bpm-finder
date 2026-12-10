const maxBytes = 32 * 1024;
const hour = 3600;
const tooLarge = Symbol('body_too_large');
const encoder = new TextEncoder();
const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

const reply = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

async function readBody(request) {
  if (Number(request.headers.get('Content-Length')) > maxBytes) return tooLarge;
  if (!request.body) throw new Error('Empty request');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return tooLarge;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function receiveContact(request, env) {
  if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  const origin = request.headers.get('Origin');
  if ((origin !== null && origin !== new URL(request.url).origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return reply({ error: 'invalid_origin' }, 403);
  }
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply({ error: 'invalid_input' }, 400);
  }

  let body;
  try { body = await readBody(request); }
  catch { return reply({ error: 'invalid_input' }, 400); }
  if (body === tooLarge) return reply({ error: 'body_too_large' }, 413);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({ error: 'invalid_input' }, 400);
  const field = (name) => typeof body[name] === 'string' ? body[name].trim() : '';
  const name = field('name');
  const email = field('email');
  const message = field('message');
  const subject = field('subject');
  if (!name || name.length > 100 || !message || message.length > 4000 || subject.length > 160 ||
      (body.subject !== undefined && typeof body.subject !== 'string') || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reply({ error: 'invalid_input' }, 400);
  }
  if (!env.DB) return reply({ error: 'database_unavailable' }, 503);

  const now = Math.floor(Date.now() / 1000);
  const window = now - now % hour;
  const visit = env.SHIPSITE_ENVIRONMENT === 'preview' && request.headers.get('x-shipsite-qa-visit');
  const source = visit && /^[\w.-]{1,128}$/.test(visit) ? `qa:${visit}` : `ip:${request.headers.get('CF-Connecting-IP') || 'unknown'}`;
  const key = hex(await crypto.subtle.digest('SHA-256', encoder.encode(`contact:${window}:${source}`)));
  try {
    const [, quota] = await env.DB.batch([
      env.DB.prepare('DELETE FROM rate_limits WHERE expires_at <= ?').bind(now),
      env.DB.prepare(`INSERT INTO rate_limits (scope, subject_key, window_start, count, expires_at)
        VALUES ('contact', ?, ?, 1, ?)
        ON CONFLICT(scope,subject_key,window_start) DO UPDATE SET count = count + 1 WHERE count < 5
        RETURNING count`).bind(key, window, window + hour),
    ]);
    if (!quota.results.length) return reply({ error: 'rate_limited' }, 429, { 'Retry-After': String(window + hour - now) });
    const id = `msg_${hex(crypto.getRandomValues(new Uint8Array(8)))}`;
    await env.DB.prepare('INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)')
      .bind(id, '/contact/', JSON.stringify({ name, email, message, ...(subject && { subject }) }), new Date().toISOString()).run();
    return reply({ ok: true });
  } catch {
    return reply({ error: 'database_unavailable' }, 503);
  }
}
