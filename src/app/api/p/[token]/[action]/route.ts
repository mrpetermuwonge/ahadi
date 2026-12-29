import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { deletePledgerData, exportPledgerData, pledgerChangeAmount } from '@/lib/services/pledges';
import { DEVICE_COOKIE, canViewPledge } from '@/lib/services/pledgerAccess';
import { confirmRecordedPledge, disputeRecordedPledge } from '@/lib/services/committeePledges';
import { api, jsonError } from '@/lib/web';
import { manualMode } from '@/lib/mode';

/**
 * Pledger self-service on their personal page: change amount, export or delete data.
 * Same rule as the page itself: only with a fresh code-verification for the pledge's own number.
 */
async function allowed(token: string) {
  return canViewPledge(await getDb(), (await cookies()).get(DEVICE_COOKIE)?.value, token);
}

export const POST = api(async (req, __ctx: { params: Promise<{ token: string; action: string }> }) => {
  const params = await __ctx.params;
  const db = await getDb();
  const { token, action } = params;
  if (!(await allowed(token))) return jsonError('verify_required', 403);
  if (action === 'change') {
    const { amount } = z.object({ amount: z.number().int().positive().max(1e12) }).parse(await req.json());
    return NextResponse.json(await pledgerChangeAmount(db, token, amount));
  }
  // Links get forwarded. Confirming needs the separate link sent to the number; removing data needs Ahadi support.
  if (manualMode()) return jsonError(action === 'delete' ? 'ask_support' : 'use_confirm_link', 403);
  if (action === 'confirm') return NextResponse.json(await confirmRecordedPledge(db, token));
  if (action === 'dispute') return NextResponse.json(await disputeRecordedPledge(db, token));
  if (action === 'delete') {
    await deletePledgerData(db, token);
    return NextResponse.json({ ok: true });
  }
  return jsonError('not_found', 404);
});

export const GET = api(async (_req, __ctx: { params: Promise<{ token: string; action: string }> }) => {
  const params = await __ctx.params;
  if (params.action !== 'export') return jsonError('not_found', 404);
  if (manualMode()) return jsonError('ask_support', 403);
  if (!(await allowed(params.token))) return jsonError('verify_required', 403);
  const data = await exportPledgerData(await getDb(), params.token);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="my-ahadi-data.json"' },
  });
});
