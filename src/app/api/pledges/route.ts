import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { cookies } from 'next/headers';
import { createPledge, PledgeError } from '@/lib/services/pledges';
import { DEVICE_COOKIE, devicePhone, requireVerifiedForPledge } from '@/lib/services/pledgerAccess';
import { normalizePhone } from '@/lib/phone';
import { api, jsonError } from '@/lib/web';
import { manualMode } from '@/lib/mode';
import { clientIp } from '@/lib/rateLimit';
import { humanCheck } from '@/lib/turnstile';
import { getSettings } from '@/lib/settings';
import { withinLimit } from '@/lib/limits';
import { SAVED_COOKIE, SAVED_DAYS, savePledge } from '@/lib/services/savedPledges';

const Body = z.object({
  eventId: z.string().max(40),
  name: z.string().max(80),
  phone: z.string().max(30),
  amount: z.number().int().positive().max(1e12),
  message: z.string().max(280).nullable().optional(),
  anonymous: z.boolean(),
  payPlan: z.enum(['now', 'part', 'later']),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  consent: z.boolean(),
  locale: z.enum(['en', 'lg', 'sw']).optional(),
  requestKey: z.string().regex(/^[a-f0-9]{32}$/).optional(),
  human: z.string().max(2048).nullable().optional(),
});

/** Public: create a pledge. No account needed. */
export const POST = api(async (req) => {
  const b = Body.parse(await req.json());
  const db = await getDb();
  if (manualMode()) {
    // No code: the number is confirmed later from a link the organizer sends to it.
    const ip = clientIp(req);
    // A resend of the same form (double tap, dropped connection) already passed the checks once.
    const repeat = b.requestKey ? (await db.query('SELECT 1 FROM pledges WHERE request_key=$1', [b.requestKey])).length > 0 : false;
    if (!repeat) {
      if (!(await humanCheck(b.human, ip))) return jsonError('human_check');
      const s = await getSettings(db);
      if (ip !== 'local' && !(await withinLimit(db, 'pledge_ip', ip, s.pledges_per_ip_per_hour, 3600))) return jsonError('too_many_pledges_ip', 429);
    }
    const r = await createPledge(db, { ...b, message: b.message ?? null, dueDate: b.dueDate ?? null });
    const jar = await cookies();
    const saved = await savePledge(db, jar.get(SAVED_COOKIE)?.value, r.pledge.id);
    jar.set(SAVED_COOKIE, saved, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SAVED_DAYS * 86400 });
    return NextResponse.json({ token: r.pledge.access_token });
  }
  // Every pledge needs a fresh one-time code for this exact number (verified in the last 15 minutes).
  const useUp = await requireVerifiedForPledge(db, (await cookies()).get(DEVICE_COOKIE)?.value, b.phone);
  try {
    const r = await createPledge(db, { ...b, message: b.message ?? null, dueDate: b.dueDate ?? null });
    await useUp(); // one code, one pledge: the next pledge needs a new code
    return NextResponse.json({ token: r.pledge.access_token });
  } catch (e) {
    // Same number already pledged here. If THIS device has proved it owns the number, take them to
    // their existing pledge; otherwise reveal nothing (the link was sent to the phone itself).
    if (e instanceof PledgeError && e.code === 'duplicate') {
      const proved = await devicePhone(db, (await cookies()).get(DEVICE_COOKIE)?.value);
      const phone = normalizePhone(b.phone);
      if (proved && phone && proved === phone) {
        const [p] = await db.query(
          `SELECT pg.access_token FROM pledges pg JOIN pledgers pl ON pl.id=pg.pledger_id WHERE pg.event_id=$1 AND pl.phone=$2`,
          [b.eventId, phone],
        );
        if (p) throw new PledgeError('duplicate', { token: p.access_token });
      }
    }
    throw e;
  }
});
