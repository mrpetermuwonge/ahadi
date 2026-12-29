import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { requestCode } from '@/lib/services/auth';
import { api, jsonError } from '@/lib/web';
import { clientIp } from '@/lib/rateLimit';
import { humanCheck } from '@/lib/turnstile';

const Body = z.object({ kind: z.enum(['phone', 'email']), value: z.string().max(254), locale: z.string().max(5).optional(), human: z.string().max(2048).nullable().optional() });

/** Send a login code by email (or to a phone, when PHONE_MESSAGES=automatic). Checked for bots first. */
export const POST = api(async (req) => {
  const b = Body.parse(await req.json());
  const ip = clientIp(req);
  if (!(await humanCheck(b.human, ip))) return jsonError('human_check');
  const r = await requestCode(await getDb(), { kind: b.kind, value: b.value, locale: b.locale, ip });
  return NextResponse.json(r);
});
