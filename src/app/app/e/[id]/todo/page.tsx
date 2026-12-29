import { redirect } from 'next/navigation';
import { getDb } from '@/lib/db';
import { pageAccess } from '@/lib/pageAccess';
import { requireUser } from '@/lib/web';
import { manualMode } from '@/lib/mode';
import { getT } from '@/i18n/server';
import { formatMoney } from '@/lib/money';
import { formatPhone, maskPhone } from '@/lib/phone';
import { todoCards } from '@/lib/services/messageTasks';
import { eventInvites } from '@/lib/services/memberInvites';
import { ActionButton } from '../ActionButton';
import { TodoList } from './TodoList';
import type { Key } from '@/i18n';

/** The to-do list: decisions first, then messages to send by hand. Helpers can look; organizer and treasurer send. */
export default async function TodoPage(ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!manualMode()) redirect(`/app/e/${id}`);
  const user = await requireUser(`/app/e/${id}/todo`);
  const db = await getDb();
  const { event: e, role, perms } = await pageAccess(db, id, user, 'event.view');
  const { t } = await getT();
  const canSend = perms['pledgers.remind'];
  const cards = await todoCards(db, e.id, user.id);
  const changes = perms['pledges.decideChange'] ? await db.query(
    `SELECT c.id, c.new_amount, p.amount, p.display_name FROM pledge_change_requests c JOIN pledges p ON p.id=c.pledge_id
      WHERE p.event_id=$1 AND c.status='pending' ORDER BY c.created_at`, [e.id]) : [];
  const joins = perms['committee.manage'] ? (await eventInvites(db, e.id)).filter((i) => i.claimed_email) : [];
  return (
    <div className="space-y-4">
      {joins.length > 0 && (
        <section className="card p-5">
          <h2 className="font-bold">{t('todo.joins')}</h2>
          <ul className="mt-3 space-y-3">
            {joins.map((i) => (
              <li key={i.id} className="space-y-2">
                <p>{t('todo.joinAs', { name: i.claimed_name ?? i.name, email: i.claimed_email, role: t(`role.${i.role}` as Key) })}</p>
                <span className="flex gap-2">
                  <ActionButton eventId={e.id} action="invite-approve" body={{ inviteId: i.id }} label={t('a.approve')} className="btn-primary min-h-[44px] px-4 text-sm" />
                  <ActionButton eventId={e.id} action="invite-cancel" body={{ inviteId: i.id }} label={t('a.reject')} className="btn-outline min-h-[44px] px-4 text-sm" />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {changes.length > 0 && (
        <section className="card p-5">
          <h2 className="font-bold">{t('dash.changeRequests')}</h2>
          <ul className="mt-3 space-y-3">
            {changes.map((c) => (
              <li key={c.id} className="space-y-2">
                <p>{t('dash.reduceTo', { name: c.display_name, from: formatMoney(Number(c.amount), e.currency), to: formatMoney(Number(c.new_amount), e.currency) })}</p>
                <span className="flex gap-2">
                  <ActionButton eventId={e.id} action="decide-change" body={{ requestId: c.id, approve: true }} label={t('a.approve')} className="btn-primary min-h-[44px] px-4 text-sm" />
                  <ActionButton eventId={e.id} action="decide-change" body={{ requestId: c.id, approve: false }} label={t('a.reject')} className="btn-outline min-h-[44px] px-4 text-sm" />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <TodoList eventId={e.id} canSend={canSend} readOnlyNote={role === 'viewer'}
        cards={cards.map((c) => ({ ...c, phone: !c.phone ? '' : perms['pledges.contacts'] ? formatPhone(c.phone) : maskPhone(c.phone), preview: canSend ? c.preview : '' }))} />
    </div>
  );
}
