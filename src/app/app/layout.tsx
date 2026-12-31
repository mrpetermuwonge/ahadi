import Link from 'next/link';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/web';
import { getT } from '@/i18n/server';
import { Logo } from '@/components/Brand';
import { LangSwitcher } from '@/components/Ui';
import { PledgerBadge } from '@/components/PledgerBadge';
import { LogoutButton } from './LogoutButton';
import { SideNav } from './SideNav';
import { AppBack } from './AppBack';
import { ContactNav } from '@/components/ContactNav';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/app');
  const { t } = (await getT());
  // Badge tag: "Organizer" if this account runs at least one event, else "Committee" (treasurer/helper); admins see "Admin".
  const [{ owns }] = await (await getDb()).query<{ owns: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM event_members WHERE user_id=$1 AND role='owner') AS owns`, [user.id]);
  const badgeTag = user.is_admin ? t('badge.admin') : owns ? t('badge.organizer') : t('badge.committee');
  // "My pledges" opens the pledger portal for this account's number (a plain link: it starts a short portal visit).
  const nav: { href: string; label: string; d: string; plain?: boolean }[] = [
    { href: '/app', label: t('nav.events'), d: 'M4 6h16M4 12h16M4 18h10' },
    // No "New event" here: My events has its own "+ New event" button, so the menu stays short.
    { href: '/api/pledger/from-account', label: t('nav.myPledges'), d: 'M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z', plain: true },
    ...(user.is_admin ? [{ href: '/admin', label: t('nav.admin'), d: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z' }] : []),
  ];
  // "My pledges" opens the pledger portal (it sets a cookie), so it is a small form posted by a button, not a link.
  const item = (n: (typeof nav)[number], cls: string, inner: React.ReactNode) =>
    n.plain ? (
      <form key={n.href} method="post" action={n.href} className="contents">
        <button type="submit" className={`${cls} w-full`}>{inner}</button>
      </form>
    ) : <Link key={n.href} href={n.href} className={cls}>{inner}</Link>;
  const side = [
    nav[0]!,
    { href: '/app/new', label: t('nav.new'), d: 'M12 5v14M5 12h14' },
    ...nav.slice(1),
    { href: '/app/account', label: t('acct.title'), d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-7 8-7s8 2.6 8 7' },
    { href: '/help', label: t('hp.title'), d: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01' },
  ];
  return (
    <div className="min-h-screen pb-24 md:pb-6 lg:pl-60">
      <aside className="hidden lg:flex flex-col fixed inset-y-0 left-0 w-60 z-30 border-r border-line bg-card px-3 py-3 overflow-y-auto">
        <div className="px-2 pb-4"><Logo /></div>
        <SideNav items={side} label={t('ov.menu')} />
      </aside>
      <header className="sticky top-0 z-20 bg-surface/90 backdrop-blur border-b border-line/60">
        <div className="mx-auto max-w-3xl lg:max-w-4xl flex items-center justify-between px-4 py-2">
          <span className="shrink-0 lg:invisible"><Logo /></span>
          <div className="flex items-center gap-1 min-w-0">
            <nav className="hidden md:flex lg:hidden gap-1 mr-2">
              {nav.map((n) => item(n, 'btn-ghost min-h-[40px] px-3 text-sm', n.label))}
            </nav>
            <ContactNav topic="event" />
            <LangSwitcher />
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-3xl lg:max-w-4xl px-4 pt-2 flex items-center justify-between gap-3">
        <AppBack />
        {/* Tap the badge to open My account (set your name there). */}
        <Link href="/app/account" className="ml-auto tap rounded-xl -mr-1 px-1 py-0.5 hover:bg-brand-soft" aria-label={t('acct.title')}>
          <PledgerBadge name={user.name ?? user.phone ?? user.email ?? ''} phone={user.phone ?? user.email ?? ''} label={badgeTag} tag={badgeTag} />
        </Link>
      </div>
      <main className="mx-auto max-w-3xl lg:max-w-4xl px-4 py-4">{children}</main>
      <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-card border-t border-line pb-[env(safe-area-inset-bottom)]">
        <ul className="flex">
          {nav.map((n) => (
            <li key={n.href} className="flex-1">
              {item(n, 'tap flex flex-col items-center justify-center gap-0.5 min-h-[60px] text-xs font-semibold text-muted hover:text-brand', (
                <>
                  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={n.d} /></svg>
                  {n.label}
                </>
              ))}
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
