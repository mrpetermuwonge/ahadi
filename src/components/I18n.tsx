'use client';
import { createContext, useContext, useMemo } from 'react';
import { DICTS, makeT, type Locale, type T } from '@/i18n';

const Ctx = createContext<{ t: T; locale: Locale }>({ t: makeT('en'), locale: 'en' });

/** Settings the browser may know: how messages are sent, the public Turnstile key and this build's version. */
export interface AppConfig { manual: boolean; siteKey: string | null; version: string }
const Config = createContext<AppConfig>({ manual: true, siteKey: null, version: '' });
export const useAppConfig = () => useContext(Config);

export function I18nProvider({ locale, config, children }: { locale: Locale; config: AppConfig; children: React.ReactNode }) {
  const value = useMemo(() => ({ t: makeT(DICTS[locale] ? locale : 'en', config.manual), locale }), [locale, config.manual]);
  return <Config.Provider value={config}><Ctx.Provider value={value}>{children}</Ctx.Provider></Config.Provider>;
}

export const useT = () => useContext(Ctx);
