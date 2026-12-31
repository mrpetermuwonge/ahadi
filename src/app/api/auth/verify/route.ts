import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { smartLogin } from '@/lib/services/login';
import { DEVICE_COOKIE, VERIFY_MINUTES } from '@/lib/services/pledgerAccess';
import { api, setSessionCookie, setTrustCookie } from '@/lib/web';

const Body = z.object({
  kind: z.enum(['phone', 'email']),
  value: z.string().max(254),
  code: z.string().max(6),
  intent: z.enum(['auto', 'organizer']).optional(),
  shared: z.boolean().optional(),
  newPassword: z.boolean().optional(),
  // From "Create your account".
  name: z.string().max(80).optional(),
  password: z.string().max(200).optional(),
  next: z.string().max(200).regex(/^\/(?!\/)/).nullable().optional(),
});

/** Check the login code and send the person to the right portal (organizer dashboard or pledger portal). */
export const POST = api(async (req) => {
  const b = Body.parse(await req.json());
  const r = await smartLogin(await getDb(), { kind: b.kind, value: b.value, code: b.code, intent: b.intent ?? 'auto', next: b.next ?? null, shared: b.shared, newPassword: b.newPassword, name: b.name, password: b.password });
  const res = NextResponse.json({ ok: true, portal: r.portal, redirect: r.redirect });
  const secure = process.env.NODE_ENV === 'production';
  if (r.portal === 'organizer') {
    setSessionCookie(res, r.sessionToken, b.shared);
    setTrustCookie(res, r.deviceToken);
  } else {
    res.cookies.set(DEVICE_COOKIE, r.pledgerToken, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: VERIFY_MINUTES * 60 });
  }
  return res;
});
