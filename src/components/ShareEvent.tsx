'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons/faWhatsapp';
import { faFacebookF } from '@fortawesome/free-brands-svg-icons/faFacebookF';
import { faXTwitter } from '@fortawesome/free-brands-svg-icons/faXTwitter';
import { faTelegram } from '@fortawesome/free-brands-svg-icons/faTelegram';
import { faLinkedinIn } from '@fortawesome/free-brands-svg-icons/faLinkedinIn';
import { faFacebookMessenger } from '@fortawesome/free-brands-svg-icons/faFacebookMessenger';
import { faRedditAlien } from '@fortawesome/free-brands-svg-icons/faRedditAlien';
import { useT } from './I18n';

type Icon = { icon: readonly unknown[] };
const enc = encodeURIComponent;

/** Where an event can be shared. Plain links: nothing is loaded from these companies until someone taps one. */
const PLACES: { id: string; name?: string; color: string; icon?: Icon; phoneOnly?: boolean; href: (a: { link: string; title: string; text: string }) => string }[] = [
  { id: 'whatsapp', name: 'WhatsApp', color: '#1DA851', icon: faWhatsapp, href: (a) => `https://wa.me/?text=${enc(a.text)}` },
  { id: 'facebook', name: 'Facebook', color: '#1877F2', icon: faFacebookF, href: (a) => `https://www.facebook.com/sharer/sharer.php?u=${enc(a.link)}` },
  { id: 'x', name: 'X', color: '#000000', icon: faXTwitter, href: (a) => `https://twitter.com/intent/tweet?text=${enc(a.text)}` },
  { id: 'telegram', name: 'Telegram', color: '#1C8ADB', icon: faTelegram, href: (a) => `https://t.me/share/url?url=${enc(a.link)}&text=${enc(a.title)}` },
  { id: 'messenger', name: 'Messenger', color: '#0A7CFF', icon: faFacebookMessenger, phoneOnly: true, href: (a) => `fb-messenger://share/?link=${enc(a.link)}` },
  { id: 'linkedin', name: 'LinkedIn', color: '#0A66C2', icon: faLinkedinIn, href: (a) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(a.link)}` },
  { id: 'reddit', name: 'Reddit', color: '#D93A00', icon: faRedditAlien, href: (a) => `https://www.reddit.com/submit?url=${enc(a.link)}&title=${enc(a.title)}` },
  { id: 'email', color: '#5B6470', href: (a) => `mailto:?subject=${enc(a.title)}&body=${enc(a.text)}` },
  { id: 'sms', name: 'SMS', color: '#0D5C54', phoneOnly: true, href: (a) => `sms:?&body=${enc(a.text)}` },
];

const Glyph = ({ p }: { p: (typeof PLACES)[number] }) => {
  if (p.icon) {
    const [w, h, , , d] = p.icon.icon as [number, number, unknown, unknown, string];
    return <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="w-6 h-6" fill="currentColor"><path d={d} /></svg>;
  }
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {p.id === 'email' ? <path d="M3 6h18v12H3zM3 7l9 7 9-7" /> : <path d="M4 5h16v11H9l-5 4z" />}
    </svg>
  );
};

/**
 * "Share" for one event: opens a window with every place it can be shared to, its QR code and its link.
 * `icon` is the small round button used on homepage cards.
 */
export function ShareEvent({ slug, title, icon = false, className = '', tabIndex }: { slug: string; title: string; icon?: boolean; className?: string; tabIndex?: number }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" tabIndex={tabIndex} aria-haspopup="dialog" aria-label={icon ? t('share.event', { title }) : undefined} onClick={() => setOpen(true)}
        className={icon ? `w-11 h-11 rounded-full bg-card/95 text-brand shadow-soft flex items-center justify-center tap ${className}` : className}>
        <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" /></svg>
        {!icon && t('a.share')}
      </button>
      {open && createPortal(<ShareWindow slug={slug} title={title} close={() => setOpen(false)} />, document.body)}
    </>
  );
}

function ShareWindow({ slug, title, close }: { slug: string; title: string; close: () => void }) {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return closeRef.current();
      if (e.key !== 'Tab' || !box.current) return;
      // Keep the keyboard inside the window.
      const f = [...box.current.querySelectorAll<HTMLElement>('a,button,input')];
      const first = f[0], last = f.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);

  return (
    <div className="fixed inset-0 z-[70] bg-ink/50 flex items-end sm:items-center justify-center sm:p-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="share-h"
        className="card rounded-b-none sm:rounded-b-2xl w-full max-w-md max-h-[92vh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="share-h" className="text-xl font-bold">{t('share.heading')}</h2>
            <p className="text-sm text-muted truncate">{title}</p>
          </div>
          <button type="button" className="btn-ghost min-h-[44px] w-11 px-0 shrink-0 text-xl" aria-label={t('a.close')} onClick={close}>×</button>
        </div>
        <ShareOptions slug={slug} title={title} link={`${window.location.origin}/e/${slug}`} />
      </div>
    </div>
  );
}

/** Every way to share one event: the phone's own menu, a QR code, each place, the link and a ready message. */
export function ShareOptions({ slug, title, link, withQr = true }: { slug: string; title: string; link: string; withQr?: boolean }) {
  const { t } = useT();
  const [qr, setQr] = useState(false);
  const [copied, setCopied] = useState<'link' | 'text' | null>(null);
  // Known only in the browser, so the page looks the same on the server and at the first paint.
  const [phone, setPhone] = useState(false);
  const [canQuick, setCanQuick] = useState(false);
  useEffect(() => {
    setPhone(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    setCanQuick(typeof navigator.share === 'function');
  }, []);
  const text = t('share.waText', { title, link });

  async function copy(what: 'link' | 'text') {
    try {
      await navigator.clipboard.writeText(what === 'link' ? link : text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch { /* blocked: the link is visible to copy by hand */ }
  }
  async function quick() {
    try { await navigator.share({ title, text: t('share.quickText', { title }), url: link }); } catch { /* closed again */ }
  }

  return (
    <>
        {(canQuick || withQr) && <div className={`mt-4 grid gap-2 ${canQuick && withQr ? 'grid-cols-2' : ''}`}>
          {canQuick && <button type="button" className="btn-primary px-3" onClick={quick}>{t('share.quick')}</button>}
          {withQr && <button type="button" className="btn-outline px-3" aria-expanded={qr} onClick={() => setQr(!qr)}>{t(qr ? 'share.hideQr' : 'share.showQr')}</button>}
        </div>}
        {qr && (
          <div className="mt-4 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/qr/${slug}`} alt={t('share.qrAlt')} width={200} height={200} className="mx-auto rounded-xl bg-white" />
            <p className="hint">{t('share.qrHint')}</p>
          </div>
        )}
        <ul className={`mt-5 grid grid-cols-4 gap-y-4 gap-x-1 ${withQr ? '' : 'sm:grid-cols-7'}`}>
          {PLACES.filter((p) => phone || !p.phoneOnly).map((p) => {
            const href = p.href({ link, title, text });
            return (
              <li key={p.id}>
                <a href={href} {...(href.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="tap flex flex-col items-center gap-1.5 text-xs text-muted">
                  <span className="w-12 h-12 rounded-full flex items-center justify-center text-white" style={{ background: p.color }}><Glyph p={p} /></span>
                  {p.name ?? t('share.email')}
                </a>
              </li>
            );
          })}
        </ul>
        <label className="label mt-5" htmlFor="share-link">{t('share.link')}</label>
        <div className="flex gap-2">
          <input id="share-link" readOnly className="input min-w-0" value={link} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn-outline px-4 shrink-0 whitespace-nowrap" onClick={() => copy('link')}>{copied === 'link' ? t('a.copied') : t('a.copy')}</button>
        </div>
        <button type="button" className="btn-ghost w-full mt-2" onClick={() => copy('text')}>{copied === 'text' ? t('a.copied') : t('share.copyText')}</button>
    </>
  );
}
