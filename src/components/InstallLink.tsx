'use client';
import { useEffect, useState } from 'react';
import { useT } from './I18n';
import { isInstalled } from './appShell';

/** "Install app" in the footer and account page: opens the install sheet. Hidden inside the installed app. */
export function InstallLink({ className }: { className: string }) {
  const { t } = useT();
  const [show, setShow] = useState(false);
  useEffect(() => setShow(!isInstalled()), []);
  if (!show) return null;
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event('ahadi:install'))}>{t('ins.link')}</button>;
}
