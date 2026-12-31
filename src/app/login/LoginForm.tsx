'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAppConfig, useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { HumanCheck } from '@/components/HumanCheck';
import { apiSend } from '@/components/client-utils';
import { tidyPhone } from '@/lib/phone';

type Kind = 'phone' | 'email';
type Step = 'choose' | 'enter' | 'forgot' | 'code';
type Sent = { identifier: string; channel: string; devCode?: string };

/** Remembers "waiting for a code" for 10 minutes, so opening the email app and coming back does not lose the step. */
const WAITING = 'ahadi:login';
const CODE_MS = 10 * 60_000;
const RESEND_SECONDS = 30;

/**
 * Two pages, one form. Log in: Google, or email and password; a 6-digit code by email follows on a new device or after
 * some idle days; "Forgot password?" sends a code and then asks for a new one. Create account: name, email and password,
 * then the code that proves the email. Phone login appears only when a WhatsApp or
 * SMS service is connected (PHONE_MESSAGES=automatic).
 */
export function LoginForm({ mode, next, google, emailReady, initialError }: { mode: 'login' | 'signup'; next: string | null; google: boolean; emailReady: boolean; initialError: string | null }) {
  const { t, locale } = useT();
  const { manual, siteKey } = useAppConfig();
  const [kind, setKind] = useState<Kind>(manual ? 'email' : 'phone');
  const [step, setStep] = useState<Step>(manual ? 'enter' : 'choose');
  const [value, setValue] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [show, setShow] = useState(false);
  const signup = mode === 'signup';
  const other = `/${signup ? 'login' : 'signup'}${next ? `?next=${encodeURIComponent(next)}` : ''}`;
  /** The code is for a forgotten password: the next page asks for a new password. */
  const [fresh, setFresh] = useState(false);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<Sent | null>(null);
  const [shared, setShared] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);
  const [human, setHuman] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    try {
      const w = JSON.parse(localStorage.getItem(WAITING) ?? 'null');
      if (w && Date.now() - w.at < CODE_MS && typeof w.identifier === 'string' && (w.mode ?? 'login') === mode) {
        setKind(w.kind === 'phone' ? 'phone' : 'email');
        setSent({ identifier: w.identifier, channel: w.channel });
        setShared(!!w.shared);
        setFresh(!!w.fresh);
        setName(w.name ?? '');
        setStep('code');
      }
    } catch { /* storage blocked: start from the beginning */ }
  }, [mode]);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const forgetWaiting = () => { try { localStorage.removeItem(WAITING); } catch { /* nothing stored */ } };

  /** The code is on its way: show the code box, also after switching to the email app and back. */
  function codeSent(s: Sent, isFresh: boolean) {
    setSent(s);
    setFresh(isFresh);
    setCode('');
    if (!signup) setPassword(''); // creating an account: saved together with the right code
    setStep('code');
    setWait(RESEND_SECONDS);
    try {
      localStorage.setItem(WAITING, JSON.stringify({ mode, name, kind, identifier: s.identifier, channel: s.channel, shared, fresh: isFresh, at: Date.now() }));
    } catch { /* storage blocked */ }
  }

  async function withPassword(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await apiSend<Sent & { redirect?: string }>('/api/auth/password', { email: value, password, shared, locale, human, next });
    setRound((n) => n + 1);
    if (r.ok && r.data.redirect) { window.location.replace(r.data.redirect); return; }
    setBusy(false);
    if (!r.ok) return setError(r.error);
    codeSent(r.data, false);
  }

  async function send(to: string, isFresh = fresh) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await apiSend<Sent>('/api/auth/request', { kind, value: to, locale, human, ...(signup && password ? { newPassword: password } : {}) });
    setBusy(false);
    setRound((n) => n + 1); // a bot-check token works once
    if (!r.ok) return setError(r.error);
    codeSent(r.data, isFresh);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!sent) return;
    setBusy(true);
    setError(null);
    const r = await apiSend<{ redirect: string }>('/api/auth/verify', { kind, value: sent.identifier, code, intent: next ? 'organizer' : 'auto', next, shared, newPassword: fresh, ...(signup ? { name: name.trim() || undefined, password: password || undefined } : {}) });
    if (!r.ok) {
      setBusy(false);
      return setError(r.error);
    }
    forgetWaiting();
    // The server picks the portal: organizer dashboard, or pledger portal for numbers that only pledge.
    window.location.replace(r.data.redirect); // Back must not return to this form
  }

  const choose = (k: Kind) => {
    setKind(k);
    setValue('');
    setError(null);
    setStep('enter');
  };
  const back = () => {
    forgetWaiting();
    setStep(manual ? 'enter' : 'choose');
    setCode('');
    setError(null);
  };

  const sentText = sent && t(sent.channel === 'email' ? 'login.sentEmail' : sent.channel === 'sms' ? 'login.sentSms' : 'login.sentWhatsapp', { to: sent.identifier });
  const sharedBox = (
    <label className="flex gap-3 items-start cursor-pointer min-h-[44px] py-1">
      <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0" checked={shared} onChange={(e) => setShared(e.target.checked)} />
      <span><span className="font-medium">{t('login.shared')}</span><span className="block text-sm text-muted">{t('login.sharedHint')}</span></span>
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="card p-6">
        <h1 className="text-2xl font-bold">{t(!manual ? 'login.title' : signup ? 'sgn.title' : step === 'forgot' || (step === 'code' && fresh) ? 'sgn.forgotTitle' : 'a.login')}</h1>
        <p className="text-sm text-muted mt-1">{t(manual && signup ? 'sgn.sub' : step === 'forgot' ? 'sgn.forgotSub' : 'login.oneDoor')}</p>
        {error && <div className="mt-4"><Alert kind="bad">{t(`err.${error}` as any)}</Alert></div>}

        {step === 'choose' && (
          <div className="mt-5 space-y-3">
            <p className="text-muted">{t('login.choose')}</p>
            <button className="btn-outline w-full justify-start text-left min-h-[64px]" onClick={() => choose('phone')}>
              <span><span className="block font-bold">{t('login.byPhone')}</span><span className="block text-sm text-muted">{t('login.byPhoneHint')}</span></span>
            </button>
            <button className="btn-outline w-full justify-start text-left min-h-[64px]" onClick={() => choose('email')}>
              <span><span className="block font-bold">{t('login.byEmail')}</span><span className="block text-sm text-muted">{t('login.byEmailHint')}</span></span>
            </button>
          </div>
        )}

        {step === 'enter' && (
          <div className="mt-5 space-y-4">
            {kind === 'email' && google && (
              <>
                <a href={`/api/auth/google/start?next=${encodeURIComponent(next ?? '/app')}${shared ? '&shared=1' : ''}`} className="btn-outline w-full">
                  <svg aria-hidden width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                  {t('login.google')}
                </a>
                <div className="flex items-center gap-3 text-sm text-muted"><span className="flex-1 h-px bg-line" />{t('login.or')}<span className="flex-1 h-px bg-line" /></div>
              </>
            )}
            {kind === 'email' && !emailReady ? (
              <Alert kind="warn">{t(google ? 'login.noEmailUseGoogle' : 'err.email_not_set_up')}</Alert>
            ) : (
              <form onSubmit={kind === 'email' && !signup ? withPassword : (e) => { e.preventDefault(); void send(value); }} className="space-y-4">
                {signup && (
                  <div>
                    <label htmlFor="name" className="label">{t('acct.name')}</label>
                    <input id="name" name="name" className="input text-lg" autoComplete="name" placeholder={t('acct.namePh')} minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                )}
                <div>
                  <label htmlFor="ident" className="label">{t(kind === 'phone' ? 'login.phone' : 'login.email')}</label>
                  {kind === 'phone' ? (
                    <input id="ident" className="input text-lg" inputMode="tel" autoComplete="tel" placeholder="0772 123 456"
                      value={value} onChange={(e) => setValue(e.target.value)} onBlur={(e) => setValue(tidyPhone(e.target.value))} required autoFocus />
                  ) : (
                    <input id="ident" type="email" name="email" className="input text-lg" inputMode="email" autoComplete="username" placeholder="name@gmail.com"
                      value={value} onChange={(e) => setValue(e.target.value)} required />
                  )}
                  {kind === 'phone' && <p className="hint">{t('login.phoneHint')}</p>}
                </div>
                {kind === 'email' && (
                  <div>
                    <div className="flex items-end justify-between gap-3">
                      <label htmlFor="password" className="label">{t('pw.label')}</label>
                      {!signup && <button type="button" className="text-sm font-semibold text-brand underline min-h-[36px]" onClick={() => { setError(null); setStep('forgot'); }}>{t('sgn.forgot')}</button>}
                    </div>
                    <div className="relative">
                      <input id="password" name="password" type={show ? 'text' : 'password'} className="input text-lg pr-20" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} maxLength={128}
                        value={password} onChange={(e) => setPassword(e.target.value)} required />
                      <button type="button" aria-pressed={show} aria-label={t('pw.show')} className="absolute right-1 inset-y-1 px-3 text-sm font-semibold text-brand" onClick={() => setShow(!show)}>{t(show ? 'sgn.hide' : 'sgn.show')}</button>
                    </div>
                    {signup && <p className="hint">{t('pw.rule')}</p>}
                  </div>
                )}
                {sharedBox}
                <HumanCheck onToken={setHuman} round={round} />
                <button className="btn-primary w-full" disabled={busy || (!!siteKey && !human)}>{busy ? t('a.loading') : t(signup ? 'sgn.create' : kind === 'email' ? 'a.login' : 'login.sendCode')}</button>
              </form>
            )}
            {!manual && <button type="button" className="btn-ghost w-full" onClick={back}>{t('login.changeMethod')}</button>}
            {(signup || google || !manual) && (
            <p className="text-xs text-muted">
              {t('login.consent')} <Link className="underline" href="/terms">{t('legal.terms')}</Link> · <Link className="underline" href="/privacy">{t('legal.privacy')}</Link>
            </p>
            )}
          </div>
        )}

        {step === 'forgot' && (
          <form onSubmit={(e) => { e.preventDefault(); void send(value, true); }} className="mt-5 space-y-4">
            <div>
              <label htmlFor="ident" className="label">{t('login.email')}</label>
              <input id="ident" type="email" name="email" className="input text-lg" inputMode="email" autoComplete="username" placeholder="name@gmail.com" value={value} onChange={(e) => setValue(e.target.value)} required autoFocus />
            </div>
            {sharedBox}
            <HumanCheck onToken={setHuman} round={round} />
            <button className="btn-primary w-full" disabled={busy || (!!siteKey && !human)}>{busy ? t('a.loading') : t('login.emailCode')}</button>
            <button type="button" className="btn-ghost w-full" onClick={back}>{t('sgn.backToLogin')}</button>
          </form>
        )}

        {step === 'code' && sent && (
          <form onSubmit={verify} className="mt-5 space-y-4">
            <p className="text-muted" role="status">{sentText}</p>
            {sent.devCode && <Alert kind="warn">{t('login.devCode', { code: sent.devCode })}</Alert>}
            <div>
              <label htmlFor="code" className="label">{t('login.code')}</label>
              <input id="code" className="input text-2xl tracking-[0.5em] text-center" inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
            </div>
            <button className="btn-primary w-full" disabled={busy || code.length !== 6}>{busy ? t('a.loading') : t('login.verify')}</button>
            {sent.channel === 'email' && <p className="text-sm text-muted">{t('login.spam')}</p>}
            <HumanCheck onToken={setHuman} round={round} />
            <button type="button" className="btn-outline w-full" disabled={busy || wait > 0 || (!!siteKey && !human)} onClick={() => send(sent.identifier)}>
              {wait > 0 ? t('login.resendIn', { s: wait }) : t('login.resend')}
            </button>
            <button type="button" className="btn-ghost w-full" onClick={back}>{t(kind === 'phone' ? 'login.change' : 'login.changeEmail')}</button>
          </form>
        )}
      </div>
      {manual && step !== 'code' && (
        <div className="card p-4 text-center">
          <p className="text-sm text-muted">{t(signup ? 'sgn.have' : 'sgn.newHere')}</p>
          <Link href={other} replace className="btn-outline w-full mt-2">{t(signup ? 'a.login' : 'sgn.create')}</Link>
        </div>
      )}
      {manual && (
        <p className="text-sm text-center text-muted">
          {t('login.pledger')} <Link href="/my" className="text-brand font-semibold underline">{t('login.pledgerLink')}</Link>
        </p>
      )}
    </div>
  );
}
