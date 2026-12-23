import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { formatBaths, formatNumber } from '@/lib/format';
import type { HomesData, Unit } from '@/lib/homes-list';
import { priceText, type StaysWords } from '@/lib/pricing';
import { CarryLink } from './carry-link';
import { HomePhoto } from './home-photo';
import { PriceLine } from './price-line';
import { SaveButton } from './save-button';

/** "7 guests · 3 bedrooms · 2 baths", and the price line. */
export function unitFacts(unit: Unit, data: HomesData, locale: Locale, t: StaysWords) {
  return {
    facts: t('facts', {
      guests: unit.guests,
      bedrooms: unit.bedrooms,
      baths: unit.baths,
      guestsText: formatNumber(locale, unit.guests),
      bedroomsText: formatNumber(locale, unit.bedrooms),
      bathsText: formatBaths(locale, unit.baths),
    }),
    price: priceText(unit.price, data.rate, locale, t),
  };
}

/**
 * A unit in a list. The whole card is one link; the photo zooms inside its soft arch on hover. Drawn in the build and
 * again in the browser once the live homes list is in.
 */
export function UnitCard({
  unit,
  data,
  fresh = false,
  headingLevel = 'h3',
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
}: {
  unit: Unit;
  /** The list the unit is from: the names of its area and compound, and the day's rate. */
  data: HomesData;
  /** Published since this build: see CarryLink. */
  fresh?: boolean;
  headingLevel?: 'h2' | 'h3';
  /** The width the photo takes at each breakpoint. */
  sizes?: string;
}) {
  const t = useTranslations('stays');
  const locale = useLocale() as Locale;
  const { facts, price } = unitFacts(unit, data, locale, t as StaysWords);
  const Heading = headingLevel;
  const cover = unit.photos[0];

  return (
    <article className="group relative grid content-start gap-2">
      <span className="soft-arch mb-2 block aspect-[4/3]">
        {cover ? (
          <HomePhoto
            photo={cover}
            alt={cover.alt[locale]}
            sizes={sizes}
            className="transition-transform duration-[var(--duration-slow)] ease-[var(--ease-out)] group-hover:scale-[1.03]"
          />
        ) : (
          <span aria-hidden="true" className="block size-full bg-sand" />
        )}
      </span>
      <Heading className="line-clamp-3 pb-[var(--clamp-room)] font-body text-[length:var(--text-body)] font-medium leading-[var(--leading-clamp)] tracking-normal">
        <CarryLink href={`/stays/${unit.slug}`} fresh={fresh} className="no-underline after:absolute after:inset-0">
          {unit.name[locale]}
        </CarryLink>
      </Heading>
      <SaveButton slug={unit.slug} name={unit.name[locale]} />
      <p className="text-[length:var(--text-small)] text-fg-muted">
        {data.labels.compounds[unit.compound][locale]} · {data.labels.areas[unit.destination][locale]}
      </p>
      <p className="tabular text-[length:var(--text-small)]">{facts}</p>
      <p className="tabular">
        <PriceLine price={price} />
      </p>
    </article>
  );
}
