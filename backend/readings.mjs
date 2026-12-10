import { sessionAccount } from './auth.mjs';
import { accountJson, accountError, activePlus, sameOrigin, readAccountJson, uuidPattern } from './account-data.mjs';

const fields = ['id', 'bpm', 'key', 'tempo_mode', 'start_ms', 'end_ms'];
const musicalKey = /^(?:C#?|D#?|E|F#?|G#?|A#?|B) (?:major|minor)$/;
const entitlement = (db, account) => db.prepare(`SELECT ${activePlus} AS allowed`).bind(account);

async function list(request, db, account) {
  const query = new URL(request.url).searchParams;
  const limitText = query.get('limit') ?? '50';
  const cursor = query.get('cursor');
  if ([...query.keys()].some(key => key !== 'limit' && key !== 'cursor') || query.getAll('limit').length > 1 || query.getAll('cursor').length > 1 || !/^[1-9][0-9]{0,2}$/.test(limitText) || Number(limitText) > 100) return accountError('invalid_query', 400);
  const limit = Number(limitText);
  let after = [];
  if (cursor !== null) {
    const [time, id, extra] = cursor.split('.');
    if (cursor.length > 53 || extra !== undefined || !/^\d{1,16}$/.test(time) || !Number.isSafeInteger(Number(time)) || !id || !uuidPattern.test(id)) return accountError('invalid_query', 400);
    after = [Number(time), id.toLowerCase()];
  }
  const [access, page] = await db.batch([
    entitlement(db, account),
    db.prepare(`SELECT id, bpm, key, tempo_mode, start_ms, end_ms, created_at FROM readings WHERE account_id = ? AND ${activePlus} ${after.length ? 'AND (created_at, id) < (?, ?)' : ''} ORDER BY created_at DESC, id DESC LIMIT ?`).bind(account, account, ...after, limit + 1),
  ]);
  if (!access.results[0].allowed) return accountError('plus_required', 403);
  const items = page.results.slice(0, limit);
  const last = items.at(-1);
  return accountJson({ items, next_cursor: page.results.length > limit ? `${last.created_at}.${last.id}` : null });
}

async function save(request, db, account) {
  const { data, tooLarge } = await readAccountJson(request);
  if (tooLarge) return accountError('body_too_large', 413);
  if (!data || typeof data !== 'object' || Object.keys(data).length !== fields.length || !fields.every(field => Object.hasOwn(data, field)) || typeof data.id !== 'string' || !uuidPattern.test(data.id) || !Number.isFinite(data.bpm) || data.bpm <= 0 || (data.key !== null && (typeof data.key !== 'string' || !musicalKey.test(data.key))) || !['half', 'original', 'double'].includes(data.tempo_mode) || !Number.isSafeInteger(data.start_ms) || data.start_ms < 0 || !Number.isSafeInteger(data.end_ms) || data.end_ms <= data.start_ms) return accountError('invalid_reading', 400);
  data.id = data.id.toLowerCase();
  const [access, , existing] = await db.batch([
    entitlement(db, account),
    db.prepare(`INSERT INTO readings (account_id, id, bpm, key, tempo_mode, start_ms, end_ms, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${activePlus}
      AND (SELECT COUNT(*) FROM readings WHERE account_id = ?) < 3000
      ON CONFLICT(account_id, id) DO NOTHING`).bind(account, ...fields.map(field => data[field]), Date.now(), account, account),
    db.prepare(`SELECT id, bpm, key, tempo_mode, start_ms, end_ms FROM readings WHERE account_id = ? AND id = ? AND ${activePlus}`).bind(account, data.id, account),
  ]);
  if (!access.results[0].allowed) return accountError('plus_required', 403);
  const row = existing.results[0];
  if (!row) return accountError('saved_readings_limit', 409);
  if (!fields.every(field => row[field] === data[field])) return accountError('reading_id_conflict', 409);
  return accountJson({ id: row.id });
}

async function remove(db, account, id) {
  if (!uuidPattern.test(id)) return accountError('invalid_id', 400);
  const [access] = await db.batch([
    entitlement(db, account),
    db.prepare(`DELETE FROM readings WHERE account_id = ? AND id = ? AND ${activePlus}`).bind(account, id.toLowerCase(), account),
  ]);
  return access.results[0].allowed ? accountJson({ ok: true }) : accountError('plus_required', 403);
}

export async function handleReadings(request, env) {
  const path = new URL(request.url).pathname;
  const collection = path === '/api/readings';
  const id = /^\/api\/readings\/([^/]+)$/.exec(path)?.[1];
  if (!collection && !id) return accountError('not_found', 404);
  const { method } = request;
  if (collection ? method !== 'GET' && method !== 'POST' : method !== 'DELETE') return accountError('method_not_allowed', 405, { Allow: collection ? 'GET, POST' : 'DELETE' });
  try {
    const account = await sessionAccount(request, env);
    if (!account) return accountError('sign_in_required', 401);
    if (method !== 'GET' && !sameOrigin(request)) return accountError('invalid_origin', 403);
    if (method === 'GET') return await list(request, env.DB, account);
    if (method === 'POST') return await save(request, env.DB, account);
    return await remove(env.DB, account, id);
  } catch (error) {
    console.error('Saved readings database operation failed', error?.name);
    return accountError('database_unavailable', 503);
  }
}
