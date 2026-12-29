import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { answerConfirm } from '@/lib/services/pledgeConfirm';
import { SAVED_COOKIE, SAVED_DAYS, savePledge } from '@/lib/services/savedPledges';
import { api } from '@/lib/web';

/** The answer to a confirm link. Only this POST (the button) changes anything; opening the page never does. */
export const POST = api(async (req, ctx: { params: Promise<{ token: string }> }) => {
  const { token } = await ctx.params;
  const { yes } = z.object({ yes: z.boolean() }).parse(await req.json());
  const db = await getDb();
  const r = await answerConfirm(db, token, yes);
  if (r.state === 'confirmed') {
    const jar = await cookies();
    const saved = await savePledge(db, jar.get(SAVED_COOKIE)?.value, r.pledgeId);
    jar.set(SAVED_COOKIE, saved, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SAVED_DAYS * 86400 });
  }
  return NextResponse.json({ state: r.state, pledgeToken: r.pledgeToken });
});
