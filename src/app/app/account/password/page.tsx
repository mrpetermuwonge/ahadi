import { requireUser } from '@/lib/web';
import { PasswordForm } from './PasswordForm';

export const metadata = { title: 'Password' };

/** Choose a password: right after the first login with a code, after "forgot password", or from My account. */
export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser('/app/account/password');
  const next = sp.next && /^\/(?!\/)[^\\]*$/.test(sp.next) ? sp.next : null;
  return <PasswordForm email={user.email ?? ''} has={!!user.has_password} next={next} />;
}
