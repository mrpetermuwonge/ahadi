import QRCode from 'qrcode';
import { APP_URL } from '@/lib/config';

export const dynamic = 'force-dynamic';

/** QR code of a public event link, for the share window. Only ever leads to our own event pages. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return new Response('Not found', { status: 404 });
  const svg = await QRCode.toString(`${APP_URL()}/e/${slug}`, { type: 'svg', margin: 2, width: 320, color: { dark: '#0D5C54', light: '#FFFFFF' } });
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' } });
}
