'use client';
import { useEffect } from 'react';
import { reloadForOldFiles } from './appShell';

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? '';
export const SW_URL = (build: string) => `/sw.js?v=${encodeURIComponent(build)}`;

export function SwRegister() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => reloadForOldFiles(e.error ?? e.message);
    const onReject = (e: PromiseRejectionEvent) => reloadForOldFiles(e.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onReject);
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register(SW_URL(BUILD), { updateViaCache: 'none' }).then((reg) => {
        // This page already IS the new version, so its helper may take over quietly. (An open page of the old version
        // gets the "Update now" bar instead, see UpdateNotice.)
        const mine = (w: ServiceWorker | null) => { if (w?.scriptURL.endsWith(SW_URL(BUILD))) w.postMessage('ahadi:update'); };
        mine(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w?.addEventListener('statechange', () => { if (w.state === 'installed') mine(w); });
        });
      }).catch(() => undefined);
    }
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onReject);
    };
  }, []);
  return null;
}
