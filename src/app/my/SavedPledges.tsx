'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/components/I18n';
import { AskForLink } from '@/components/AskForLink';
import { PledgeSummary, type Me } from '@/components/PledgerAccess';
import { apiGet, apiSend, clearDeviceData } from '@/components/client-utils';

/** "My pledges" without a login: what was pledged on this phone, and a way to get a lost link back. */
export function SavedPledges({ loggedIn }: { loggedIn: boolean }) {
  const { t } = useT();
  const [me, setMe] = useState<Extract<Me, { verified: true }> | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const r = await apiGet<Extract<Me, { verified: true }>>('/api/pledger/saved');
    if (r.ok) setMe(r.data);
    setFailed(!r.ok);
  }, []);
  useEffect(() => {
    void load();
    const again = (e: PageTransitionEvent) => { if (e.persisted) void load(); };
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, [load]);

  return (
    <div className="space-y-4 mt-2">
      <section className="card p-5">
        <h1 className="text-2xl font-bold">{t('mine.title')}</h1>
        <p className="text-muted text-sm mt-1">{t('mine.savedIntro')}</p>
        <div className="mt-4">
          {failed ? <p className="text-bad text-sm">{t('err.network')}</p>
            : !me ? <div className="skeleton h-24" />
              : me.items.length === 0 ? <p className="rounded-xl bg-surface p-4 text-sm">{t('mine.savedNone')}</p>
                : <PledgeSummary me={me} limit={10} views />}
        </div>
        {me && me.items.length > 0 && (
          <button className="btn-ghost w-full mt-3" onClick={async () => {
            if (!window.confirm(t('mine.removeConfirm'))) return;
            await apiSend('/api/pledger/forget-saved', {});
            await clearDeviceData();
            void load();
          }}>{t('mine.remove')}</button>
        )}
      </section>
      <section className="card p-5" id="ask">
        <h2 className="font-bold text-lg">{t('ask.title')}</h2>
        <p className="text-sm text-muted mt-1 mb-3">{t('ask.hint')}</p>
        <AskForLink />
      </section>
      {!loggedIn && <p className="text-center text-sm text-muted">{t('mine.organizer')} <Link href="/login" className="text-brand font-semibold underline">{t('a.login')}</Link></p>}
      <Link href="/help" className="block text-center text-sm text-brand font-semibold min-h-[44px]">{t('hp.needHelp')}</Link>
    </div>
  );
}
