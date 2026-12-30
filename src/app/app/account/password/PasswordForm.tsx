'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { apiSend } from '@/components/client-utils';

export function PasswordForm({ email, has, next }: { email: string; has: boolean; next: string | null }) {
  const { t } = useT();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await apiSend('/api/auth/set-password', { password });
    setBusy(false);
    if (!r.ok) return r.error === 'step_up_cancelled' ? undefined : setError(r.error);
    if (next) { window.location.href = next; return; }
    setDone(true);
  }

  if (done) {
    return (
      <div className="card p-6 space-y-4">
        <Alert kind="ok">{t('pw.saved')}</Alert>
        <Link href="/app" className="btn-primary w-full">{t('nav.events')}</Link>
      </div>
    );
  }
  return (
    <form onSubmit={save} className="card p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t(has ? 'pw.titleChange' : 'pw.titleNew')}</h1>
        <p className="text-sm text-muted mt-1">{t('pw.why')}</p>
      </div>
      {error && <Alert kind="bad">{t(`err.${error}` as any)}</Alert>}
      {/* Lets the phone or browser save the password under the right account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label htmlFor="new-password" className="label">{t('pw.new')}</label>
        <input id="new-password" name="new-password" type={show ? 'text' : 'password'} autoComplete="new-password" className="input text-lg" minLength={8} maxLength={128}
          value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        <p className="hint">{t('pw.rule')}</p>
      </div>
      <label className="flex gap-3 items-center cursor-pointer min-h-[44px]">
        <input type="checkbox" className="w-5 h-5" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t('pw.show')}
      </label>
      <button className="btn-primary w-full" disabled={busy || password.length < 8}>{busy ? t('a.loading') : t('pw.save')}</button>
      {has && <Link href={next ?? '/app/account'} className="btn-ghost w-full">{t('pw.keep')}</Link>}
    </form>
  );
}
