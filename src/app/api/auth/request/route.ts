import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { normalizeEmail, requestCode } from '@/lib/services/auth';
import { passwordProblem } from '@/lib/services/passwords';
import { api, jsonError } from '@/lib/web';
import { clientIp } from '@/lib/rateLimit';
import { humanCheck } from '@/lib/turnstile';

const Body = z.object({ kind: z.enum(['phone', 'email']), value: z.string().max(254), locale: z.string().max(5).optional(), human: z.string().max(2048).nullable().optional(), newPassword: z.string().max(200).optional() });

/** Send a login code by email (or to a phone, when PHONE_MESSAGES=automatic). Checked for bots first. */
export const POST = api(async (req) => {
  const b = Body.parse(await req.json());
  const ip = clientIp(req);
  if (!(await humanCheck(b.human, ip))) return jsonError('human_check');
  // Creating an account: say at once when the password will not do, before an email is used. It is not kept here.
  if (b.newPassword !== undefined) {
    const problem = passwordProblem(b.newPassword, normalizeEmail(b.value));
    if (problem) return jsonError(problem);
  }
  const r = await requestCode(await getDb(), { kind: b.kind, value: b.value, locale: b.locale, ip });
  return NextResponse.json(r);
});
