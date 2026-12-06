export const accountJson = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export const accountError = (error, status, headers) => accountJson({ error }, status, headers);
export const sameOrigin = request => request.headers.get('Origin') === new URL(request.url).origin;
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The account ID is always obtained from the session, never the request body.
export const activePlus = `EXISTS (SELECT 1 FROM subscriptions WHERE account_id = ? AND tier_id IN ('plus', 'plus-year') AND status = 'active' AND current_period_end > unixepoch())`;

export async function readAccountJson(request, maxBytes = 4096) {
  if (Number(request.headers.get('Content-Length')) > maxBytes) return { tooLarge: true };
  if (!request.body || request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return {};
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return { tooLarge: true };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { data: JSON.parse(text + decoder.decode()) };
  } catch {
    await reader.cancel().catch(() => {});
    return {};
  } finally {
    reader.releaseLock();
  }
}
