import Link from 'next/link';
import { requireUser } from '@/lib/web';
import { getT } from '@/i18n/server';
import { formatPhone } from '@/lib/phone';
import { manualMode } from '@/lib/mode';
import { AddPhone } from '@/components/AddPhone';
import { InstallLink } from '@/components/InstallLink';
import { NameForm } from './NameForm';
import { DetailsForm } from './DetailsForm';

export const metadata = { title: 'My account' };

/** The organizer's own details (editable) and how they log in. */
export default async function AccountPage() {
  const user = await requireUser('/app/account');
  const { t } = (await getT());
  const manual = manualMode();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('acct.title')}</h1>
      <section className="card p-5">
        {manual ? <DetailsForm name={user.name ?? ''} phone={(user.contact_phone ?? '').replace(/^\+256/, '0')} summary={!!user.email_summary} /> : <NameForm initial={user.name ?? ''} />}
      </section>
      {!manual && !user.phone && <AddPhone />}
      <section className="card p-5 space-y-2">
        <h2 className="font-bold">{t('acct.login')}</h2>
        {!manual && user.phone && <p><span className="text-muted text-sm block">{t('acct.phone')}</span><span className="font-semibold">{formatPhone(user.phone)}</span></p>}
        {user.email && <p><span className="text-muted text-sm block">{t('acct.email')}</span><span className="font-semibold">{user.email}</span></p>}
        {user.email && (
          <div className="flex items-end justify-between gap-3">
            <p><span className="text-muted text-sm block">{t('pw.label')}</span><span className="font-semibold">{t(user.has_password ? 'pw.isSet' : 'pw.notSet')}</span></p>
            <Link href="/app/account/password" className="btn-outline min-h-[40px] px-4 text-sm shrink-0">{t(user.has_password ? 'pw.change' : 'pw.create')}</Link>
          </div>
        )}
        {manual && <p className="text-sm text-muted">{t('acct.emailLost')}</p>}
      </section>
      <InstallLink className="btn-outline w-full" />
    </div>
  );
}
