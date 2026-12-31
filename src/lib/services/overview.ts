import type { Db } from '../db';
import { waitingTotalsMany, type myEvents } from './events';

/** Everything on "My events" above and below the list, from two questions to the database. */
export interface OverviewData {
  events: number; active: number; pledges: number; week: number;
  money: { currency: string; pledged: number; waiting: number; collected: number }[];
  todo: { total: number; eventId: string; title: string } | null;
  latest: { id: string; title: string; owner: boolean } | null;
  recent: { id: string; name: string; amount: number; currency: string; eventId: string; eventTitle: string; at: string; waiting: boolean }[];
}

export async function overview(db: Db, all: Awaited<ReturnType<typeof myEvents>>, todo: Map<string, number>): Promise<OverviewData> {
  const list = all as any[];
  const ids = list.map((e) => e.id as string);
  const waiting = await waitingTotalsMany(db, ids);
  const rows = ids.length === 0 ? [] : await db.query(
    `SELECT p.id, p.display_name, p.amount, p.currency, p.event_id, p.created_at, e.title,
            (p.needs_confirm AND p.confirmed_at IS NULL) AS waiting,
            (SELECT COUNT(*) FROM pledges w WHERE w.event_id = ANY($1::text[]) AND w.disputed_at IS NULL AND w.created_at > now() - interval '7 days')::int AS week
       FROM pledges p JOIN events e ON e.id=p.event_id
      WHERE p.event_id = ANY($1::text[]) AND p.disputed_at IS NULL ORDER BY p.created_at DESC LIMIT 6`, [ids]);
  const money = new Map<string, OverviewData['money'][number]>();
  for (const e of list) {
    const m = money.get(e.currency) ?? { currency: e.currency, pledged: 0, waiting: 0, collected: 0 };
    m.pledged += e.totals.pledged;
    m.collected += e.totals.collected;
    m.waiting += waiting.get(e.id)!.promised;
    money.set(e.currency, m);
  }
  const active = list.filter((e) => e.status === 'active');
  const busiest = active.filter((e) => todo.get(e.id)).sort((a, b) => todo.get(b.id)! - todo.get(a.id)!)[0];
  const latest = active[0];
  return {
    events: list.length, active: active.length,
    pledges: list.reduce((s, e) => s + e.totals.pledgeCount, 0), week: rows[0]?.week ?? 0,
    money: [...money.values()],
    todo: busiest ? { total: active.reduce((s, e) => s + (todo.get(e.id) ?? 0), 0), eventId: busiest.id, title: busiest.title } : null,
    latest: latest ? { id: latest.id, title: latest.title, owner: latest.role === 'owner' } : null,
    recent: rows.map((r) => ({ id: r.id, name: r.display_name ?? '', amount: Number(r.amount), currency: r.currency, eventId: r.event_id, eventTitle: r.title, at: new Date(r.created_at).toISOString().slice(0, 10), waiting: !!r.waiting })),
  };
}
