'use client';
import { useState } from 'react';
import { useAppConfig, useT } from './I18n';
import { Alert } from './Ui';
import { HumanCheck } from './HumanCheck';
import { apiSend } from './client-utils';
import { tidyPhone } from '@/lib/phone';

/** "Ask for my link". The answer is always the same, so nobody can find out whether a number has a pledge. */
export function AskForLink({ initial = '' }: { initial?: string }) {
  const { t } = useT();
  const { siteKey } = useAppConfig();
  const [phone, setPhone] = useState(initial);
  const [human, setHuman] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (asked) return <Alert kind="ok">{t('ask.done')}</Alert>;
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError(null);
      const r = await apiSend('/api/pledger/ask-link', { phone, human });
      setBusy(false);
      setRound((n) => n + 1);
      if (!r.ok) return setError(r.error);
      setAsked(true);
    }}>
      <div>
        <label className="label" htmlFor="ask-phone">{t('pm.whatsapp')}</label>
        <input id="ask-phone" className="input text-lg" inputMode="tel" autoComplete="tel" placeholder="0772 123 456" required value={phone}
          onChange={(e) => setPhone(e.target.value)} onBlur={(e) => setPhone(tidyPhone(e.target.value))} />
      </div>
      <HumanCheck onToken={setHuman} round={round} />
      {error && <Alert kind="bad">{t(`err.${error}` as any)}</Alert>}
      <button className="btn-outline w-full" disabled={busy || (!!siteKey && !human)}>{busy ? t('a.loading') : t('ask.button')}</button>
    </form>
  );
}
