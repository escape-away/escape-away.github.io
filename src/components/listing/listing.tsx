'use client';

import { useEffect } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { formatBaths, formatNumber } from '@/lib/format';
import { homeNow, moreStays, type HomesData, type Unit } from '@/lib/homes-list';
import type { StaysWords } from '@/lib/pricing';
import { site } from '@/lib/site';
import { useHomes } from '@/lib/use-homes';
import { knownSlugs } from '../explorer/explorer-items';
import { SaveButton } from '../save-button';
import { SectionTitle } from '../section-title';
import { UnitCard, unitFacts } from '../unit-card';
import { AreaMap } from './area-map';
import { Gallery } from './gallery';
import { ListingReviews, type ListingReviewData } from './listing-reviews';
import { MoreStays } from './more-stays';
import { RequestPanel } from './request-panel';

type Props = {
  /** The home as the page was built with it, or as the live list just gave it on the page of a home newer than the build. */
  unit: Unit;
  /** The list that home is from, when it isn't the build's: the names of its area, compound and the rest. */
  from?: HomesData;
  /** The build's copy of the homes "More stays" may show, for until the live list is in and for when it can't be read. */
  built: HomesData;
  reviews: ListingReviewData;
};

/**
 * A listing page. Photographs lead; the facts, the home's own words, what is there, where it is (an area, never an
 * address), what to know before booking and real reviews follow. Request to book sits beside it all from laptops up and
 * in a bar along the bottom on phones.
 *
 * It shows the home as the booking system has it now: its words, price and photos follow the live homes list. A home no
 * longer published says so and offers others, and nothing on it can be requested. When the list can't be read, the page
 * stays as it was built.
 */
export function Listing({ unit, from, built, reviews }: Props) {
  const data = useHomes(built);
  const now = homeNow(unit, data === built ? null : data, unit.code);
  const home = now === 'gone' || now === null ? null : now;
  // A home the live list doesn't have (this version of the site can't read it, or it has left) keeps the names it came with.
  const own = from ?? built;
  const names = home && data.units.includes(home) ? data : own;
  const locale = useLocale() as Locale;

  // The tab says a new name too; the built title stays otherwise.
  const renamed = home && home.name[locale] !== unit.name[locale] ? home.name[locale] : null;
  useEffect(() => {
    if (renamed) document.title = `${renamed} · ${site.name}`;
  }, [renamed]);

  return (
    <>
      {home ? <Home unit={home} data={names} reviews={reviews} /> : <Gone unit={unit} from={own} />}
      <Others unit={unit} data={data} built={built} />
    </>
  );
}

function Home({ unit, data, reviews }: { unit: Unit; data: HomesData; reviews: ListingReviewData }) {
  const t = useTranslations('listing');
  const tStays = useTranslations('stays');
  const tTrust = useTranslations('trust');
  const locale = useLocale() as Locale;
  const area = data.labels.areas[unit.destination][locale];
  const compound = data.labels.compounds[unit.compound][locale];
  const { price } = unitFacts(unit, data, locale, tStays as StaysWords);
  const photos = unit.photos.map((photo) => ({ photo, alt: photo.alt[locale] }));
  const n = (v: number) => formatNumber(locale, v);

  const facts = [
    t('guests', { count: unit.guests, countText: n(unit.guests) }),
    t('bedrooms', { count: unit.bedrooms, countText: n(unit.bedrooms) }),
    t('beds', { count: unit.beds, countText: n(unit.beds) }),
    t('baths', { count: unit.baths, countText: formatBaths(locale, unit.baths) }),
    ...(unit.sizeM2 ? [t('size', { countText: n(unit.sizeM2) })] : []),
    ...(unit.minNights && unit.minNights > 1 ? [t('minNights', { count: unit.minNights, countText: n(unit.minNights) })] : []),
  ];

  return (
    <article className="listing wrap" aria-labelledby="listing-title">
      <header className="listing__head">
        <Crumbs area={{ slug: unit.destination, name: area }} name={unit.name[locale]} />
        <h1 id="listing-title" className="listing__title">
          {unit.name[locale]}
        </h1>
        <div className="listing__where">
          <span>
            {compound} · {area}
          </span>
          <SaveButton slug={unit.slug} name={unit.name[locale]} variant="page" />
        </div>
      </header>

      {/* Its photos changed since the build: a new gallery, never one still counting the old ones. */}
      <Gallery key={photos.map((p) => p.photo.name).join()} photos={photos} name={unit.name[locale]} />

      <div className="listing__body">
        <div className="listing__main">
          <div className="listing__intro">
            <ul className="listing__facts tabular">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
            {unit.description[locale].split(/\n\s*\n/).map((paragraph, i) => (
              <p key={i} className="listing__about">
                {paragraph}
              </p>
            ))}
          </div>

          {unit.amenities.length ? (
            <section className="listing__section" aria-labelledby="amenities-title">
              <h2 id="amenities-title" className="listing__h2">
                {tStays('amenities')}
              </h2>
              <ul className="dots dots--two">
                {unit.amenities.map((a) => (
                  <li key={a}>{data.labels.amenities[a][locale]}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="listing__section" aria-labelledby="includes-title">
            <h2 id="includes-title" className="listing__h2">
              {t('includesTitle')}
            </h2>
            <ul className="dots dots--two">
              {(['promise1', 'promise2', 'promise3', 'promise4'] as const).map((key) => (
                <li key={key}>{tTrust(key)}</li>
              ))}
            </ul>
          </section>

          <section className="listing__section" aria-labelledby="where-title">
            <h2 id="where-title" className="listing__h2">
              {t('whereTitle')}
            </h2>
            <p className="listing__text">{t('whereText', { area: `${compound}, ${area}` })}</p>
            {unit.point ? <AreaMap key={`${unit.point.lat},${unit.point.lng}`} center={[unit.point.lng, unit.point.lat]} /> : null}
          </section>

          <section className="listing__section" aria-labelledby="know-title">
            <h2 id="know-title" className="listing__h2">
              {t('knowTitle')}
            </h2>
            <ul className="dots">
              <li>{t('know1')}</li>
              <li>{t('know2')}</li>
              <li>{t('know3')}</li>
              <li>
                {t.rich('know4', {
                  link: (chunks) => (
                    <Link href="/cancellation" className="link-inline">
                      {chunks}
                    </Link>
                  ),
                })}
              </li>
            </ul>
          </section>

          <section className="listing__section" aria-labelledby="reviews-title">
            <ListingReviews {...reviews} titleId="reviews-title" />
          </section>
        </div>

        <aside className="listing__aside" aria-label={t('requestLabel')}>
          <RequestPanel code={unit.code} name={unit.name[locale]} price={price} capacity={unit.guests} minNights={unit.minNights} />
        </aside>
      </div>
    </article>
  );
}

function Crumbs({ area, name }: { area: { slug: string; name: string }; name: string }) {
  const t = useTranslations('listing');
  return (
    <nav aria-label={t('breadcrumb')} className="crumbs">
      <ol>
        <li>
          <Link href="/" className="link-underline">
            {site.name}
          </Link>
        </li>
        <li>
          <Link href={`/destinations/${area.slug}`} className="link-underline">
            {area.name}
          </Link>
        </li>
        <li aria-current="page">{name}</li>
      </ol>
    </nav>
  );
}

/** The old page of a home that has left: it says so, and the other stays follow. The next build takes the page away. */
function Gone({ unit, from }: { unit: Unit; from: HomesData }) {
  const t = useTranslations('listing');
  const locale = useLocale() as Locale;
  return (
    <article className="listing wrap" aria-labelledby="listing-title">
      <meta name="robots" content="noindex" />
      <header className="listing__head">
        <Crumbs area={{ slug: unit.destination, name: from.labels.areas[unit.destination][locale] }} name={unit.name[locale]} />
        <h1 id="listing-title" className="listing__title">
          {t('goneTitle')}
        </h1>
        <p className="listing__text">{t('goneText', { name: unit.name[locale] })}</p>
        <p>
          <Link href={{ pathname: '/', hash: 'stays' }} className="btn btn--primary">
            {t('goneCta')}
          </Link>
        </p>
      </header>
    </article>
  );
}

/**
 * More stays: the same destination first, then the rest. The page shows three that sleep the party. A home the page wasn't
 * built with opens by loading its address (fresh), which works whether the site has a page for it yet or not.
 */
function Others({ unit, data, built }: { unit: Unit; data: HomesData; built: HomesData }) {
  const t = useTranslations('listing');
  const known = knownSlugs(built);
  const others = moreStays(data.units, unit);
  if (!others.length) return null;
  return (
    <MoreStays
      title={<SectionTitle id="more-title" light={t('moreLight')} bold={t('moreBold')} />}
      cards={others.map((u) => ({
        slug: u.slug,
        guests: u.guests,
        card: <UnitCard unit={u} data={data} fresh={!known.has(u.slug)} sizes="(max-width: 40rem) 100vw, (max-width: 64rem) 50vw, 400px" />,
      }))}
    />
  );
}
