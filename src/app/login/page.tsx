import { AuthPage } from './AuthPage';

export const metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  return <AuthPage mode="login" searchParams={await searchParams} />;
}
