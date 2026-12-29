import { cookies } from 'next/headers';
import { manualMode } from '@/lib/mode';
import { paymentsOn } from '@/lib/payments';
import { isLocale, makeT, type Locale } from './index';

export async function getLocale(): Promise<Locale> {
  const l = (await cookies()).get('lang')?.value;
  return isLocale(l) ? l : 'en';
}

export async function getT() {
  const locale = await getLocale();
  return { t: makeT(locale, manualMode(), !paymentsOn()), locale };
}
