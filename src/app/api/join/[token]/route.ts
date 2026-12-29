import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { claimInvite } from '@/lib/services/memberInvites';
import { api, apiUser } from '@/lib/web';

/** A logged-in person accepts a committee invite. They still have no access until the organizer approves. */
export const POST = api(async (_req, ctx: { params: Promise<{ token: string }> }) => {
  const { token } = await ctx.params;
  const user = await apiUser();
  const r = await claimInvite(await getDb(), token, { id: user.id, name: user.name, email: user.email });
  return NextResponse.json({ state: r.state });
});
