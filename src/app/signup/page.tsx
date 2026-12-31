import { redirect } from 'next/navigation';
import { manualMode } from '@/lib/mode';
import { AuthPage } from '../login/AuthPage';

export const metadata = { title: 'Create your account' };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  // With phone codes connected, one page serves both.
  if (!manualMode()) redirect('/login');
  return <AuthPage mode="signup" searchParams={await searchParams} />;
}
