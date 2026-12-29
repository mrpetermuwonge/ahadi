'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useT } from './I18n';
import { isBusy, isInstalled } from './appShell';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
declare global { interface Window { __ahadiInstall?: InstallEvent | null } }

/** Not starting with "ahadi:", so going to the homepage (which clears drafts) does not bring the sheet back. */
const SNOOZE = 'ahadi-install-later';
const DAYS_14 = 14 * 86400_000;
/** Pages where offering the app does not interrupt anyone. Pledgers see it after the thank-you screen instead. */
const CALM = /^\/($|start|my$|app($|\/))/;

const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** "Get the Ahadi app": one tap on Android; two pictures on iPhones, where browsers do not allow a button. */
export function InstallSheet() {
  const { t } = useT();
  const path = usePathname();
  const [mode, setMode] = useState<null | 'android' | 'apple' | 'other'>(null);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    const kind = () => (window.__ahadiInstall ? 'android' as const : isApple() ? 'apple' as const : 'other' as const);
    const offer = (asked: boolean) => {
      if (isInstalled()) return;
      if (!asked) {
        if (!isPhone() || isBusy()) return;
        try { if (Date.now() - Number(localStorage.getItem(SNOOZE) ?? 0) < DAYS_14) return; } catch { return; }
        if (kind() === 'other') return; // this browser can not install: do not promise it
      }
      setSteps(asked && kind() !== 'android');
      setMode(kind());
    };
    const asked = () => offer(true);
    const thanked = () => setTimeout(() => offer(false), 2500);
    const possible = () => { if (CALM.test(location.pathname)) setTimeout(() => offer(false), 1500); };
    window.addEventListener('ahadi:install', asked);
    window.addEventListener('ahadi:thanks', thanked);
    window.addEventListener('ahadi:installable', possible);
    const id = CALM.test(path) ? setTimeout(() => offer(false), 5000) : undefined;
    return () => {
      clearTimeout(id);
      window.removeEventListener('ahadi:install', asked);
      window.removeEventListener('ahadi:thanks', thanked);
      window.removeEventListener('ahadi:installable', possible);
    };
  }, [path]);

  if (!mode) return null;
  const close = () => {
    try { localStorage.setItem(SNOOZE, String(Date.now())); } catch { /* shown again next time */ }
    setMode(null);
  };
  async function install() {
    const e = window.__ahadiInstall;
    if (mode !== 'android' || !e) return setSteps(true);
    await e.prompt();
    const { outcome } = await e.userChoice;
    window.__ahadiInstall = null; // each offer works once
    if (outcome === 'accepted') setMode(null); else close();
  }
  return (
    <div role="dialog" aria-labelledby="ins-h" className="fixed bottom-0 inset-x-0 z-[65] bg-card border-t border-line rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,.18)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={52} height={52} className="rounded-xl" />
          <div>
            <h2 id="ins-h" className="font-bold text-lg">{t('ins.title')}</h2>
            <p className="text-sm text-muted">{t('ins.text')}</p>
          </div>
        </div>
        {steps && mode === 'apple' && (
          <ol className="grid grid-cols-2 gap-3 text-center text-sm">
            <li className="rounded-2xl bg-surface p-3">
              <svg aria-hidden viewBox="0 0 64 64" className="mx-auto w-14 h-14 text-brand" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M32 38V10M22 19l10-10 10 10M20 28h-5v26h34V28h-5" /></svg>
              <b>1.</b> {t('ins.ios1')}
            </li>
            <li className="rounded-2xl bg-surface p-3">
              <svg aria-hidden viewBox="0 0 64 64" className="mx-auto w-14 h-14 text-brand" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><rect x="12" y="12" width="40" height="40" rx="9" /><path d="M32 23v18M23 32h18" /></svg>
              <b>2.</b> {t('ins.ios2')}
            </li>
          </ol>
        )}
        {steps && mode === 'other' && <p className="rounded-xl bg-surface p-3 text-sm">{t('ins.other')}</p>}
        <div className="flex gap-2">
          {!steps && <button className="btn-primary flex-1" onClick={install}>{t('ins.install')}</button>}
          <button className={steps ? 'btn-outline flex-1' : 'btn-ghost px-5'} onClick={close}>{t(steps ? 'ins.ok' : 'ins.notNow')}</button>
        </div>
      </div>
    </div>
  );
}
