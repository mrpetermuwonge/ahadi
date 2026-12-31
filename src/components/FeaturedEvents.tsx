'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from './I18n';
import { FolderTabs, type FolderTab } from './FolderTabs';
import { TypeIcon } from './Brand';
import { ShareEvent } from './ShareEvent';

export interface Slide {
  slug: string;
  title: string;
  type: string;
  organizerKind: string;
  coverFileId: string | null;
  /** Already formatted for display, e.g. "31 Mar 2027". */
  dateText: string | null;
  pledgeCount: number;
  verified: boolean;
  urgent: boolean;
}

const TONE: Record<string, string> = {
  wedding: 'tone-celebratory', birthday: 'tone-playful', hospital: 'tone-calm', funeral: 'tone-dignified', community: 'tone-neutral', other: 'tone-neutral',
};
const TABS: { id: string; kinds: string[]; color: FolderTab['color'] }[] = [
  { id: 'all', kinds: [], color: 'brand' },
  { id: 'people', kinds: ['individual', 'group'], color: 'sky' },
  { id: 'faith', kinds: ['faith', 'nonprofit'], color: 'rose' },
  { id: 'org', kinds: ['company', 'school'], color: 'amber' },
];
const INTERVAL_MS = 4000;
const GAP = 12; // gap-3 between cards

/**
 * Homepage showcase: folder tabs (who is organising) over an auto-advancing slideshow.
 * Swipe or scroll on phones (CSS scroll-snap, no library), arrows and dots on larger screens.
 * It keeps going round: when there are more events than fit, the first cards are repeated after the last one, and the
 * track jumps back unseen once it reaches them. Pauses on hover, focus or while a finger is on it; never moves on its own if the device asks for reduced motion.
 */
export function FeaturedEvents({ slides }: { slides: Slide[] }) {
  const { t } = useT();
  const [tab, setTab] = useState('all');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hold, setHold] = useState(false);
  const [clones, setClones] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const shown = useMemo(() => {
    const def = TABS.find((x) => x.id === tab)!;
    return def.kinds.length ? slides.filter((s) => def.kinds.includes(s.organizerKind)) : slides;
  }, [slides, tab]);

  const tabs: FolderTab[] = TABS.map((x) => ({
    id: x.id,
    color: x.color,
    label: x.id === 'all' ? t('home.all') : t(`home.tab.${x.id}` as any),
    count: x.kinds.length ? slides.filter((s) => x.kinds.includes(s.organizerKind)).length : slides.length,
  }));

  /** Width of one card plus the gap, and how many cards fit at once. */
  const measure = () => {
    const el = track.current;
    const card = el?.children[0] as HTMLElement | undefined;
    if (!el || !card) return null;
    const step = card.getBoundingClientRect().width + GAP;
    return { el, step, fit: Math.ceil((el.clientWidth + GAP) / step - 0.05) };
  };

  // Repeat the first cards only when there are more events than fit on this screen.
  useEffect(() => {
    const check = () => { const m = measure(); setClones(m && shown.length > m.fit ? m.fit : 0); };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [shown.length]);

  const moves = clones > 0;
  const n = shown.length;

  /** dir 1 = next, -1 = back. Always moves on in the same direction, round and round. */
  const step = useCallback((dir: 1 | -1) => {
    const m = measure();
    if (!m || !moves) return;
    let at = Math.round(m.el.scrollLeft / m.step);
    if (dir === 1 && at >= n) { at -= n; m.el.scrollTo({ left: at * m.step, behavior: 'instant' }); }
    if (dir === -1 && at <= 0) { at += n; m.el.scrollTo({ left: at * m.step, behavior: 'instant' }); }
    m.el.scrollTo({ left: (at + dir) * m.step, behavior: 'smooth' });
  }, [moves, n]);
  const goTo = (i: number) => { const m = measure(); m?.el.scrollTo({ left: i * m.step, behavior: 'smooth' }); };

  // Keep the dots in step (also when swiped by hand), and jump back from a repeated card once the track is still.
  const onScroll = () => {
    const m = measure();
    if (!m || n === 0) return;
    setIndex(Math.round(m.el.scrollLeft / m.step) % n);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const at = Math.round(m.el.scrollLeft / m.step);
      if (at >= n) m.el.scrollTo({ left: (at - n) * m.step, behavior: 'instant' });
    }, 200);
  };

  // A finger on the cards stops them; they go on again shortly after it is lifted.
  const touchStart = () => { clearTimeout(release.current); setHold(true); };
  const touchEnd = () => { clearTimeout(release.current); release.current = setTimeout(() => setHold(false), 2500); };
  useEffect(() => () => { clearTimeout(settle.current); clearTimeout(release.current); }, []);

  useEffect(() => {
    setIndex(0);
    track.current?.scrollTo({ left: 0, behavior: 'instant' });
  }, [tab]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing || hold || !moves) return;
    const id = setInterval(() => { if (!document.hidden) step(1); }, INTERVAL_MS);
    return () => clearInterval(id);
  }, [playing, hold, moves, step]);

  if (slides.length === 0) return null;

  return (
    <section id="happening" aria-roledescription="carousel" aria-label={t('home.title')} className="mx-auto max-w-5xl px-4 pb-10 scroll-mt-4">
      <div className="flex items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-2xl font-bold">{t('home.title')}</h2>
          <p className="text-muted">{t('home.sub')}</p>
        </div>
        {moves && (
          <div className="hidden sm:flex gap-2 shrink-0">
            <button type="button" className="btn-outline min-h-[40px] px-3" aria-label={playing ? t('home.pause') : t('home.play')} onClick={() => setPlaying(!playing)}>
              {playing ? '❚❚' : '▶'}
            </button>
            <button type="button" className="btn-outline min-h-[40px] px-3" aria-label={t('home.prev')} onClick={() => step(-1)}>←</button>
            <button type="button" className="btn-outline min-h-[40px] px-3" aria-label={t('home.next')} onClick={() => step(1)}>→</button>
          </div>
        )}
      </div>

      <FolderTabs tabs={tabs} active={tab} onSelect={setTab} label={t('who.label')}>
        {shown.length === 0 ? (
          <p className="py-10 text-center text-muted">{t('home.empty')}</p>
        ) : (
          <>
            <div
              ref={track}
              onScroll={onScroll}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHold(true); }}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHold(false); }}
              onFocus={(e) => { if (e.target.matches(':focus-visible')) setHold(true); }}
              onBlur={() => setHold(false)}
              onTouchStart={touchStart}
              onTouchEnd={touchEnd}
              onTouchCancel={touchEnd}
              className="flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              aria-live={playing && !hold ? 'off' : 'polite'}
            >
              {[...shown, ...shown.slice(0, clones)].map((s, i) => {
                const copy = i >= n;
                return (
                  <div
                    key={copy ? `${s.slug}-copy` : s.slug}
                    aria-hidden={copy || undefined}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={t('home.slide', { n: (i % n) + 1, total: n })}
                    className={`relative ${TONE[s.type] ?? ''} snap-start shrink-0 w-[85%] sm:w-[calc(50%-6px)] lg:w-[calc(33.333%-8px)] card overflow-hidden tap hover:shadow-lg transition-shadow`}
                  >
                    <ShareEvent slug={s.slug} title={s.title} icon tabIndex={copy ? -1 : undefined} className="absolute top-2 right-2 z-10" />
                    <a href={`/e/${s.slug}`} tabIndex={copy ? -1 : undefined} className="block">
                    {s.coverFileId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/files/${s.coverFileId}`} alt="" loading="lazy" className="w-full aspect-[16/9] object-cover bg-brand-soft" />
                    ) : (
                      <div className="w-full aspect-[16/9] bg-gradient-to-br from-accent/60 to-brand/80 flex items-center justify-center text-white/90">
                        <TypeIcon type={s.type} className="w-12 h-12" />
                      </div>
                    )}
                    <div className="p-4">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="chip bg-brand-soft text-brand"><TypeIcon type={s.type} className="w-3 h-3" />{t(`type.${s.type}` as any)}</span>
                        {s.verified && <span className="chip bg-ok/15 text-ok">✓ {t('ev.verified')}</span>}
                        {s.urgent && <span className="chip bg-bad/15 text-bad">! {t('ev.urgent')}</span>}
                      </div>
                      <h3 className="font-bold text-lg leading-snug mt-2 line-clamp-2 min-h-[3.2rem]">{s.title}</h3>
                      <p className="text-xs text-muted">{t(`who.${s.organizerKind}` as any)}</p>
                      {/* No money on public cards: just when it is and how many people support it. */}
                      {s.dateText && (
                        <p className="mt-3 text-sm flex items-center gap-1.5">
                          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-brand"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
                          {s.dateText}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-xs text-muted">{t('home.supporters', { n: s.pledgeCount })}</span>
                        <span className="text-sm font-bold text-brand">{t('home.see')} →</span>
                      </div>
                    </div>
                    </a>
                  </div>
                );
              })}
            </div>
            {moves && (
              <div className="flex justify-center gap-1.5 mt-3">
                {shown.map((s, i) => (
                  <button key={s.slug} type="button" aria-label={t('home.slide', { n: i + 1, total: shown.length })} aria-current={i === index}
                    onClick={() => goTo(i)} className="p-1.5">
                    <span className={`block h-2 rounded-full transition-all ${i === index ? 'w-6 bg-brand' : 'w-2 bg-ink/25'}`} />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </FolderTabs>
    </section>
  );
}
