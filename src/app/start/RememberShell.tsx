'use client';
import { useEffect } from 'react';

/** The Android app opens /start?shell=1.0: remember which app file is installed, so we can say when a newer one is out. */
export function RememberShell({ version, next }: { version: string; next: string | null }) {
  useEffect(() => {
    try { localStorage.setItem('ahadi-shell', version); } catch { /* not remembered */ }
    if (next) location.replace(next);
  }, [version, next]);
  return null;
}
