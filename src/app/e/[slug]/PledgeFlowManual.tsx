'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAppConfig, useT } from '@/components/I18n';
import { Alert, Confetti } from '@/components/Ui';
import { HumanCheck } from '@/components/HumanCheck';
import { SaveMyLink } from '@/components/SaveMyLink';
import { AskForLink } from '@/components/AskForLink';
import { apiSend, digits, fmtMoney, newIdempotencyKey, useDraft, withCommas } from '@/components/client-utils';
import { PayOptions, computeQuote, detectNetwork, type PayChoice } from '@/components/PayOptions';
import { tidyPhone } from '@/lib/phone';
import type { PledgeFlowProps } from './PledgeFlow';

interface Draft {
  name: string; phone: string; amount: string; message: string; anonymous: boolean;
  plan: 'now' | 'part' | 'later'; partAmount: string; dueDate: string; consent: boolean; pay: PayChoice; payKey: string;
  /** One key per filled-in form: pressing twice, or sending again after the line dropped, makes one pledge. */
  key: string;
}
const EMPTY: Draft = {
  name: '', phone: '', amount: '', message: '', anonymous: false, plan: 'later', partAmount: '', dueDate: '', consent: false,
  pay: { method: 'mtn', payPhone: '', coverFee: true, tip: 0 }, payKey: '', key: '',
};
const today = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10); // Africa/Kampala (UTC+3)

/** Three short screens: 1) how much 2) who and when 3) check. No account, no code, no password. */
export function PledgeFlowManual({ event, quickAmounts, fee, tips }: PledgeFlowProps) {
  const { t, locale } = useT();
  const { siteKey, payments } = useAppConfig();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [done, setDone] = useState<{ token: string; name: string; phone: string; amount: number } | null>(null);
  const [human, setHuman] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [d, setD, clearDraft] = useDraft<Draft>(`ahadi:pfm:${event.id}`, EMPTY);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const heading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false); // blocks a second tap before React re-renders the disabled button

  useEffect(() => { if (open) heading.current?.focus(); }, [open, step, done, duplicate]);

  const amount = Number(digits(d.amount)) || 0;
  // Without online payment every pledge is a promise with a date; the treasurer records the money.
  const plan = payments ? d.plan : 'later';
  const payNow = plan === 'now' ? amount : plan === 'part' ? Math.min(Number(digits(d.partAmount)) || 0, amount) : 0;
  const q = computeQuote(payNow, fee, d.pay);

  function start() {
    setStep(1); setDone(null); setDuplicate(false); setError(null); setOpen(true);
  }
  function next1(e: React.FormEvent) {
    e.preventDefault();
    if (amount <= 0) return setError('invalid_amount');
    setError(null);
    setStep(2);
  }
  function next2(e: React.FormEvent) {
    e.preventDefault();
    if (d.name.trim().length < 2) return setError('invalid_name');
    if (digits(d.phone).length < 9) return setError('invalid_phone');
    if (plan !== 'now' && !d.dueDate) return setError('due_date_required');
    if (plan === 'part' && (payNow <= 0 || payNow >= amount)) return setError('invalid_amount');
    setError(null);
    set({ phone: tidyPhone(d.phone), key: d.key || newIdempotencyKey(), pay: { ...d.pay, payPhone: d.pay.payPhone || d.phone, method: detectNetwork(d.phone) ?? d.pay.method } });
    setStep(3);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    if (!d.consent) return setError('consent_required');
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await apiSend<{ token: string }>('/api/pledges', {
        eventId: event.id, name: d.name, phone: d.phone, amount, message: d.message || null, anonymous: d.anonymous,
        payPlan: plan, dueDate: plan === 'now' ? null : d.dueDate, consent: d.consent, locale, requestKey: d.key, human,
      }, { onQueued: () => setQueued(true) });
      setQueued(false);
      setRound((n) => n + 1); // a bot-check token works once
      if (!r.ok) {
        return r.error === 'duplicate' ? setDuplicate(true) : setError(r.error);
      }
      if (payNow > 0) {
        const payKey = d.payKey || newIdempotencyKey();
        if (!d.payKey) set({ payKey });
        const p = await apiSend<{ id: string; redirectUrl: string | null }>('/api/payments', {
          pledgeToken: r.data.token, amount: payNow, method: d.pay.method, phone: d.pay.method === 'card' ? null : d.pay.payPhone,
          coverFee: q.cover, tip: d.pay.tip, idempotencyKey: payKey,
        }, { onQueued: () => setQueued(true) });
        setQueued(false);
        if (!p.ok) return setError(p.error); // the pledge is saved: pressing again pays the same pledge
        clearDraft();
        setD(EMPTY);
        window.location.href = p.data.redirectUrl ?? `/pay/${p.data.id}`;
        return;
      }
      window.dispatchEvent(new Event('ahadi:thanks')); // now is a good moment to offer the app
      setDone({ token: r.data.token, name: d.name.trim().split(/\s+/)[0]!, phone: d.phone, amount });
      clearDraft();
      setD(EMPTY);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="fixed bottom-0 inset-x-0 z-30 bg-card/95 backdrop-blur border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl flex gap-2">
          <a href="/my" className="btn-outline shrink-0 px-4 text-sm">{t('nav.myPledges')}</a>
          <button className="btn-accent flex-1 text-lg" onClick={start}>{t(`noun.${event.noun}.verb` as any)}</button>
        </div>
      </div>
    );
  }

  const failed = error && <Alert kind="bad">{t(`err.${error}` as any)}</Alert>;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pf-h" data-busy={done ? undefined : 'pledging'} className="fixed inset-0 z-40 bg-surface overflow-y-auto">
      <Confetti fire={!!done && event.confetti} />
      <div className="mx-auto max-w-md px-4 py-4">
        <div className="flex items-center justify-between">
          <button className="btn-ghost px-3 min-h-[44px]" onClick={() => (step > 1 && !done && !duplicate ? setStep(step - 1) : setOpen(false))}>← {t('a.back')}</button>
          {!done && !duplicate && (
            <div className="flex items-center gap-2" role="img" aria-label={t('pf.step', { n: step })}>
              {[1, 2, 3].map((n) => <span key={n} className={`h-2 rounded-full transition-all ${n <= step ? 'w-6 bg-brand' : 'w-2 bg-line'}`} />)}
            </div>
          )}
          <button className="btn-ghost px-3 min-h-[44px]" onClick={() => setOpen(false)}>{t('a.close')}</button>
        </div>
        <p className="text-sm text-muted mt-2 truncate">{event.title}</p>
        {queued && <div className="mt-3"><Alert kind="warn">{t('offline.queued')}</Alert></div>}

        {done ? (
          <div className="card p-6 mt-4 space-y-4" data-thanks>
            <h2 id="pf-h" ref={heading} tabIndex={-1} className="text-2xl font-bold">{t('pm.thanks', { name: done.name })}</h2>
            <p className="text-lg">{t('pm.saved', { amount: fmtMoney(done.amount, event.currency) })}</p>
            <p className="text-sm text-muted">{t('pm.next')}</p>
            <SaveMyLink token={done.token} phone={done.phone} eventTitle={event.title} onForgotten={() => { setDone(null); setOpen(false); }} />
            <a href={`/p/${done.token}`} className="btn-ghost w-full">{t('pay.backToPledge')}</a>
          </div>
        ) : duplicate ? (
          <div className="card p-6 mt-4 space-y-4">
            <h2 id="pf-h" ref={heading} tabIndex={-1} className="text-xl font-bold">{t('pm.dupTitle')}</h2>
            <p className="text-muted">{t('pm.dupText')}</p>
            <AskForLink initial={d.phone} />
            <button className="btn-ghost w-full" onClick={() => { setDuplicate(false); setStep(2); }}>{t('a.back')}</button>
          </div>
        ) : step === 1 ? (
          <form onSubmit={next1} className="card p-5 mt-4 space-y-4">
            <h2 id="pf-h" ref={heading} tabIndex={-1} className="text-xl font-bold">{t('pf.howMuch')}</h2>
            <div className="grid grid-cols-3 gap-2">
              {quickAmounts.map((a) => (
                <button type="button" key={a} aria-pressed={amount === a} onClick={() => set({ amount: String(a) })}
                  className={`tap rounded-xl border-2 min-h-[56px] font-bold text-sm ${amount === a ? 'border-brand bg-brand-soft' : 'border-line bg-card'}`}>
                  {(a / 1000).toLocaleString('en-US')}k
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="pf-amount" className="label">{t('pf.otherAmount')}</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted font-semibold">{event.currency}</span>
                <input id="pf-amount" className="input pl-16 text-lg font-bold" inputMode="numeric" value={withCommas(d.amount)} onChange={(e) => set({ amount: digits(e.target.value) })} />
              </div>
            </div>
            <div>
              <label htmlFor="pf-msg" className="label">{t('pf.message')}</label>
              <textarea id="pf-msg" className="input" rows={2} maxLength={280} placeholder={t('pf.messagePh')} value={d.message} onChange={(e) => set({ message: e.target.value })} />
              <p className="hint">{t('pf.messageNote')}</p>
            </div>
            {failed}
            <button className="btn-primary w-full">{t('a.continue')}</button>
          </form>
        ) : step === 2 ? (
          <form onSubmit={next2} className="card p-5 mt-4 space-y-4">
            <h2 id="pf-h" ref={heading} tabIndex={-1} className="text-xl font-bold">{t('pf.who')}</h2>
            <div>
              <label htmlFor="pf-name" className="label">{t('pf.name')}</label>
              <input id="pf-name" className="input" autoComplete="name" value={d.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} />
            </div>
            <div>
              <label htmlFor="pf-phone" className="label">{t('pm.whatsapp')}</label>
              <input id="pf-phone" className="input text-lg" inputMode="tel" autoComplete="tel" placeholder="0772 123 456" value={d.phone}
                onChange={(e) => set({ phone: e.target.value })} onBlur={(e) => set({ phone: tidyPhone(e.target.value) })} required />
              <p className="hint">{t('pm.whatsappHint')}</p>
            </div>
            <label className="flex gap-3 items-center cursor-pointer min-h-[44px]">
              <input type="checkbox" className="w-5 h-5" checked={d.anonymous} onChange={(e) => set({ anonymous: e.target.checked })} />
              <span>{t('pf.anonymous')}</span>
            </label>
            {payments && <fieldset>
              <legend className="label">{t('pf.when')}</legend>
              <div className="grid gap-2">
                {(['later', 'now', 'part'] as const).map((p) => (
                  <label key={p} className={`tap flex items-center gap-3 rounded-xl border-2 px-4 min-h-[52px] cursor-pointer ${d.plan === p ? 'border-brand bg-brand-soft' : 'border-line'}`}>
                    <input type="radio" name="plan" checked={d.plan === p} onChange={() => set({ plan: p })} className="w-5 h-5" />
                    <span className="font-medium">{t(p === 'now' ? 'pf.payNow' : p === 'part' ? 'pf.payPart' : 'pf.payLater')}</span>
                  </label>
                ))}
              </div>
            </fieldset>}
            {plan === 'part' && (
              <div>
                <label htmlFor="pf-part" className="label">{t('pf.partAmount')}</label>
                <input id="pf-part" className="input font-bold" inputMode="numeric" value={withCommas(d.partAmount)} onChange={(e) => set({ partAmount: digits(e.target.value) })} />
              </div>
            )}
            {plan !== 'now' && (
              <div>
                <label htmlFor="pf-due" className="label">{t('pf.dueDate')}</label>
                <input id="pf-due" type="date" className="input" min={today()} value={d.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
                {!payments && <p className="hint">{t('off.how')}</p>}
              </div>
            )}
            {failed}
            <button className="btn-primary w-full">{t('a.continue')}</button>
          </form>
        ) : (
          <form onSubmit={submit} className="card p-5 mt-4 space-y-4">
            <h2 id="pf-h" ref={heading} tabIndex={-1} className="text-xl font-bold">{t('pm.check')}</h2>
            <p className="rounded-xl bg-brand-soft p-3 font-medium">{t('pf.summary', { name: d.name, amount: fmtMoney(amount, event.currency), event: event.title })}</p>
            <div className="rounded-xl border-2 border-accent/60 p-4 text-center">
              <p className="text-sm text-muted">{t('pm.numberIs')}</p>
              <p className="text-3xl font-extrabold tracking-wide my-1 whitespace-nowrap">{tidyPhone(d.phone)}</p>
              <button type="button" className="text-brand font-semibold min-h-[44px] px-3" onClick={() => setStep(2)}>{t('pm.changeNumber')}</button>
            </div>
            {payNow > 0 && <PayOptions amount={payNow} currency={event.currency} fee={fee} tips={tips} value={d.pay} onChange={(pay) => set({ pay })} />}
            <label className="flex gap-3 items-start cursor-pointer text-sm">
              <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0" checked={d.consent} onChange={(e) => set({ consent: e.target.checked })} />
              <span>{t('pf.consent')} <Link href="/privacy" target="_blank" className="underline">{t('legal.privacy')}</Link></span>
            </label>
            <HumanCheck onToken={setHuman} round={round} />
            {failed}
            <button className="btn-accent w-full text-lg" disabled={busy || (!!siteKey && !human)}>
              {busy ? t('a.loading') : payNow > 0 ? t('pf.payBtn', { amount: fmtMoney(q.total, event.currency) }) : t('pf.submit')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
