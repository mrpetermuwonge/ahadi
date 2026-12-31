import { AccountNav } from '@/components/AccountNav';
import Link from 'next/link';
import { getT } from '@/i18n/server';
import { Logo } from '@/components/Brand';
import { BackLink } from '@/components/BackLink';
import { InstallLink } from '@/components/InstallLink';
import app from '../../../versioning/app.json';

export const metadata = { title: 'Get the Ahadi app' };

interface Apk { version: string; url: string; size: string; date: string; sha256: string }

/** The Android file (when one is published) and the simpler way: installing from the browser. */
export default async function DownloadPage() {
  const { t } = await getT();
  const apk = app.apk as Apk | null;
  return (
    <div className="mx-auto max-w-md px-4 py-4 space-y-4">
      <div className="flex items-center justify-between min-h-[40px]"><Logo /><AccountNav /></div>
      <BackLink fallback="/" />
      <section className="card p-6 space-y-3">
        <h1 className="text-2xl font-bold">{t('ins.title')}</h1>
        <p>{t('dl.easy')}</p>
        <InstallLink className="btn-primary w-full" />
      </section>
      {apk ? (
        <section className="card p-6 space-y-3">
          <h2 className="text-lg font-bold">{t('dl.android')}</h2>
          <a className="btn-outline w-full" href={apk.url} download>{t('dl.button', { v: apk.version, size: apk.size })}</a>
          <p className="text-sm text-muted">{t('dl.date', { d: apk.date })}</p>
          <ol className="list-decimal pl-5 space-y-1 text-sm"><li>{t('dl.s1')}</li><li>{t('dl.s2')}</li><li>{t('dl.s3')}</li></ol>
          <p className="text-xs text-muted break-all">SHA-256: {apk.sha256}</p>
        </section>
      ) : <p className="text-sm text-muted text-center">{t('dl.none')}</p>}
      <Link href="/help" className="block text-center text-sm text-brand font-semibold min-h-[44px]">{t('hp.needHelp')}</Link>
    </div>
  );
}
