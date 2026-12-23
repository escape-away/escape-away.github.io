'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { formatNumber } from '@/lib/format';
import { countHomes } from '@/lib/homes-list';
import { useLiveHomes } from '@/lib/use-homes';

/** "14 stays": how many homes an area or a collection has now, or had when the page was built (`asOf`). */
export function HomeCount({ of, name, built, asOf }: { of: 'areas' | 'collections'; name: string; built: number; asOf: string }) {
  const t = useTranslations('destinations');
  const locale = useLocale() as Locale;
  const live = useLiveHomes(asOf);
  const count = live ? countHomes(live.units)[of][name] ?? 0 : built;
  return t('count', { count, countText: formatNumber(locale, count) });
}
