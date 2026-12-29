'use client';
import { useState, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { apiSend } from '@/components/client-utils';
import { tidyPhone } from '@/lib/phone';

interface Num { id: string; phone: string; name: string | null; state: 'ok' | 'waiting' | 'checking' | 'rejected'; note: string | null }

/** The mobile money number withdrawals go to. Ahadi calls it and checks the registered name before it can be used. */
export function PayoutNumber({ eventId, numbers }: { eventId: string; numbers: Num[] }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(numbers.length === 0);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  return (
    <section className="card p-5 space-y-3">
      <h2 className="font-bold">{t('pn.title')}</h2>
      {numbers.length > 0 && (
        <ul className="space-y-2">
          {numbers.map((n) => (
            <li key={n.id} className="rounded-xl bg-surface p-3">
              <p className="font-semibold">{n.phone}{n.name ? ` · ${n.name}` : ''}</p>
              <p className={`text-sm ${n.state === 'ok' ? 'text-ok' : n.state === 'rejected' ? 'text-bad' : 'text-muted'}`}>{t(`pn.${n.state}`)}{n.note ? ` ${n.note}` : ''}</p>
            </li>
          ))}
        </ul>
      )}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {!open ? <button className="btn-outline" onClick={() => setOpen(true)}>{t('pn.change')}</button> : (
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setMsg(null);
          const r = await apiSend(`/api/events/${eventId}/payout-number`, { phone, name });
          setBusy(false);
          if (!r.ok) return r.error === 'step_up_cancelled' ? undefined : setMsg({ kind: 'bad', text: t(`err.${r.error}` as any) });
          setMsg({ kind: 'ok', text: t('pn.saved') });
          setOpen(false); setPhone(''); setName('');
          startTransition(() => router.refresh());
        }}>
          <p className="text-sm text-muted">{t('pn.hint')}</p>
          <div>
            <label className="label" htmlFor="pn-phone">{t('pn.phone')}</label>
            <input id="pn-phone" className="input text-lg" inputMode="tel" autoComplete="tel" placeholder="0772 123 456" required value={phone}
              onChange={(e) => setPhone(e.target.value)} onBlur={(e) => setPhone(tidyPhone(e.target.value))} />
          </div>
          <div>
            <label className="label" htmlFor="pn-name">{t('pn.name')}</label>
            <input id="pn-name" className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={busy}>{busy ? t('a.loading') : t('pn.save')}</button>
        </form>
      )}
    </section>
  );
}
