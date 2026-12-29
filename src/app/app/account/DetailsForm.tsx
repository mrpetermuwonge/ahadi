'use client';
import { useState, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { apiSend } from '@/components/client-utils';
import { tidyPhone } from '@/lib/phone';

/** Name and WhatsApp number. The number is only for contact: logging in is always by email or Google. */
export function DetailsForm({ name: n0, phone: p0, summary }: { name: string; phone: string; summary?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState(n0);
  const [phone, setPhone] = useState(p0);
  const [mail, setMail] = useState(summary ?? true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setMsg(null);
      const r = await apiSend('/api/account/details', { name, phone, ...(summary === undefined ? {} : { emailSummary: mail }) });
      setBusy(false);
      if (!r.ok) return setMsg({ kind: 'bad', text: t(`err.${r.error}` as any) });
      setMsg({ kind: 'ok', text: t('acct.saved') });
      startTransition(() => router.refresh());
    }}>
      <div>
        <label className="label" htmlFor="d-name">{t('acct.name')}</label>
        <input id="d-name" className="input" maxLength={60} autoComplete="name" placeholder={t('acct.namePh')} required value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="d-phone">{t('acct.whatsapp')}</label>
        <input id="d-phone" className="input" inputMode="tel" autoComplete="tel" placeholder="0772 123 456" required value={phone}
          onChange={(e) => setPhone(e.target.value)} onBlur={(e) => setPhone(tidyPhone(e.target.value))} />
        <p className="hint">{t('acct.whatsappHint')}</p>
      </div>
      {summary !== undefined && (
        <label className="flex gap-3 items-center cursor-pointer min-h-[44px]">
          <input type="checkbox" className="w-5 h-5 shrink-0" checked={mail} onChange={(e) => setMail(e.target.checked)} />
          <span className="text-sm">{t('acct.summary')}</span>
        </label>
      )}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? t('a.loading') : t('a.save')}</button>
    </form>
  );
}
