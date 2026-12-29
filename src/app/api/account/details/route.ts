import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { audit } from '@/lib/audit';
import { normalizePhone } from '@/lib/phone';
import { api, apiUser, jsonError } from '@/lib/web';

const Body = z.object({ name: z.string().max(60).optional(), phone: z.string().max(30).optional(), emailSummary: z.boolean().optional() });

/** Name, WhatsApp number (for contact only: it proves nothing and is never a way to log in) and the morning email. */
export const POST = api(async (req) => {
  const user = await apiUser();
  const b = Body.parse(await req.json());
  const db = await getDb();
  const changed: string[] = [];
  if (b.name !== undefined) {
    const name = b.name.replace(/\s+/g, ' ').trim();
    if (name.length < 2 || !/\p{L}/u.test(name)) return jsonError('invalid_name');
    await db.query('UPDATE users SET name=$2 WHERE id=$1', [user.id, name]);
    changed.push('name');
  }
  if (b.phone !== undefined) {
    const phone = normalizePhone(b.phone);
    if (!phone) return jsonError('invalid_phone');
    await db.query('UPDATE users SET contact_phone=$2 WHERE id=$1', [user.id, phone]);
    changed.push('contact_phone');
  }
  if (b.emailSummary !== undefined) {
    await db.query('UPDATE users SET email_summary=$2 WHERE id=$1', [user.id, b.emailSummary]);
    changed.push('email_summary');
  }
  await audit(db, { actor: user.id, action: 'user.details', entityType: 'user', entityId: user.id, details: { changed } });
  return NextResponse.json({ ok: true });
});
