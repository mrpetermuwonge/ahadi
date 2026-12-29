'use client';
import { useState, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { apiSend } from '@/components/client-utils';
import { ActionButton } from '../ActionButton';

type Role = 'treasurer' | 'viewer';
interface Invite { id: string; name: string; role: Role; email: string | null; who: string | null; expired: boolean }

/** Invite by private link: send it on WhatsApp, the person logs in with their own email, then approve them here. */
export function InviteMember({ eventId, eventTitle, invites }: { eventId: string; eventTitle: string; invites: Invite[] }) {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('treasurer');
  const [made, setMade] = useState<{ name: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function make(action: string, body: object) {
    setBusy(true); setError(null); setCopied(false);
    const r = await apiSend<{ name: string; link: string }>(`/api/events/${eventId}/${action}`, body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setMade(r.data);
    setName('');
    startTransition(() => router.refresh());
  }
  const text = made ? t('inv.text', { name: made.name.split(' ')[0]!, event: eventTitle, link: made.link }) : '';

  return (
    <>
      {invites.length > 0 && (
        <section className="card p-5">
          <h2 className="font-bold">{t('inv.pending')}</h2>
          <ul className="mt-3 divide-y divide-line">
            {invites.map((i) => (
              <li key={i.id} className="py-3 space-y-2">
                {i.email ? <p>{t('todo.joinAs', { name: i.who ?? i.name, email: i.email, role: t(`role.${i.role}`) })}</p>
                  : <p><b>{i.name}</b> · {t(`role.${i.role}`)} · <span className="text-muted text-sm">{t(i.expired ? 'inv.expired' : 'inv.sent')}</span></p>}
                <div className="flex flex-wrap gap-2">
                  {i.email && <ActionButton eventId={eventId} action="invite-approve" body={{ inviteId: i.id }} label={t('a.approve')} className="btn-primary min-h-[44px] px-4 text-sm" />}
                  {!i.email && <button className="btn-outline min-h-[44px] px-4 text-sm" disabled={busy} onClick={() => make('invite-replace', { inviteId: i.id })}>{t('inv.newLink')}</button>}
                  <ActionButton eventId={eventId} action="invite-cancel" body={{ inviteId: i.id }} label={t(i.email ? 'a.reject' : 'a.cancel')} className="btn-ghost min-h-[44px] px-4 text-sm text-bad" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card p-5 space-y-3">
        <h2 className="font-bold">{t('inv.title')}</h2>
        <p className="text-sm text-muted">{t('inv.hint')}</p>
        {made && (
          <div className="rounded-xl bg-brand-soft p-4 space-y-2" aria-live="polite">
            <p className="font-semibold">{t('inv.ready', { name: made.name })}</p>
            <a className="btn-primary w-full" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>{t('todo.send')}</a>
            <button type="button" className="btn-outline w-full" onClick={async () => {
              try { await navigator.clipboard.writeText(made.link); setCopied(true); } catch { window.prompt(t('pm.copy'), made.link); }
            }}>{copied ? t('pm.copied') : t('pm.copy')}</button>
            <p className="text-xs text-muted">{t('inv.once')}</p>
          </div>
        )}
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void make('invite-create', { name, role }); }}>
          <div>
            <label className="label" htmlFor="inv-name">{t('inv.name')}</label>
            <input id="inv-name" className="input" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <fieldset>
            <legend className="label">{t('com.role')}</legend>
            <div className="grid gap-2">
              {(['treasurer', 'viewer'] as const).map((r) => (
                <label key={r} className={`flex items-start gap-3 rounded-xl border-2 p-3 cursor-pointer ${role === r ? 'border-brand bg-brand-soft' : 'border-line'}`}>
                  <input type="radio" name="role" className="mt-1 w-5 h-5" checked={role === r} onChange={() => setRole(r)} />
                  <span><span className="font-semibold block">{t(`role.${r}`)}</span><span className="text-sm text-muted">{t(`role.${r}.d`)}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          {error && <Alert kind="bad">{t(`err.${error}` as any)}</Alert>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? t('a.loading') : t('inv.button')}</button>
        </form>
      </section>
    </>
  );
}
