import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { makePglite, migrate, setDbForTests, type Db } from '@/lib/db';
import { eventTotals, eventTotalsMany } from '@/lib/ledger';
import { createEvent, featuredEvents, myEvents, waitingTotals, waitingTotalsMany } from '@/lib/services/events';
import { createPledge, recordManualPayment } from '@/lib/services/pledges';
import { addDays, localDate } from '@/lib/time';
import { overview } from '@/lib/services/overview';
import { todoCards, todoCount, todoCounts } from '@/lib/services/messageTasks';

/** Lists ask the database a fixed number of questions, and show exactly the same money as the one-by-one totals. */
let db: Db;
let asked = 0;
const counted = (raw: Db): Db => ({ ...raw, query: (s, p) => { asked++; return raw.query(s, p); } });
const ENV = { ...process.env };
beforeEach(async () => {
  delete process.env.PHONE_MESSAGES;
  vi.spyOn(console, 'log').mockImplementation(() => {});
  db = await makePglite();
  await migrate(db);
  setDbForTests(db);
  await db.query(`INSERT INTO users(id, email, name) VALUES ('u1','a@example.com','A'), ('u2','b@example.com','B')`);
});
afterEach(() => { vi.restoreAllMocks(); process.env = { ...ENV }; });
const mk = (title: string, by = 'u1') => createEvent(db, by, { type: 'wedding', title: `Event ${title}`, eventDate: null, targetAmount: 1_000_000, story: '', coverFileId: null, details: {}, urgent: false, showOnHome: true } as any);

describe('lists', () => {
  it('same totals, waiting amounts and to-do counts as one by one', async () => {
    await db.query(`INSERT INTO settings(key, value) VALUES ('free_max_active_events','50')`);
    const events = [];
    for (const n of ['a', 'b', 'c', 'empty']) events.push(await mk(n));
    let i = 0;
    for (const e of events.slice(0, 3)) {
      const ids: string[] = [];
      for (const amount of [50_000, 120_000, 7_500]) {
        ids.push((await createPledge(db, { eventId: e.id, name: `P ${++i}`, phone: `+25677200${1000 + i}`, amount, message: null, anonymous: false, payPlan: 'later', dueDate: addDays(localDate(), 9), consent: true } as any)).pledge.id);
      }
      await recordManualPayment(db, { pledgeId: ids[0]!, amount: e === events[1] ? 60_000 : 20_000, reason: 'cash given', receiptRef: `R${i}`, actor: 'u1' });
      await db.query(`UPDATE pledges SET confirmed_at=now(), confirmed_via='link' WHERE id=$1`, [ids[1]]);
      if (e === events[2]) await db.query('UPDATE pledges SET disputed_at=now() WHERE id=$1', [ids[2]]);
    }
    const ids = events.map((e) => e.id);
    const many = await eventTotalsMany(db, ids);
    const wait = await waitingTotalsMany(db, ids);
    const todo = await todoCounts(db, ids.map((id) => ({ id, role: 'owner' })));
    for (const id of ids) {
      expect(many.get(id)).toEqual(await eventTotals(db, id));
      expect(wait.get(id)).toEqual(await waitingTotals(db, id));
      expect(todo.get(id) ?? 0).toBe((await todoCards(db, id, 'u1')).length);
      expect(await todoCount(db, id, 'u1', 'viewer')).toBe(0);
    }
    expect(many.get(ids[0]!)!.collected).toBe(20_000);
    expect(many.get(ids[1]!)!.overpaid).toBe(10_000);
    expect(wait.get(ids[0]!)!.count).toBeGreaterThan(0);
    expect(todo.get(ids[0]!)).toBeGreaterThan(0);
    // The dashboard adds up exactly what the events show one by one.
    const all = await myEvents(db, 'u1');
    const o = await overview(db, all, todo);
    const sum = (f: (t: any) => number) => ids.reduce((x, id) => x + f(many.get(id)), 0);
    expect(o).toMatchObject({ events: 4, active: 4, pledges: sum((t) => t.pledgeCount), week: sum((t) => t.pledgeCount) });
    expect(o.money).toEqual([{ currency: 'UGX', pledged: sum((t) => t.pledged), collected: sum((t) => t.collected), waiting: ids.reduce((x, id) => x + wait.get(id)!.promised, 0) }]);
    expect(o.recent.length).toBe(6);
    expect(JSON.stringify(o)).not.toContain('+2567'); // no phone numbers on the overview
    expect((await overview(db, await myEvents(db, 'u2'), new Map())).recent).toEqual([]); // never someone else's pledges
    // Waiting amounts against the previous one-event query.
    for (const id of ids) {
      const [o] = await db.query(`SELECT COUNT(*)::int AS count, COALESCE(SUM(x.pledged),0)::bigint AS pledged, COALESCE(SUM(GREATEST(x.owed,0)),0)::bigint AS promised, COUNT(*) FILTER (WHERE x.owed >= x.pledged)::int AS "unpaidCount"
        FROM pledges p JOIN (SELECT pledge_id, -COALESCE(SUM(amount) FILTER (WHERE account='pledge_income'),0) AS pledged, COALESCE(SUM(amount) FILTER (WHERE account='receivable'),0) AS owed
        FROM ledger_entries WHERE event_id=$1 AND pledge_id IS NOT NULL GROUP BY pledge_id) x ON x.pledge_id=p.id WHERE p.event_id=$1 AND p.needs_confirm AND p.confirmed_at IS NULL AND p.disputed_at IS NULL`, [id]);
      expect(wait.get(id)).toEqual(o);
    }
  });

  it('the number of questions does not grow with the number of events', async () => {
    await db.query(`INSERT INTO settings(key, value) VALUES ('free_max_active_events','50')`);
    for (let n = 0; n < 7; n++) await mk(`e${n}`);
    await db.query('UPDATE events SET home_approved=true');
    const c = counted(db);
    asked = 0;
    const all = await myEvents(c, 'u1');
    await todoCounts(c, all.map((e: any) => ({ id: e.id, role: e.role })));
    expect(all.length).toBe(7);
    expect(asked).toBeLessThanOrEqual(5);
    asked = 0;
    expect((await featuredEvents(c)).length).toBe(7);
    expect(asked).toBeLessThanOrEqual(4);
  });
});
