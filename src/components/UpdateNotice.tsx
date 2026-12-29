'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from './I18n';
import { compareVersions, isBusy } from './appShell';
import { SW_URL } from './SwRegister';

interface Latest { version: string; build: string; min: string; note: Record<string, string>; apk: { version: string } | null }
const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? '0';
const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? '';
const EVERY = 30 * 60_000;

/**
 * "A new version of Ahadi is ready". Checked when the app opens, when it comes back to the screen, and every 30
 * minutes. Nothing reloads by itself. A required update (versioning/app.json "min") fills the screen, but waits until
 * the person has finished pledging, paying or typing.
 */
export function UpdateNotice() {
  const { t, locale } = useT();
  const [latest, setLatest] = useState<Latest | null>(null);
  const [later, setLater] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [shell, setShell] = useState<string | null>(null);
  const last = useRef(0);

  const check = useCallback(async () => {
    if (Date.now() - last.current < 60_000 || !navigator.onLine) return;
    last.current = Date.now();
    try {
      const r = await fetch('/api/version', { cache: 'no-store' });
      if (r.ok && !r.redirected) setLatest(await r.json());
    } catch { /* offline: ask again later */ }
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    try {
      setLater(sessionStorage.getItem('ahadi-later'));
      setShell(localStorage.getItem('ahadi-shell'));
    } catch { /* storage blocked */ }
    const first = setTimeout(check, 3000);
    const often = setInterval(check, EVERY);
    const back = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearTimeout(first); clearInterval(often); document.removeEventListener('visibilitychange', back); };
  }, [check]);

  const newer = !!latest && !!BUILD && latest.build !== BUILD;
  const required = newer && compareVersions(VERSION, latest.min) < 0;
  // The Android app shell itself (icon, name): only the installed APK says which one it is.
  const oldShell = !!shell && !!latest?.apk && compareVersions(shell, latest.apk.version) < 0;

  // Look again every few seconds, so the notice never appears over a pledge or a payment and comes up right after.
  useEffect(() => {
    if (!newer && !oldShell) return;
    const look = () => setBusy(isBusy());
    look();
    const id = setInterval(look, 2000);
    return () => clearInterval(id);
  }, [newer, oldShell]);

  async function update() {
    setUpdating(true);
    const reload = () => { reload_once(); };
    let done = false;
    const reload_once = () => { if (!done) { done = true; location.reload(); } };
    setTimeout(reload, 5000); // the helper could not start: the page itself still loads fresh from the network
    try {
      if (!('serviceWorker' in navigator)) return reload();
      navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
      const reg = await navigator.serviceWorker.register(SW_URL(latest!.build), { updateViaCache: 'none' });
      const w = reg.installing ?? reg.waiting;
      if (!w) return reload();
      if (w.state === 'installed') w.postMessage('ahadi:update');
      else w.addEventListener('statechange', () => { if (w.state === 'installed') w.postMessage('ahadi:update'); });
    } catch {
      reload();
    }
  }

  if (required && !busy) {
    return (
      <div role="alertdialog" aria-modal="true" aria-labelledby="up-h" className="fixed inset-0 z-[80] bg-surface flex items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-4">
          <h2 id="up-h" className="text-2xl font-bold">{t('upd.required')}</h2>
          <p className="text-muted">{t('upd.requiredText')}</p>
          <p>{latest.note[locale] ?? latest.note.en}</p>
          <button className="btn-primary w-full text-lg" autoFocus disabled={updating} onClick={update}>{updating ? t('upd.updating') : t('upd.now')}</button>
        </div>
      </div>
    );
  }
  if (newer && !busy && later !== latest.build) {
    return (
      <div role="status" className="fixed bottom-0 inset-x-0 z-[70] bg-card border-t-2 border-brand shadow-lg p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-xl space-y-3">
          <div>
            <p className="font-bold">{t('upd.ready')}</p>
            <p className="text-sm text-muted">{latest.note[locale] ?? latest.note.en}</p>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={updating} onClick={update}>{updating ? t('upd.updating') : t('upd.now')}</button>
            <button className="btn-ghost px-5" disabled={updating} onClick={() => {
              setLater(latest.build);
              try { sessionStorage.setItem('ahadi-later', latest.build); } catch { /* only for now */ }
            }}>{t('upd.later')}</button>
          </div>
        </div>
      </div>
    );
  }
  if (oldShell && !busy && later !== `apk${latest!.apk!.version}`) {
    return (
      <div role="status" className="fixed bottom-0 inset-x-0 z-[70] bg-card border-t-2 border-brand shadow-lg p-4">
        <div className="mx-auto max-w-xl flex items-center justify-between gap-3">
          <p className="font-bold">{t('upd.apk')}</p>
          <a className="btn-primary px-4 text-sm" href="/download">{t('upd.now')}</a>
          <button className="btn-ghost px-3 text-sm" onClick={() => setLater(`apk${latest!.apk!.version}`)}>{t('upd.later')}</button>
        </div>
      </div>
    );
  }
  return null;
}
