'use client';
import { useEffect, useState } from 'react';
import { useT } from './I18n';
import { apiSend, digits } from './client-utils';

/** Keep the private link: send it to your own WhatsApp, copy it, or take it off a phone that is not yours. */
export function SaveMyLink({ token, phone, eventTitle, saved = true, onForgotten }: { token: string; phone: string; eventTitle: string; saved?: boolean; onForgotten?: () => void }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/p/${token}`;
  const nine = digits(phone).slice(-9);
  const text = encodeURIComponent(t('pm.waText', { event: eventTitle, link }));
  return (
    <div className="space-y-2">
      {/* With a full number WhatsApp opens the person's own chat; otherwise they choose where to keep it. */}
      <a className="btn-primary w-full" href={nine.length === 9 ? `https://wa.me/256${nine}?text=${text}` : `https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer">{t('pm.saveWa')}</a>
      <button type="button" className="btn-outline w-full" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { window.prompt(t('pm.copy'), link); }
      }}>{copied ? t('pm.copied') : t('pm.copy')}</button>
      {saved && (
        <div className="rounded-xl bg-brand-soft/60 p-3 text-sm flex flex-wrap items-center justify-between gap-2" aria-live="polite">
          <span>{removed ? t('pm.removed') : t('pm.onPhone')}</span>
          {!removed && (
            <button type="button" className="font-semibold text-brand min-h-[44px] px-2" onClick={async () => {
              const r = await apiSend('/api/pledger/forget-saved', { token });
              if (r.ok) { setRemoved(true); onForgotten?.(); }
            }}>{t('pm.notMyPhone')}</button>
          )}
        </div>
      )}
    </div>
  );
}
