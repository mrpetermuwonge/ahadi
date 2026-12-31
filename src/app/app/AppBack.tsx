'use client';
import { usePathname } from 'next/navigation';
import { BackLink } from '@/components/BackLink';

/**
 * Back in the organizer area always goes one level up: an event tab → that event → My events → the homepage;
 * choose a password → My account → My events. The new-event wizard has its own step-by-step Back.
 */
export function AppBack() {
  const path = usePathname() ?? '/app';
  if (path === '/app/new') return null;
  const parts = path.split('/').filter(Boolean); // ['app', 'e', id, tab]
  const up = path === '/app' ? '/' : parts[1] === 'e' && parts.length <= 3 ? '/app' : `/${parts.slice(0, -1).join('/')}`;
  return <BackLink fallback={up} up />;
}
