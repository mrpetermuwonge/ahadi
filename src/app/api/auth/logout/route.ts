import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb } from '@/lib/db';
import { logout, userFromToken } from '@/lib/services/auth';
import { api, SESSION_COOKIE } from '@/lib/web';

/** Log out. `ifShared` (sent by the homepage) only ends a login made with "This is a shared phone". */
export const POST = api(async (req) => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const { ifShared } = await req.json().catch(() => ({}));
  if (ifShared) {
    const u = await userFromToken(await getDb(), token);
    if (!u?.session_shared) return NextResponse.json({ ok: true, ended: false });
  }
  if (token) await logout(await getDb(), token);
  const res = NextResponse.json({ ok: true, ended: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
});
