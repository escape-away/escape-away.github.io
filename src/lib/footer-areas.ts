import type { Locale } from '@/i18n/routing';
import type { FooterAreas } from '@/components/area-links';
import { allDestinations } from './destinations';
import { builtCounts, homes } from './units';

export const footerAreas = (locale: Locale): FooterAreas => ({
  areas: allDestinations.map((d) => ({ slug: d.slug, name: d.name[locale], built: (builtCounts.areas[d.slug] ?? 0) > 0 })),
  asOf: homes.generatedAt,
});
