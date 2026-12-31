'use client';
import { Suspense, useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/** A thin line at the top from the moment a link is tapped until the next page is there, so a tap is never silent. */
export const NavProgress = () => <Suspense fallback={null}><Line /></Suspense>;

function Line() {
  const at = `${usePathname()}?${useSearchParams()}`;
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.origin !== location.origin || a.pathname.startsWith('/api/')) return;
      if (a.pathname === location.pathname && a.search === location.search) return;
      setFrom(at);
    };
    const back = () => setFrom(null); // shown again from the browser's memory
    // Before React's own click handler, which cancels the normal navigation.
    document.addEventListener('click', click, true);
    window.addEventListener('pageshow', back);
    return () => { document.removeEventListener('click', click, true); window.removeEventListener('pageshow', back); };
  }, [at]);
  useEffect(() => {
    if (from === null) return;
    const id = setTimeout(() => setFrom(null), 15_000);
    return () => clearTimeout(id);
  }, [from]);
  if (from === null || from !== at) return null;
  return <div aria-hidden className="nav-progress" />;
}
