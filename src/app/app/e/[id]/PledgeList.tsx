'use client';
import { useMemo, useState, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/components/I18n';
import { StateChip } from '@/components/Ui';
import { ActionButton } from './ActionButton';
import { apiSend, digits, fmtMoney, withCommas } from '@/components/client-utils';

interface Row {
  id: string; name: string; phone: string; phoneMasked: string; anonymous: boolean; amount: number; paid: number; balance: number;
  state: 'paid' | 'partial' | 'unpaid' | 'overdue'; dueDate: string | null;
  recorded?: 'pending' | 'confirmed' | 'disputed' | null;
  waiting?: boolean; remindersStopped?: boolean;
  history?: { kind: string; by: string; at: string }[];
}

/** Pledge list with filters (all / paid / partial / unpaid / overdue) and search by name or phone (any format). */
export function PledgeList({ eventId, rows, currency, canAdjust, canHandle = false }: { eventId: string; rows: Row[]; currency: string; canAdjust: boolean; canHandle?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [filter, setFilter] = useState<'all' | Row['state']>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [newAmount, setNewAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, paid: 0, partial: 0, unpaid: 0, overdue: 0 };
    for (const r of rows) if (r.recorded !== 'disputed') c[r.state]++; // "Not my pledge": undone, not paid
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    // Phone search matches the last 9 digits so 07xx, +2567xx and 2567xx all find the same person.
    const d = digits(term).replace(/^256/, '').replace(/^0/, '');
    return rows.filter((r) => (filter === 'all' || (r.state === filter && r.recorded !== 'disputed')) &&
      (!term || r.name.toLowerCase().includes(term) || (d.length >= 3 && r.phone.replace(/\D/g, '').includes(d))));
  }, [rows, filter, q]);

  async function saveAmount(id: string) {
    const r = await apiSend(`/api/events/${eventId}/adjust-pledge`, { pledgeId: id, amount: Number(digits(newAmount)) });
    if (!r.ok) return setError(r.error);
    setEditing(null);
    startTransition(() => router.refresh());
  }

  const filters = ['all', 'paid', 'partial', 'unpaid', 'overdue'] as const;
  return (
    <section className="card p-5">
      <input className="input" type="search" placeholder={t('dash.searchPh')} aria-label={t('dash.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex gap-2 mt-3 overflow-x-auto pb-1" role="tablist">
        {filters.map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
            className={`chip text-sm px-3 py-2 min-h-[40px] whitespace-nowrap border ${filter === f ? 'bg-brand text-brand-ink border-brand' : 'bg-card border-line'}`}>
            {f === 'all' ? t('dash.all') : t(`state.${f}` as any)} · {counts[f]}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="text-center py-10">
          <svg aria-hidden className="mx-auto w-20 h-20 text-accent" viewBox="0 0 80 80" fill="none" stroke="currentColor" strokeWidth="3"><circle cx="40" cy="40" r="28" /><path d="M28 42l8 8 16-18" /></svg>
          <p className="font-semibold mt-3">{t('dash.empty')}</p>
          <p className="text-sm text-muted mt-1">{t('dash.emptyHint')}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="text-muted py-6 text-center">{t('dash.noMatch')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {shown.map((r) => (
            <li key={r.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{r.name}{r.anonymous && <span className="text-xs text-muted"> · {t('ev.anonymous')}</span>}</p>
                  <p className="text-sm text-muted">{r.phoneMasked}{r.dueDate ? ` · ${t('dash.due', { date: r.dueDate })}` : ''}</p>
                  {r.waiting && <span className="chip mt-1 text-[11px] bg-accent/25 text-ink">{t('dash.waitingChip')}</span>}
                  {r.recorded && (
                    <span className={`chip mt-1 text-[11px] ${r.recorded === 'disputed' ? 'bg-bad/15 text-bad' : r.recorded === 'confirmed' ? 'bg-ok/15 text-ok' : 'bg-accent/25 text-ink'}`}>
                      {t(`rp.chip.${r.recorded}` as any)}
                    </span>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold">{fmtMoney(r.amount, currency)}</p>
                  <p className="text-xs text-muted">{t('my.paid')}: {fmtMoney(r.paid, currency)}</p>
                  {r.recorded !== 'disputed' && <div className="mt-1"><StateChip state={r.state} /></div>}
                </div>
              </div>
              {r.balance < 0 && <p className="text-xs text-warn mt-1">{t('dash.overpaid')}: {fmtMoney(-r.balance, currency)}</p>}
              {!!r.history?.length && (
                <p className="text-xs text-muted mt-1">{r.history.slice(0, 3).map((h) => t('dash.sentBy', { what: t(`todo.kind.${h.kind}` as any), who: h.by || '—', d: h.at })).join(' · ')}</p>
              )}
              {canHandle && r.recorded !== 'disputed' && (
                <details className="mt-1">
                  <summary className="text-sm text-brand font-semibold cursor-pointer min-h-[44px] flex items-center">{t('dash.more')}</summary>
                  <div className="flex flex-wrap gap-2 pb-1">
                    {(r.waiting || r.recorded === 'pending') && <ActionButton eventId={eventId} action="confirm-pledge" body={{ pledgeId: r.id }} label={t('dash.know')} confirmText={t('dash.knowConfirm', { name: r.name })} className="btn-outline min-h-[44px] px-3 text-sm" />}
                    <ActionButton eventId={eventId} action="replace-link" body={{ pledgeId: r.id }} label={t('dash.newLink')} confirmText={t('dash.newLinkConfirm')} className="btn-outline min-h-[44px] px-3 text-sm" />
                    {r.remindersStopped ? <span className="text-sm text-muted self-center">{t('dash.remindersOff')}</span>
                      : r.balance > 0 && <ActionButton eventId={eventId} action="stop-reminders" body={{ pledgeId: r.id }} label={t('dash.stopReminders')} confirmText={t('dash.stopConfirm', { name: r.name })} className="btn-outline min-h-[44px] px-3 text-sm" />}
                  </div>
                </details>
              )}
              {canAdjust && r.recorded !== 'disputed' && (editing === r.id ? (
                <div className="mt-2 flex gap-2 items-center">
                  <label className="sr-only" htmlFor={`na-${r.id}`}>{t('dash.newAmount')}</label>
                  <input id={`na-${r.id}`} className="input min-h-[40px]" inputMode="numeric" value={withCommas(newAmount)} onChange={(e) => setNewAmount(digits(e.target.value))} />
                  <button className="btn-primary min-h-[40px] px-3 text-sm" onClick={() => saveAmount(r.id)}>{t('a.save')}</button>
                  <button className="btn-ghost min-h-[40px] px-3 text-sm" onClick={() => setEditing(null)}>{t('a.cancel')}</button>
                </div>
              ) : (
                <button className="text-sm text-brand font-semibold mt-1 min-h-[32px]" onClick={() => { setEditing(r.id); setNewAmount(String(r.amount)); setError(null); }}>
                  {t('dash.adjust')}
                </button>
              ))}
              {editing === r.id && error && <p role="alert" className="text-xs text-bad mt-1">{t(`err.${error}` as any)}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
