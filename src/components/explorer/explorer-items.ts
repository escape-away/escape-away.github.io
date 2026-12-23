import type { Locale } from '@/i18n/routing';
import type { AreaInfo } from '@/lib/destinations';
import type { ExplorerItem } from '@/lib/explorer';
import { formatUsd } from '@/lib/format';
import type { HomesData } from '@/lib/homes-list';
import { normalize } from '@/lib/normalize';
import { priceUsd, type StaysWords } from '@/lib/pricing';
import { unitFacts } from '../unit-card';

/**
 * What the map and the explorer need about each stay, in the page's language: the homepage explorer takes every stay, a
 * destination page the stays in its area. `known`: the homes this build has pages for.
 */
export function explorerItems(data: HomesData, areas: AreaInfo[], known: ReadonlySet<string>, locale: Locale, t: StaysWords): ExplorerItem[] {
  return data.units.map((u) => {
    const area = data.labels.areas[u.destination];
    const compound = data.labels.compounds[u.compound];
    const { facts, price } = unitFacts(u, data, locale, t);
    const cover = u.photos[0];
    const usd = priceUsd(u.price, data.rate);
    return {
      slug: u.slug,
      code: u.code,
      href: `/stays/${u.slug}`,
      fresh: !known.has(u.slug),
      name: u.name[locale],
      area: `${compound[locale]} · ${area[locale]}`,
      facts,
      price,
      pin: usd ? formatUsd(locale, usd) : data.labels.types[u.type][locale],
      photo: cover ? { photo: cover, alt: cover.alt[locale] } : null,
      destination: u.destination,
      compound: u.compound,
      type: u.type,
      bedrooms: u.bedrooms,
      guests: u.guests,
      amenities: u.amenities,
      collections: u.collections,
      priceUsd: usd,
      lngLat: u.point ? [u.point.lng, u.point.lat] : null,
      keys: normalize(
        [u.name.en, u.name.ar, u.compound, compound.en, compound.ar, area.en, area.ar, ...(areas.find((a) => a.slug === u.destination)?.aliases ?? []), u.code].join(' '),
      ),
    };
  });
}

/** The slugs of the homes this build has pages for. */
export const knownSlugs = (built: HomesData): ReadonlySet<string> => new Set(built.units.map((u) => u.slug));
