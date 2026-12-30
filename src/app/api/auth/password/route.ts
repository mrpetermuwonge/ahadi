import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { loginWithPassword } from '@/lib/services/passwords';
import { api, jsonError, setSessionCookie, TRUST_COOKIE } from '@/lib/web';
import { clientIp } from '@/lib/rateLimit';
import { humanCheck } from '@/lib/turnstile';

const Body = z.object({
  email: z.string().max(254),
  password: z.string().min(1).max(200),
  shared: z.boolean().optional(),
  locale: z.string().max(5).optional(),
  human: z.string().max(2048).nullable().optional(),
  next: z.string().max(200).regex(/^\/(?!\/)/).nullable().optional(),
});

/** Email and password. Logs in on a known browser; otherwise sends a code, checked by /api/auth/verify. */
export const POST = api(async (req) => {
  const b = Body.parse(await req.json());
  const ip = clientIp(req);
  if (!(await humanCheck(b.human, ip))) return jsonError('human_check');
  const r = await loginWithPassword(await getDb(), { ...b, ip, device: (await cookies()).get(TRUST_COOKIE)?.value });
  if (!('token' in r)) return NextResponse.json(r);
  const res = NextResponse.json({ ok: true, redirect: b.next ?? '/app' });
  setSessionCookie(res, r.token);
  return res;
});
