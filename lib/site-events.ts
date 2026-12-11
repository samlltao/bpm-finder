export type UpgradeReason = 'cloud_saved_readings' | 'single_file_batch_limit';

export type SiteEvent =
  | { name: 'file_select' }
  | { name: 'page_view'; props: { entrance: boolean } }
  | { name: 'task_start' | 'task_complete'; props: { attempt_id: string } }
  | { name: 'task_error'; props: { attempt_id: string; reason: 'invalid_offset' | 'decode_error' | 'analysis_error' } }
  | { name: 'export' }
  | { name: 'paywall_shown'; props: { reason: UpgradeReason } };

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: string }[];
  }
}

export function newAttemptId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function reportSiteEvent(event: SiteEvent) {
  const { pathname: path } = window.location;
  (window.__shipsiteEvents ??= []).push({ name: event.name, path, at: new Date().toISOString() });
  const url = '/api/_site/events';
  const body = JSON.stringify({ ...event, path });
  if (navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' }))) return;
  void fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true,
  }).then(response => response.body?.cancel()).catch(() => {});
}
