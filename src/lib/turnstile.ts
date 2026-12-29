/**
 * Cloudflare Turnstile: tells people from bots without puzzles. Used before anything a stranger could abuse:
 * sending a login email, making a pledge, asking for a link.
 * Needs TURNSTILE_SITE_KEY (public) and TURNSTILE_SECRET_KEY (secret). Without them the check is off and the other
 * limits still apply; Admin → System shows a warning.
 */
export const turnstileSiteKey = () => (process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SITE_KEY) || null;

export async function humanCheck(token: string | null | undefined, ip: string): Promise<boolean> {
  if (!turnstileSiteKey()) return true;
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: process.env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip === 'local' ? undefined : ip }),
    });
    const j: any = await res.json().catch(() => ({}));
    return j?.success === true;
  } catch {
    return false;
  }
}
