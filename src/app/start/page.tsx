import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/web';
import { getT } from '@/i18n/server';
import { Logo } from '@/components/Brand';
import { LangSwitcher } from '@/components/Ui';
import { RememberShell } from './RememberShell';

export const metadata = { title: 'Start', robots: { index: false } };

/** Where the installed app opens: organizers go straight to their events, everyone else chooses. */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ shell?: string }> }) {
  const { shell } = await searchParams;
  const app = shell && /^\d+(\.\d+){0,2}$/.test(shell) ? shell : null;
  if ((await currentUser()) && !app) redirect('/app');
  const user = await currentUser();
  const { t } = await getT();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="mx-auto w-full max-w-md flex items-center justify-between px-4 py-3"><Logo /><LangSwitcher /></header>
      <main className="flex-1 mx-auto w-full max-w-md px-4 py-8 grid content-center gap-3">
        {app && <RememberShell version={app} next={user ? '/app' : null} />}
        <h1 className="text-3xl font-extrabold leading-tight mb-3">{t('landing.hero')}</h1>
        <Link href="/my" className="btn-primary text-lg min-h-[60px]">{t('nav.myPledges')}</Link>
        <Link href="/login" className="btn-outline text-lg min-h-[60px]">{t('st.login')}</Link>
        <Link href="/" className="btn-ghost">{t('st.home')}</Link>
      </main>
    </div>
  );
}
