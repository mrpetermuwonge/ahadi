import { AccountNav } from '@/components/AccountNav';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { confirmView } from '@/lib/services/pledgeConfirm';
import { formatMoney } from '@/lib/money';
import { toneClass } from '@/lib/eventTypes';
import { getT } from '@/i18n/server';
import { Logo } from '@/components/Brand';
import { Alert, LangSwitcher } from '@/components/Ui';
import { ConfirmPledge } from './ConfirmPledge';

export const metadata = { title: 'Confirm your pledge', robots: { index: false }, referrer: 'no-referrer' as const };

/**
 * The link the organizer sends to a pledger's WhatsApp number. Opening it changes nothing (WhatsApp opens links to
 * make previews); only the buttons do.
 */
export default async function ConfirmPage(ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const v = await confirmView(await getDb(), token);
  if (!v) notFound();
  const { t } = await getT();
  const p = v.pledge;
  return (
    <div className={`${toneClass(p.type)} min-h-screen`}>
      <header className="mx-auto max-w-md flex items-center justify-between px-4 py-3"><Logo /><div className="flex items-center gap-2"><LangSwitcher /><AccountNav /></div></header>
      <main className="mx-auto max-w-md px-4 pb-10">
        <div className="card p-6 mt-2 space-y-4">
          {v.state === 'expired' ? (
            <>
              <h1 className="text-xl font-bold">{t('cf.expired')}</h1>
              <p className="text-muted">{t('cf.expiredText')}</p>
              <Link className="btn-outline w-full" href="/my#ask">{t('ask.button')}</Link>
            </>
          ) : v.state === 'disputed' ? (
            <Alert kind="info">{t('cf.noDone')}</Alert>
          ) : (
            <>
              <h1 className="text-2xl font-bold">{t('cf.title')}</h1>
              <div className="rounded-xl bg-brand-soft p-4">
                <p className="text-sm text-muted">{p.title}</p>
                <p className="text-2xl font-extrabold">{formatMoney(Number(p.amount), p.currency)}</p>
                <p className="text-sm">{p.display_name}</p>
              </div>
              <ConfirmPledge token={token} confirmed={v.state === 'confirmed'} pledgeToken={v.state === 'confirmed' ? p.access_token : null} />
              <p className="text-xs text-muted">{t('cf.privacy')} <Link href="/privacy" className="underline">{t('legal.privacy')}</Link></p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
