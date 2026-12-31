'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface SideItem { href: string; label: string; d: string; plain?: boolean }

/** The menu down the side on computers. Phones and tablets keep the menu they had. */
export function SideNav({ items, label }: { items: SideItem[]; label: string }) {
  const path = usePathname() ?? '';
  const on = (href: string) => (href === '/app' ? path === '/app' || path.startsWith('/app/e/') : path.startsWith(href));
  const cls = (active: boolean) => `tap w-full flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold ${active ? 'bg-brand text-brand-ink' : 'text-ink hover:bg-brand-soft'}`;
  return (
    <nav aria-label={label}>
      <ul className="space-y-1">
        {items.map((n) => {
          const inner = <><svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={n.d} /></svg>{n.label}</>;
          return (
            <li key={n.href}>
              {n.plain
                ? <form method="post" action={n.href}><button type="submit" className={cls(false)}>{inner}</button></form>
                : <Link href={n.href} className={cls(on(n.href))} aria-current={on(n.href) ? 'page' : undefined}>{inner}</Link>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
