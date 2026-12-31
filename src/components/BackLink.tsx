'use client';
import { useRouter } from 'next/navigation';
import { useT } from './I18n';
import { previous } from './trail';

/**
 * "← Back". Goes to the Ahadi page shown before this one in this tab (components/trail.ts). Someone who opened this
 * page from a WhatsApp link has none, so then it goes to a sensible fixed page. With `up` it always goes to that
 * fixed page: in the dashboard, Back means one level up.
 */
export function BackLink({ fallback, label, up = false }: { fallback: string; label?: string; up?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  return (
    <a
      href={fallback}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        const to = up ? null : previous(window.location.pathname + window.location.search);
        if (to?.step) router.back();
        else router.push(to?.url ?? fallback);
      }}
      className="inline-flex items-center gap-1.5 min-h-[44px] pr-3 -ml-1 font-semibold text-brand hover:underline"
    >
      <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {label ?? t('a.back')}
    </a>
  );
}
