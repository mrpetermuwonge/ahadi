'use client';
import { useEffect, useRef } from 'react';
import { useAppConfig, useT } from './I18n';

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void; reset: (id: string) => void };
  }
}
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/**
 * Cloudflare Turnstile. Usually invisible work of a second; shows a tick box only when unsure. Each token works once,
 * so change `round` after every attempt to get a new one. Draws nothing when the keys are not set.
 */
export function HumanCheck({ onToken, round = 0 }: { onToken: (t: string | null) => void; round?: number }) {
  const { siteKey } = useAppConfig();
  const { locale } = useT();
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  useEffect(() => {
    if (!siteKey) return;
    let id: string | null = null;
    let gone = false;
    const draw = () => {
      if (gone || !box.current || !window.turnstile) return;
      cb.current(null);
      id = window.turnstile.render(box.current, {
        sitekey: siteKey, language: locale === 'sw' ? 'sw' : 'en', appearance: 'interaction-only',
        callback: (t: string) => cb.current(t), 'expired-callback': () => cb.current(null), 'error-callback': () => cb.current(null),
      });
    };
    let s = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    if (window.turnstile) draw();
    else {
      if (!s) {
        s = document.createElement('script');
        s.src = SRC;
        s.async = true;
        document.head.appendChild(s);
      }
      s.addEventListener('load', draw);
    }
    return () => {
      gone = true;
      s?.removeEventListener('load', draw);
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey, round, locale]);
  return siteKey ? <div ref={box} /> : null;
}
