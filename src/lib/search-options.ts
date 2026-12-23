import type { Locale } from '@/i18n/routing';
import type { AreaInfo } from './destinations';
import type { HomesData } from './homes-list';
import { normalize } from './normalize';

/** One suggestion in the hero's Where field: a destination or a compound. */
export type WhereOption = {
  value: string;
  kind: 'destination' | 'compound';
  label: Record<Locale, string>;
  /** For a compound, the destination it sits in. */
  in?: Record<Locale, string>;
  /** Everything the option can be found by, folded for Arabic and Latin variants. */
  keys: string;
};

/** The areas with a home, in the site's order, then the compounds of the homes, in theirs. */
export function whereOptions(areas: AreaInfo[], data: HomesData): WhereOption[] {
  const options: WhereOption[] = areas
    .filter((a) => data.units.some((u) => u.destination === a.slug))
    .map((a) => ({ value: a.slug, kind: 'destination', label: a.name, keys: normalize([a.name.en, a.name.ar, ...a.aliases].join(' ')) }));
  const seen = new Set<string>();
  for (const u of data.units) {
    if (seen.has(u.compound)) continue;
    seen.add(u.compound);
    const label = data.labels.compounds[u.compound];
    const area = areas.find((a) => a.slug === u.destination)!;
    options.push({
      value: u.compound,
      kind: 'compound',
      label,
      in: area.name,
      keys: normalize([u.compound, label.en, label.ar, area.name.en, area.name.ar].join(' ')),
    });
  }
  return options;
}
