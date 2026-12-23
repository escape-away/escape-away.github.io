'use client';

import { useMemo, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import type { AreaInfo } from '@/lib/destinations';
import { formatNumber } from '@/lib/format';
import { countHomes, type HomesData } from '@/lib/homes-list';
import type { StaysWords } from '@/lib/pricing';
import { localePath } from '@/lib/locale-path';
import { whatsappLink } from '@/lib/site';
import { useHomes, useLiveHomes } from '@/lib/use-homes';
import { explorerItems, knownSlugs } from '../explorer/explorer-items';
import { HomePhoto } from '../home-photo';
import { AreaPhoto } from '../home/area-track';
import { UnitCard } from '../unit-card';
import { DestinationMap } from './destination-map';

/**
 * The parts of a destination page that follow the live homes list: how many stays, their compounds, the map and the
 * cards, and the other areas. Each starts as the page was built (`built`: this area's homes then) and stays so when the
 * list can't be read.
 */
function useArea(area: string, built: HomesData): HomesData {
  const data = useHomes(built);
  return useMemo(() => (data === built ? built : { ...data, units: data.units.filter((u) => u.destination === area) }), [data, built, area]);
}

export function AreaCountLink({ area, built, asOf }: { area: string; built: number; asOf: string }) {
  const t = useTranslations('destinations');
  const locale = useLocale() as Locale;
  const live = useLiveHomes(asOf);
  const count = live ? countHomes(live.units).areas[area] ?? 0 : built;
  const text = t('count', { count, countText: formatNumber(locale, count) });
  return count > 0 ? (
    <a href="#stays" className="link-underline">
      {text}
    </a>
  ) : (
    <span>{text}</span>
  );
}

/** The top photo of an area that has none of its own yet: its first home's. */
export function AreaCover({ area, built }: { area: string; built: HomesData }) {
  const cover = useArea(area, built).units[0]?.photos[0];
  return cover ? (
    <HomePhoto photo={cover} alt="" sizes="(max-width: 768px) 100vw, 60vw" eager />
  ) : (
    <span aria-hidden="true" className="block size-full bg-sand" />
  );
}

export function AreaCompounds({ area, built }: { area: string; built: HomesData }) {
  const t = useTranslations('destinations');
  const locale = useLocale() as Locale;
  const { units, labels } = useArea(area, built);
  const listedIn = [...new Set(units.map((u) => labels.compounds[u.compound][locale]))];
  if (!listedIn.length) return null;
  return (
    <div>
      <dt>{t('glance.listed')}</dt>
      <dd>{listedIn.join(locale === 'ar' ? '، ' : ', ')}</dd>
    </div>
  );
}

export function AreaStays({ area, areas, built }: { area: AreaInfo; areas: AreaInfo[]; built: HomesData }) {
  const t = useTranslations('destinations');
  const tStays = useTranslations('stays');
  const locale = useLocale() as Locale;
  const data = useArea(area.slug, built);
  const known = useMemo(() => knownSlugs(built), [built]);
  const items = useMemo(() => explorerItems(data, areas, known, locale, tStays as StaysWords), [data, areas, known, locale, tStays]);
  const name = area.name[locale];

  if (!data.units.length) {
    return (
      <p className="area-stays__more">
        <a href={whatsappLink()} target="_blank" rel="noopener" className="link-underline">
          {t('empty')}
        </a>
      </p>
    );
  }
  return (
    <>
      <DestinationMap items={items} center={area.center} zoom={area.zoom} />
      <div className="area-cards" data-count={data.units.length}>
        {data.units.map((unit) => (
          <UnitCard
            key={unit.slug}
            unit={unit}
            data={data}
            fresh={!known.has(unit.slug)}
            sizes="(max-width: 40rem) 100vw, (max-width: 64rem) 50vw, (max-width: 80rem) 30vw, 400px"
          />
        ))}
        {/* Fewer stays than a row holds: the rest of the row says more are coming, and who to ask. */}
        {data.units.length < 3 ? (
          <aside className="area-ask" aria-labelledby="area-ask-title">
            <h3 id="area-ask-title" className="t-subtitle">
              {t('askTitle', { area: name })}
            </h3>
            <p className="text-fg-muted">{t('askText')}</p>
            <a href={whatsappLink(t('askWhatsapp', { area: name }))} target="_blank" rel="noopener" className="btn btn--secondary">
              {t('askCta')}
            </a>
          </aside>
        ) : null}
      </div>
      <p className="area-stays__more">
        <a href={`${localePath(locale, '/')}?where=${area.slug}#stays`} className="link-underline">
          {t('explore')}
        </a>
      </p>
    </>
  );
}

/** The other areas with homes, under a destination page. */
export function OtherAreas({ areas, asOf }: { areas: { slug: string; name: string; built: number; photo: ReactNode }[]; asOf: string }) {
  const t = useTranslations('destinations');
  const locale = useLocale() as Locale;
  const live = useLiveHomes(asOf);
  const counts = live ? countHomes(live.units).areas : null;
  return (
    <ul className="area-more__list">
      {areas.map((d) => {
        const n = counts ? counts[d.slug] ?? 0 : d.built;
        if (!n) return null;
        return (
          <li key={d.slug}>
            <Link href={`/destinations/${d.slug}`} className="area-more__link">
              <span className="arch area-more__photo">{d.photo ?? <AreaPhoto slug={d.slug} live={live} sizes="(max-width: 48rem) 75vw, 34vw" />}</span>
              <span className="area-more__name">{d.name}</span>
              <span className="area-more__count tabular">{t('count', { count: n, countText: formatNumber(locale, n) })}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
