'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format';
import { countHomes, type HomesData } from '@/lib/homes-list';
import { useLiveHomes } from '@/lib/use-homes';
import { HomePhoto } from '../home-photo';

export type AreaTile = {
  slug: string;
  name: string;
  intro: string;
  /** How many homes it had when the page was built. */
  built: number;
  /** Its own photo, or null for an area whose photo isn't in yet: its first home's stands in. */
  photo: ReactNode;
};

/** An area's first home's photo, until the area has one of its own; sand until the live list is in. */
export function AreaPhoto({ slug, live, sizes }: { slug: string; live: HomesData | null; sizes: string }) {
  const cover = live?.units.find((u) => u.destination === slug)?.photos[0];
  return cover ? <HomePhoto photo={cover} alt="" sizes={sizes} /> : <span aria-hidden="true" className="block size-full bg-sand" />;
}

/** The homepage's row of areas: those with a home now, each with how many. An area's first home brings it in. */
export function AreaTrack({ tiles, asOf, head }: { tiles: AreaTile[]; asOf: string; head: ReactNode }) {
  const td = useTranslations('destinations');
  const locale = useLocale() as Locale;
  const live = useLiveHomes(asOf);
  const counts = live ? countHomes(live.units).areas : null;
  const shown = tiles.map((tile) => ({ ...tile, count: counts ? counts[tile.slug] ?? 0 : tile.built })).filter((tile) => tile.count > 0);

  return (
    <section
      id="destinations"
      data-dest
      className="dest bg-cream"
      aria-labelledby="dest-title"
      style={{ '--dest-count': shown.length } as CSSProperties}
    >
      <div className="dest__sticky">
        {head}
        <div className="dest__viewport" data-dest-viewport>
          <ul className="dest__track" data-dest-track>
            {shown.map((d) => (
              <li key={d.slug} className="dest__card">
                <Link href={`/destinations/${d.slug}`} className="dest__link">
                  <span className="arch dest__photo">{d.photo ?? <AreaPhoto slug={d.slug} live={live} sizes="(max-width: 768px) 110vw, 41vw" />}</span>
                  <span className="dest__name">{d.name}</span>
                  <span className="dest__count tabular">{td('count', { count: d.count, countText: formatNumber(locale, d.count) })}</span>
                  <span className="dest__intro">{d.intro}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
