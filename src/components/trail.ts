/** Which Ahadi pages this tab has shown, in order, so "Back" really goes to the page before this one. Browser only. */
const KEY = 'ahadi:trail';
/** Steps on the way to somewhere, never a place to go back to. */
const PASSING = /^\/(login|signup|start|pay\/|c\/|app\/account\/password)/;
const path = (u: string) => u.split('?')[0]!;

function read(): string[] {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && /^\/(?!\/)/.test(x)) : []; } catch { return []; }
}
function write(list: string[]) { try { sessionStorage.setItem(KEY, JSON.stringify(list.slice(-40))); } catch { /* storage blocked: Back uses its fixed page */ } }

export function arrived(here: string, byHistory: boolean) {
  const list = read();
  if (list.at(-1) === here) return;
  const seen = byHistory ? list.lastIndexOf(here) : -1;
  write(seen >= 0 ? list.slice(0, seen + 1) : [...list, here]);
}

/** Where "Back" leads from this page. `step` = it is exactly one step back in the browser. Null = use the fixed page. */
export function previous(here: string): { url: string; step: boolean } | null {
  const list = read();
  let dropped = 0;
  while (list.length && (path(list.at(-1)!) === path(here) || PASSING.test(list.at(-1)!))) { list.pop(); dropped++; }
  const url = list.at(-1);
  if (!url) return null;
  if (dropped === 1 && window.history.length > 1) return { url, step: true };
  write(list);
  return { url, step: false };
}

/** After logging out, Back must not lead into the account again. */
export function forgetTrail() { try { sessionStorage.removeItem(KEY); } catch { /* nothing stored */ } }
