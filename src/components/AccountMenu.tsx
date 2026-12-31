'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useT } from './I18n';
import { apiSend, clearDeviceData } from './client-utils';

/** The round button at the top of every page while someone is logged in: who they are, their pages, and Log out. */
export function AccountMenu({ name, email, admin }: { name: string; email: string; admin: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  const initials = (name || email).split(/[\s@.]+/).filter((w) => /^\p{L}/u.test(w)).slice(0, name ? 2 : 1).map((w) => w[0]!.toUpperCase()).join('');
  const link = 'flex items-center min-h-[44px] px-4 font-semibold hover:bg-brand-soft';
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" aria-expanded={open} aria-label={t('acm.open')} title={t('acm.open')} onClick={() => setOpen(!open)}
        className="relative w-10 h-10 rounded-full bg-brand text-brand-ink font-bold text-sm flex items-center justify-center tap">
        {initials || <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>}
        <span aria-hidden className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#2fbf71] ring-2 ring-surface" />
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-64 max-w-[calc(100vw-2rem)] card overflow-hidden shadow-lg text-left">
          <div className="px-4 py-3 border-b border-line">
            <p className="text-xs text-muted">{t('acm.in')}</p>
            {(name || email) && <p className="font-bold truncate">{name || email}</p>}
            {name && email && <p className="text-sm text-muted truncate">{email}</p>}
          </div>
          <Link className={link} href="/app">{t('nav.events')}</Link>
          <Link className={link} href="/my">{t('nav.myPledges')}</Link>
          <Link className={link} href="/app/account">{t('acct.title')}</Link>
          {admin && <Link className={link} href="/admin">{t('nav.admin')}</Link>}
          <button type="button" className={`${link} w-full text-bad border-t border-line`} onClick={async () => {
            await apiSend('/api/auth/logout', {});
            await clearDeviceData();
            window.location.href = '/';
          }}>{t('a.logout')}</button>
        </div>
      )}
    </div>
  );
}
