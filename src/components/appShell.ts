/** Small helpers shared by the install sheet, the update bar and the error page. Browser only. */

/**
 * Is the person in the middle of something? Then nothing may cover the page or reload it: pledging, paying,
 * "Confirm it's you", a sheet of ours, or a field they are typing in.
 */
export function isBusy(): boolean {
  if (/^\/(pay|mock-gateway|login|c|join)(\/|$)/.test(location.pathname)) return true;
  // The pledge form is a dialog too, but its thank-you screen (data-thanks) is a good moment.
  if ([...document.querySelectorAll('[data-busy], [role="dialog"][aria-modal="true"]')].some((el) => !el.querySelector('[data-thanks]'))) return true;
  const a = document.activeElement;
  return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !!(a as HTMLInputElement).value;
}

const OLD_FILES = /ChunkLoadError|Loading (CSS )?chunk|Failed to load chunk|dynamically imported module|Importing a module script failed/i;

/**
 * After a deployment an open page can ask for files that no longer exist. Reload to get the new version, but never
 * twice within a minute, so a real fault can not become an endless loop.
 */
export function reloadForOldFiles(error: unknown): boolean {
  const e = error as { name?: string; message?: string } | null;
  if (!OLD_FILES.test(`${e?.name ?? ''} ${e?.message ?? String(error)}`)) return false;
  try {
    const last = Number(sessionStorage.getItem('ahadi-reloaded') ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem('ahadi-reloaded', String(Date.now()));
  } catch {
    return false; // can not remember it, so do not risk a loop
  }
  location.reload();
  return true;
}

/** Opened from the home screen or the Android app, not in a browser tab. */
export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true || document.referrer.startsWith('android-app://');

/** -1, 0 or 1, comparing 1.9 < 1.10. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}
