import { AccountNav } from '@/components/AccountNav';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { currentUser } from '@/lib/web';
import { inviteView } from '@/lib/services/memberInvites';
import { getT } from '@/i18n/server';
import { Logo } from '@/components/Brand';
import { Alert, LangSwitcher } from '@/components/Ui';
import { JoinButton } from './JoinButton';
import type { Key } from '@/i18n';

export const metadata = { title: 'Join a committee', robots: { index: false }, referrer: 'no-referrer' as const };

/** A committee invite. The person logs in with their own email; the organizer then approves them. */
export default async function JoinPage(ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const user = await currentUser();
  const v = await inviteView(await getDb(), token, user?.id ?? null);
  const { t } = await getT();
  return (
    <div className="min-h-screen">
      <header className="mx-auto max-w-md flex items-center justify-between px-4 py-3"><Logo /><div className="flex items-center gap-2"><LangSwitcher /><AccountNav /></div></header>
      <main className="mx-auto max-w-md px-4 pb-10">
        <div className="card p-6 mt-2 space-y-4">
          {v.state === 'gone' ? (
            <>
              <h1 className="text-xl font-bold">{t('jn.gone')}</h1>
              <p className="text-muted">{t('jn.goneText')}</p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold">{t('jn.title', { event: v.event! })}</h1>
              <p>{t('jn.role', { role: t(`role.${v.role}` as Key), who: v.inviter ?? t('role.owner') })}</p>
              {v.state === 'approved' ? <Link className="btn-primary w-full" href={`/app/e/${v.eventId}`}>{t('home.goEvents')}</Link>
                : v.state === 'waiting' ? <Alert kind="ok">{t('jn.waiting')}</Alert>
                  : user ? <JoinButton token={token} email={user.email ?? ''} />
                    : <div className="grid gap-2">
                        <Link className="btn-primary w-full" href={`/login?next=${encodeURIComponent(`/join/${token}`)}`}>{t('jn.login')}</Link>
                        <Link className="btn-outline w-full" href={`/signup?next=${encodeURIComponent(`/join/${token}`)}`}>{t('sgn.create')}</Link>
                      </div>}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
