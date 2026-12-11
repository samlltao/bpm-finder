const pages = new Set(['/', '/pricing/', '/contact/', '/privacy/', '/terms/']);
const fields = {
  file_select: [], page_view: ['entrance'], task_start: ['attempt_id', 'retry'], task_complete: ['attempt_id'],
  task_error: ['attempt_id', 'reason'], export: [], price_view: [], paywall_shown: [],
  tool_job: ['outcome', 'reason', 'ms', 'lane', 'dur_s', 'fmt', 'next'],
};
const valid = {
  entrance: x => typeof x === 'boolean', retry: x => typeof x === 'boolean',
  attempt_id: x => typeof x === 'string' && /^[a-f0-9]{16}$/.test(x),
  reason: x => ['unsupported_format','decode_error','invalid_offset','analysis_error'].includes(x),
  outcome: x => ['ok','error','stopped'].includes(x), lane: x => x === 'device',
  fmt: x => ['mp3','wav','ogg','m4a','aac','flac','opus','aif','aiff','webm','other'].includes(x),
  next: x => ['play','download','adjust','retry','another','leave'].includes(x),
  ms: x => Number.isSafeInteger(x) && x >= 0 && x <= 86400000,
  dur_s: x => Number.isSafeInteger(x) && x >= 0 && x <= 86400000,
};
export async function receiveEvent(req, env) {
  const reply = (status, error) => Response.json(error ? {error} : {ok:true}, {status, headers:{'Cache-Control':'no-store'}});
  if (req.method !== 'POST') return reply(405, 'method_not_allowed');
  if (req.headers.get('Origin') && req.headers.get('Origin') !== new URL(req.url).origin) return reply(403, 'invalid_origin');
  if (!env.DB) return reply(503, 'storage_unavailable');
  let body;
  try {
    const reader = req.body?.getReader();
    const decoder = new TextDecoder();
    let raw = '', size = 0;
    if (!reader) return reply(400, 'invalid_event');
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > 2048) { await reader.cancel(); return reply(413, 'body_too_large'); }
      raw += decoder.decode(value, {stream:true});
    }
    body = JSON.parse(raw + decoder.decode());
  } catch { return reply(400, 'invalid_event'); }
  if (!body || !Object.hasOwn(fields, body.name) || !pages.has(body.path)) return reply(400, 'invalid_event');
  const isPaywall = body.name === 'paywall_shown';
  if (isPaywall && (body.path !== '/' || !['cloud_saved_readings', 'single_file_batch_limit'].includes(body.props?.reason))) {
    return reply(400, 'invalid_event');
  }
  const props = isPaywall ? { reason: body.props.reason } : {};
  for (const key of fields[body.name]) {
    const value = body.props?.[key];
    if (valid[key](value)) props[key] = value;
  }
  const id = 'evt_' + Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2,'0')).join('');
  try {
    await env.DB.prepare('INSERT INTO shipsite_events (id,name,path,props,occurred_at) VALUES (?,?,?,?,?)')
      .bind(id,body.name,body.path,JSON.stringify(props),new Date().toISOString()).run();
  } catch { return reply(503, 'storage_unavailable'); }
  return reply(200);
}
