import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { retryPayment } from '@/lib/services/payments';
import { api } from '@/lib/web';

/** Safe retry / resend prompt. Cannot double-charge: see retryPayment. */
export const POST = api(async (_req, __ctx: { params: Promise<{ id: string }> }) => {
  const params = await __ctx.params;
  const p = await retryPayment(await getDb(), params.id);
  return NextResponse.json({ id: p.id, status: p.status, redirectUrl: p.status === 'pending' ? p.redirect_url : null });
});
