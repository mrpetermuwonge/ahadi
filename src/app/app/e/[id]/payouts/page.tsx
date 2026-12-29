import { getDb } from '@/lib/db';
import { pageAccess } from '@/lib/pageAccess';
import { eventTotals } from '@/lib/ledger';
import { requireUser } from '@/lib/web';
import { getT } from '@/i18n/server';
import { formatMoney } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { EVENT_TYPES, type EventType } from '@/lib/eventTypes';
import { Alert } from '@/components/Ui';
import { ActionButton } from '../ActionButton';
import { PayoutForm } from './PayoutForm';
import { PayoutNumber } from './PayoutNumber';
import type { Key } from '@/i18n';

export default async function PayoutsPage(__ctx: { params: Promise<{ id: string }> }) {
  const params = await __ctx.params;
  const user = await requireUser();
  const db = await getDb();
  const { event: e, perms } = await pageAccess(db, params.id, user, 'payouts.view');
  const { t } = (await getT());
  const totals = await eventTotals(db, e.id);
  const payouts = await db.query(
    `SELECT p.*, a.label, a.phone, a.bank_name, a.account_no FROM payouts p JOIN payout_accounts a ON a.id=p.account_id WHERE p.event_id=$1 ORDER BY p.created_at DESC`,
    [e.id],
  );
  // Only numbers Ahadi staff have checked can be used, and a changed one after 24 hours.
  const all = perms['payouts.request'] ? await db.query(`SELECT *, usable_from > now() AS waiting FROM payout_accounts WHERE user_id=$1 ORDER BY created_at DESC`, [user.id]) : [];
  const accounts = all.filter((a) => a.verified && !a.waiting);
  const numbers = all.filter((a) => a.kind === 'mobile_money' && (a.registered_name || a.verified) && !(a.checked_at && !a.verified && !a.rejected_at));
  const tpl = EVENT_TYPES[e.type as EventType];
  return (
    <div className="space-y-4">
      <section className="card p-5">
        <p className="text-sm text-muted">{t('dash.available')}</p>
        <p className="text-3xl font-extrabold text-brand">{formatMoney(totals.available, e.currency)}</p>
        <p className="text-sm text-muted mt-3">{t('po.where')}</p>
        <div className="mt-3 space-y-2">
          {payouts.every((p) => p.status !== 'paid') && <Alert kind="info">{t('po.firstReview')}</Alert>}
          {tpl.secondApproverForFirstPayout && <Alert kind="info">{t('po.sombreNote')}</Alert>}
        </div>
      </section>

      {perms['payouts.request'] && user.payouts_paused_until && new Date(user.payouts_paused_until) > new Date() && <Alert kind="warn">{t('err.payouts_paused')}</Alert>}
      {perms['payouts.request'] && (
        <PayoutNumber eventId={e.id} numbers={numbers.map((a) => ({
          id: a.id, phone: formatPhone(a.phone), name: a.registered_name,
          state: a.verified ? (a.waiting ? 'waiting' : 'ok') : a.rejected_at ? 'rejected' : 'checking', note: a.rejected_at ? a.check_note : null,
        }))} />
      )}

      {perms['payouts.request'] && !e.frozen && totals.available > 0 && accounts.length > 0 && (
        <PayoutForm eventId={e.id} currency={e.currency} max={totals.available}
          accounts={accounts.map((a) => ({ id: a.id, label: a.kind === 'bank' ? `${a.bank_name} ${a.account_no}` : `${a.label} · ${formatPhone(a.phone)}` }))} />
      )}

      <section className="card p-5">
        <h2 className="font-bold">{t('po.history')}</h2>
        {payouts.length === 0 ? (
          <p className="text-muted mt-2">{t('po.none')}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {payouts.map((p) => (
              <li key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{formatMoney(Number(p.amount), p.currency)}</p>
                  <p className="text-sm text-muted">{new Date(p.created_at).toISOString().slice(0, 10)} · {p.bank_name ? `${p.bank_name} ${p.account_no}` : formatPhone(p.phone)}</p>
                  <p className="text-sm font-semibold">{t(`po.status.${p.status}` as Key)}</p>
                </div>
                {p.status === 'awaiting_second_approval' && perms['payouts.secondApprove'] && p.requested_by !== user.id && (
                  <ActionButton eventId={e.id} action="second-approve" body={{ payoutId: p.id }} label={t('po.secondApprove')} className="btn-primary min-h-[40px] px-3 text-sm" />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
