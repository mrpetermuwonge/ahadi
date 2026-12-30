import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { setPassword } from '@/lib/services/passwords';
import { api, apiUser, SESSION_COOKIE } from '@/lib/web';

const Body = z.object({ password: z.string().max(200) });

/** Choose or change the password of the logged-in account (needs a recent emailed code). */
export const POST = api(async (req) => {
  const user = await apiUser();
  const { password } = Body.parse(await req.json());
  const r = await setPassword(await getDb(), user as any, (await cookies()).get(SESSION_COOKIE)?.value ?? '', password);
  return NextResponse.json({ ok: true, ...r });
});
