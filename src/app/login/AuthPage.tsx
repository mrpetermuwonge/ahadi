import { redirect } from 'next/navigation';
import { Logo } from '@/components/Brand';
import { BackLink } from '@/components/BackLink';
import { LangSwitcher } from '@/components/Ui';
import { googleEnabled } from '@/lib/services/google';
import { codesOnScreen } from '@/lib/services/auth';
import { emailWorks } from '@/lib/services/emailQuota';
import { currentUser } from '@/lib/web';
import { LoginForm } from './LoginForm';
import { ContactNav } from '@/components/ContactNav';

/** Log in and Create account are two pages with one frame. Someone already logged in goes straight on. */
export async function AuthPage({ mode, searchParams: sp }: { mode: 'login' | 'signup'; searchParams: { next?: string; error?: string } }) {
  // A specific destination (e.g. 'Start an event') means organizer sign-in; otherwise the number decides the portal.
  const next = sp.next && /^\/(?!\/)[^\\]*$/.test(sp.next) ? sp.next : null;
  const error = sp.error && /^[a-z_]{3,40}$/.test(sp.error) ? sp.error : null;
  if (!error && (await currentUser())) redirect(next ?? '/app');
  return (
    <div className="min-h-screen flex flex-col">
      <header className="mx-auto w-full max-w-md flex items-center justify-between px-4 py-3">
        <Logo />
        <div className="flex items-center gap-2"><ContactNav topic="account" /><LangSwitcher /></div>
      </header>
      <nav className="mx-auto w-full max-w-md px-4"><BackLink fallback="/" /></nav>
      <main className="flex-1 mx-auto w-full max-w-md px-4 py-6">
        <LoginForm key={mode} mode={mode} next={next} google={googleEnabled()} emailReady={emailWorks() || codesOnScreen() || process.env.NODE_ENV !== 'production'} initialError={error} />
      </main>
    </div>
  );
}
