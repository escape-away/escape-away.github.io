import type { Locale } from '@/i18n/routing';

/** Every kind of home a unit can be, with its label in both languages. Keys match the units table. */
export const unitTypeLabels = {
  studio: { en: 'Studio', ar: 'استوديو' },
  apartment: { en: 'Apartment', ar: 'شقة' },
  chalet: { en: 'Chalet', ar: 'شاليه' },
  villa: { en: 'Villa', ar: 'فيلا' },
  duplex: { en: 'Duplex', ar: 'دوبلكس' },
  penthouse: { en: 'Penthouse', ar: 'بنتهاوس' },
  townhouse: { en: 'Townhouse', ar: 'تاون هاوس' },
} as const satisfies Record<string, Record<Locale, string>>;

export type UnitType = keyof typeof unitTypeLabels;

/** The kinds the homes are, once each: the ones above in their order, then any staff have added since. */
export function typesInOrder(types: string[]): string[] {
  const known = Object.keys(unitTypeLabels);
  const place = (type: string) => (known.includes(type) ? known.indexOf(type) : known.length);
  return [...new Set(types)].sort((a, b) => place(a) - place(b) || a.localeCompare(b));
}
