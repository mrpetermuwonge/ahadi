import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { eventAccess } from '@/lib/services/events';
import { requireUser } from '@/lib/web';
import { getT } from '@/i18n/server';
import { toneClass } from '@/lib/eventTypes';
import { Alert } from '@/components/Ui';
import { Tabs } from './Tabs';
import { manualMode } from '@/lib/mode';
import { todoCount } from '@/lib/services/messageTasks';
import type { Key } from '@/i18n';

export default async function EventLayout({ children, params: paramsPromise }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const user = await requireUser(`/app/e/${params.id}`);
  const { t } = (await getT());
  const ctx = await eventAccess(await getDb(), params.id, user, 'event.view').catch(() => null);
  if (!ctx) notFound();
  const { event: e, role, perms } = ctx;
  const base = `/app/e/${e.id}`;
  const todo = manualMode() ? await todoCount(await getDb(), e.id, user.id, role) : 0;
  const tabs = [
    // Hand-sent messages come first, with a counter: that is the organizer's daily work.
    ...(manualMode() && role !== 'admin' ? [{ href: `${base}/todo`, label: t('todo.title'), badge: todo }] : []),
    { href: base, label: t('nav.home') },
    // Each role sees only the tabs it may use (every page checks again on the server).
    ...(perms['event.share'] ? [{ href: `${base}/share`, label: t('dash.share') }] : []),
    ...(perms['ledger.view'] ? [{ href: `${base}/ledger`, label: t('dash.ledger') }] : []),
    ...(perms['committee.view'] ? [{ href: `${base}/committee`, label: t('dash.committee') }] : []),
    ...(perms['payouts.view'] ? [{ href: `${base}/payouts`, label: t('dash.payouts') }] : []),
    ...(perms['settings.manage'] ? [{ href: `${base}/settings`, label: t('dash.settings') }] : []),
  ];
  return (
    <div className={toneClass(e.type)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold truncate">{e.title}</h1>
          <p className="mt-1"><span className="chip bg-brand-soft text-brand">{t('role.you', { role: t(`role.${role}` as Key) })}</span></p>
        </div>
        <a href={`/e/${e.slug}`} className="btn-outline min-h-[40px] px-3 text-sm shrink-0" target="_blank" rel="noopener">{t('a.view')}</a>
      </div>
      {e.frozen && <div className="mt-3"><Alert kind="warn">{t('dash.frozen')}</Alert></div>}
      <Tabs tabs={tabs} />
      <div className="mt-4">{children}</div>
    </div>
  );
}
