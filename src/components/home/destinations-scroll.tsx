import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { allDestinations } from '@/lib/destinations';
import { imageSlot } from '@/lib/images';
import { builtCounts, homes } from '@/lib/units';
import { Photo } from '../photo';
import { SectionTitle } from '../section-title';
import { AreaTrack, type AreaTile } from './area-track';

/**
 * Act 2 opens with the places. On wider screens the section holds still (CSS sticky) while
 * scrolling moves the row sideways (GSAP scrubs the transform); on phones, with reduced motion, or
 * without JavaScript it is a plain swipe row. Every area is handed over; the row shows those with homes.
 */
export async function DestinationsScroll({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'destinationsSection' });
  const tiles: AreaTile[] = allDestinations.map((d) => ({
    slug: d.slug,
    name: d.name[locale],
    intro: d.intro[locale],
    built: builtCounts.areas[d.slug] ?? 0,
    photo: imageSlot(d.photo) ? <Photo slot={d.photo} locale={locale} sizes="(max-width: 768px) 110vw, 41vw" /> : null,
  }));

  return (
    <AreaTrack
      tiles={tiles}
      asOf={homes.generatedAt}
      head={
        <div className="wrap dest__head">
          <SectionTitle id="dest-title" light={t('titleLight')} bold={t('titleBold')} />
          <p className="t-lead text-fg-muted">{t('lead')}</p>
        </div>
      }
    />
  );
}
