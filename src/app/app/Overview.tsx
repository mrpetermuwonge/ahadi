import Link from 'next/link';
import type { Key } from '@/i18n';
import { formatMoney, percent } from '@/lib/money';
import type { OverviewData } from '@/lib/services/overview';

type T = (k: Key, v?: Record<string, string | number>) => string;
const Icon = ({ d }: { d: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

/** The figures of all someone's events together. Money is shown per currency, never mixed. */
export function Figures({ o, t }: { o: OverviewData; t: T }) {
  const money = (pick: (m: OverviewData['money'][number]) => number) => o.money.map((m) => <span key={m.currency} className="block">{formatMoney(pick(m), m.currency)}</span>);
  const waiting = o.money.filter((m) => m.waiting > 0).map((m) => formatMoney(m.waiting, m.currency)).join(' + ');
  const first = o.money[0];
  const cards = [
    { k: 'events', d: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', label: t('dash.myEvents'), value: o.events, sub: t('ov.active', { n: o.active }) },
    { k: 'pledges', d: 'M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z', label: t('ov.pledges'), value: o.pledges, sub: t('ov.week', { n: o.week }) },
    { k: 'pledged', d: 'M4 19V9M10 19V5M16 19v-7M21 19H3', label: t('dash.pledged'), value: money((m) => m.pledged), sub: waiting ? t('ov.waiting', { amount: waiting }) : t('ov.allConfirmed') },
    { k: 'received', d: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4', label: t('dash.collected'), value: money((m) => m.collected), sub: t('ov.received', { n: first && o.money.length === 1 ? percent(first.collected, first.pledged) : 0 }), hideSub: o.money.length !== 1 },
  ];
  return (
    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
      {cards.map((c) => (
        <div key={c.k} className="card p-4 min-w-0">
          <dt className="text-sm text-muted flex items-center justify-between gap-2">{c.label}<span className="w-9 h-9 shrink-0 rounded-xl bg-brand-soft text-brand flex items-center justify-center"><Icon d={c.d} /></span></dt>
          <dd className="mt-1 text-base sm:text-xl font-extrabold leading-tight [overflow-wrap:anywhere]">{c.value}</dd>
          {!c.hideSub && <dd className="text-xs text-muted mt-1">{c.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function QuickActions({ o, t }: { o: OverviewData; t: T }) {
  const items = [
    ...(o.todo ? [{ href: `/app/e/${o.todo.eventId}/todo`, d: 'M4 5h16v11H9l-5 4z', title: t('todo.count', { n: o.todo.total }), sub: o.todo.title, strong: true }] : []),
    { href: '/app/new', d: 'M12 5v14M5 12h14', title: t('nav.new'), sub: t('ov.newSub'), strong: false },
    ...(o.latest ? [{ href: `/app/e/${o.latest.id}/share`, d: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z', title: t('ov.card'), sub: o.latest.title, strong: false }] : []),
    ...(o.latest?.owner ? [{ href: `/app/e/${o.latest.id}/committee`, d: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6', title: t('ov.team'), sub: o.latest.title, strong: false }] : []),
  ];
  return (
    <section className="mt-4">
      <h2 className="font-bold mb-2">{t('ov.quick')}</h2>
      <ul className="grid sm:grid-cols-2 gap-3">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className={`card tap p-3 flex items-center gap-3 hover:border-brand/40 ${i.strong ? 'border-2 border-accent bg-accent-soft' : ''}`}>
              <span className="w-10 h-10 shrink-0 rounded-xl bg-brand-soft text-brand flex items-center justify-center"><Icon d={i.d} /></span>
              <span className="min-w-0"><span className="block font-semibold">{i.title}</span><span className="block text-sm text-muted truncate">{i.sub}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RecentPledges({ o, t, when }: { o: OverviewData; t: T; when: (iso: string) => string }) {
  return (
    <section className="card p-5 mt-4">
      <h2 className="font-bold">{t('ov.recent')}</h2>
      {o.recent.length === 0 ? <p className="text-muted text-sm mt-2">{t('ov.recentNone')}</p> : (
        <ul className="mt-2 divide-y divide-line">
          {o.recent.map((p) => (
            <li key={p.id}>
              <Link href={`/app/e/${p.eventId}`} className="tap py-3 flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-semibold truncate">{p.name}</span>
                  <span className="block text-sm text-muted truncate">{p.eventTitle} · {when(p.at)}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block font-bold">{formatMoney(p.amount, p.currency)}</span>
                  {p.waiting && <span className="chip bg-accent/25 text-ink text-[11px]">{t('dash.waitingChip')}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
