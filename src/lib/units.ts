import raw from '@data/homes.json';
import currency from '@data/currency.json';
import type { Locale } from '@/i18n/routing';
import { destinationSlugs } from './destination-slugs';
import { countHomes, parseHomes, rateOf, slimCopy, type HomesData, type Unit } from './homes-list';

export type { Unit };

/**
 * The homes this build bakes in: data/homes.json, which scripts/fetch-homes.mjs refreshes from the booking system before
 * each build. For the build alone: a component that runs in the browser gets what it needs of them as props, and reads
 * the live list through use-homes.ts.
 */
const parsed = parseHomes(raw, destinationSlugs, Number.MAX_SAFE_INTEGER);
if (!parsed) throw new Error('data/homes.json has no home that can be read: put back the committed copy (git checkout data/homes.json)');
if (!(currency.egpPerUsd > 0)) throw new Error('data/currency.json: egpPerUsd must be a positive number');

export const homes: HomesData = { ...parsed, rate: rateOf(parsed.rate, { day: currency.asOf, egpPerUsd: currency.egpPerUsd }) };
export const units = homes.units;
/** What lists of homes are drawn from. One object for the whole page, so that its data travels once. */
export const homesForLists = slimCopy(homes);
export const builtCounts = countHomes(units);

export function getUnit(slug: string) {
  return units.find((u) => u.slug === slug);
}

export function unitsIn(destination: string) {
  return units.filter((u) => u.destination === destination);
}

export function compoundName(unit: Unit, locale: Locale) {
  return homes.labels.compounds[unit.compound][locale];
}
