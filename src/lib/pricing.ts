import type { Locale } from '@/i18n/routing';
import { formatEgp, formatUsd } from './format';
import { nightPrice, type Rate, type Unit } from './homes-list';

/**
 * Money on the website. Staff set each home's nightly price in the booking system, in whole dollars or pounds, and the
 * homes list brings it here with the day's rate. Every page shows dollars first and the pounds beside them, rounded to
 * the nearest EGP 10 and marked as approximate (nightPrice in homes-list.ts is the one place that converts).
 */

/** A price as the page shows it: the dollar line, and its pound equivalent set smaller after it. */
export type PriceText = { text: string; equivalent: string | null };

/** The words of the "stays" messages, as useTranslations and getTranslations both give them. */
export type StaysWords = (key: 'from' | 'equivalent' | 'priceOnRequest' | 'facts', values?: Record<string, string | number>) => string;

export function priceText(price: Unit['price'], rate: Rate | null, locale: Locale, t: StaysWords): PriceText {
  // Without any rate (never in practice: the build has one), a price in dollars still shows, alone.
  if (!rate) return price.currency === 'USD' ? { text: t('from', { price: formatUsd(locale, price.night) }), equivalent: null } : { text: t('from', { price: formatEgp(locale, price.night) }), equivalent: null };
  const { usd, egp } = nightPrice(price, rate.egpPerUsd);
  if (usd === null) return { text: t('from', { price: formatEgp(locale, egp) }), equivalent: null };
  return { text: t('from', { price: formatUsd(locale, usd) }), equivalent: t('equivalent', { price: formatEgp(locale, egp) }) };
}

/** The nightly price in whole dollars, for the map's pins and the price filter. */
export function priceUsd(price: Unit['price'], rate: Rate | null): number | null {
  return rate ? nightPrice(price, rate.egpPerUsd).usd : price.currency === 'USD' ? price.night : null;
}
