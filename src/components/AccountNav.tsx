import { cookies } from 'next/headers';
import Link from 'next/link';
import { getT } from '@/i18n/server';
import { getDb } from '@/lib/db';
import { SAVED_COOKIE, savedPledgeIds } from '@/lib/services/savedPledges';
import { currentUser } from '@/lib/web';
import { AccountMenu } from './AccountMenu';

/**
 * In the title bar of every page outside the dashboard: shows that someone is still logged in, until they log out.
 * People who only pledged have no login; for them a heart opens the pledges kept on this phone.
 */
export async function AccountNav({ pledges = true }: { pledges?: boolean }) {
  const u = await currentUser();
  // On a shared phone no name goes into a page the browser may keep.
  if (u) return <AccountMenu name={u.session_shared ? '' : (u.name ?? '').trim()} email={u.session_shared ? '' : u.email ?? ''} admin={!!u.is_admin} />;
  const saved = pledges ? (await cookies()).get(SAVED_COOKIE)?.value : undefined;
  if (!saved || (await savedPledgeIds(await getDb(), saved)).length === 0) return null;
  const { t } = await getT();
  return (
    <Link href="/my" aria-label={t('nav.myPledges')} title={t('nav.myPledges')} className="w-10 h-10 shrink-0 rounded-full bg-brand-soft text-brand flex items-center justify-center tap">
      <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z" /></svg>
    </Link>
  );
}
