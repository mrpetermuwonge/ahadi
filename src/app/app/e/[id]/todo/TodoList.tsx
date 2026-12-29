'use client';
import { useEffect, useRef, useState, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/components/I18n';
import { Alert } from '@/components/Ui';
import { apiSend, fmtMoney } from '@/components/client-utils';
import type { TodoCard } from '@/lib/services/messageTasks';

type Opened = { taskIds: string[]; text: string; wa: string; tel: string; late: boolean };
type OpenResult = Opened | { gone: string } | { busy: string };

/**
 * One message at a time: open it in WhatsApp, come back, say whether it was sent, get the next one. Nothing is
 * marked as sent by opening it, and closing the app leaves it on the list.
 */
export function TodoList({ eventId, cards, canSend, readOnlyNote }: { eventId: string; cards: TodoCard[]; canSend: boolean; readOnlyNote: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState<Opened | null>(null);
  const [asked, setAsked] = useState(false); // WhatsApp was opened: ask "Did you send it?"
  const [done, setDone] = useState<string[]>([]);
  const [note, setNote] = useState<{ kind: 'info' | 'bad'; text: string } | null>(null);
  const [busyWith, setBusyWith] = useState<{ id: string; who: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const list = cards.filter((c) => !done.includes(c.id));

  // Coming back from WhatsApp (or another tab): show fresh information, unless a message is open.
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && !open) startTransition(() => router.refresh()); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [open, router]);
  // Once the server list no longer has a finished person, forget them, so a later message for them shows up.
  useEffect(() => { setDone((d) => d.filter((id) => cards.some((c) => c.id === id))); }, [cards]);
  useEffect(() => { if (open) panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open]);

  async function start(id: string, force = false) {
    setBusy(true); setNote(null); setBusyWith(null); setAsked(false); setCopied(false);
    const r = await apiSend<OpenResult>(`/api/events/${eventId}/todo-open`, { id, force });
    setBusy(false);
    if (!r.ok) return setNote({ kind: 'bad', text: t(`err.${r.error}` as any) });
    if ('busy' in r.data) return setBusyWith({ id, who: r.data.busy });
    if ('gone' in r.data) {
      setDone((d) => [...d, id]);
      setNote({ kind: 'info', text: t(`todo.gone.${r.data.gone}` as any) });
      setActive(null); setOpen(null);
      return startTransition(() => router.refresh());
    }
    setActive(id);
    setOpen(r.data);
  }

  async function finish(result: 'sent' | 'later' | 'skip') {
    if (!open || !active) return;
    setBusy(true);
    const r = await apiSend(`/api/events/${eventId}/todo-finish`, { taskIds: open.taskIds, result });
    setBusy(false);
    if (!r.ok) return setNote({ kind: 'bad', text: t(`err.${r.error}` as any) });
    const id = active;
    setActive(null); setOpen(null); setAsked(false);
    if (result === 'later') return startTransition(() => router.refresh());
    const next = list.find((c) => c.id !== id && !c.info && !c.busy);
    setDone((d) => [...d, id]);
    startTransition(() => router.refresh());
    if (next && result === 'sent') void start(next.id); // straight to the next person
  }

  async function dismiss(id: string) {
    const r = await apiSend(`/api/events/${eventId}/todo-dismiss`, { id });
    if (!r.ok) return setNote({ kind: 'bad', text: t(`err.${r.error}` as any) });
    setDone((d) => [...d, id]);
    startTransition(() => router.refresh());
  }

  return (
    <section className="space-y-3" aria-labelledby="todo-h">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="todo-h" className="text-xl font-bold">{t('todo.title')}</h2>
        {list.length > 0 && <span className="chip bg-accent text-ink">{t('todo.count', { n: list.length })}</span>}
      </div>
      {readOnlyNote && <Alert kind="info">{t('todo.look')}</Alert>}
      {note && <Alert kind={note.kind}>{note.text}</Alert>}
      {list.length === 0 && (
        <div className="card p-8 text-center">
          <p className="font-semibold text-lg">{t('todo.empty')}</p>
          <p className="text-sm text-muted mt-1">{t('todo.emptyHint')}</p>
        </div>
      )}
      <ul className="space-y-3">
        {list.map((c) => (
          <li key={c.id} className={`card p-4 ${active === c.id ? 'border-2 border-brand' : ''}`}>
            {c.info ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p>{t(`todo.info.${c.kinds[0]}` as any, { name: c.name, n: c.count })}</p>
                {canSend && <button className="btn-outline min-h-[44px] px-4 text-sm" onClick={() => dismiss(c.id)}>{t('todo.ok')}</button>}
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{c.name}</p>
                    <p className="text-sm text-muted">{c.phone}{c.left > 0 ? ` · ${t('todo.left', { amount: fmtMoney(c.left, c.currency) })}` : ''}</p>
                    <p className="text-sm font-medium mt-1">{c.kinds.map((k) => t(`todo.kind.${k}` as any)).join(' + ')}</p>
                  </div>
                  {canSend && active !== c.id && (
                    <button className="btn-primary min-h-[44px] px-4 text-sm shrink-0" disabled={busy} onClick={() => start(c.id)}>{t('todo.open')}</button>
                  )}
                </div>
                {c.busy && active !== c.id && busyWith?.id !== c.id && <p className="text-sm text-warn mt-2">{t('todo.busy', { name: c.busy })}</p>}
                {busyWith?.id === c.id && (
                  <div className="mt-3 space-y-2">
                    <Alert kind="warn">{t('todo.busy', { name: busyWith.who })}</Alert>
                    <button className="btn-outline min-h-[44px] px-4 text-sm" onClick={() => start(c.id, true)}>{t('todo.takeOver')}</button>
                  </div>
                )}
                {active === c.id && open && (
                  <div ref={panel} className="mt-3 space-y-3" aria-live="polite">
                    {asked ? (
                      <div className="rounded-xl bg-accent-soft p-4 space-y-3">
                        <p className="font-bold text-lg">{t('todo.didYou')}</p>
                        <button className="btn-primary w-full" disabled={busy} onClick={() => finish('sent')}>{t('todo.yes')}</button>
                        <button className="btn-outline w-full" disabled={busy} onClick={() => finish('later')}>{t('todo.notYet')}</button>
                        <button className="btn-ghost w-full" onClick={() => setAsked(false)}>{t('todo.showAgain')}</button>
                      </div>
                    ) : (
                      <>
                        {open.late && <Alert kind="warn">{t('todo.late')}</Alert>}
                        <p className="rounded-xl bg-surface p-3 text-sm whitespace-pre-line break-words">{open.text}</p>
                        <a className="btn-primary w-full" href={open.wa} target="_blank" rel="noopener noreferrer" onClick={() => setAsked(true)}>{t('todo.send')}</a>
                        <div className="grid grid-cols-3 gap-2">
                          <button className="btn-outline min-h-[44px] px-2 text-sm" onClick={async () => {
                            try { await navigator.clipboard.writeText(open.text); setCopied(true); setAsked(true); } catch { window.prompt(t('todo.copy'), open.text); }
                          }}>{copied ? t('pm.copied') : t('todo.copy')}</button>
                          <a className="btn-outline min-h-[44px] px-2 text-sm" href={open.tel} onClick={() => setAsked(true)}>{t('todo.call')}</a>
                          <button className="btn-outline min-h-[44px] px-2 text-sm" disabled={busy} onClick={() => window.confirm(t('todo.skipConfirm')) && finish('skip')}>{t('todo.skip')}</button>
                        </div>
                        <button className="btn-ghost w-full" onClick={() => finish('later')}>{t('a.close')}</button>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
