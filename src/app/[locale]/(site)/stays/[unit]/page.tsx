import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format';
import { metaLines, pageTitles } from '@/lib/homes-list';
import type { StaysWords } from '@/lib/pricing';
import { reviewsOf } from '@/lib/reviews';
import { homeImage, pageMetadata } from '@/lib/seo';
import { site } from '@/lib/site';
import { jsonLd, listingStructuredData } from '@/lib/structured-data';
import { compoundName, getUnit, homes, homesForLists, units } from '@/lib/units';
import { AreaMap } from '@/components/listing/area-map';
import { Gallery } from '@/components/listing/gallery';
import { ListingReviews } from '@/components/listing/listing-reviews';
import { MoreStays } from '@/components/listing/more-stays';
import { RequestPanel } from '@/components/listing/request-panel';
import { SaveButton } from '@/components/save-button';
import { SectionTitle } from '@/components/section-title';
import { UnitCard, unitFacts } from '@/components/unit-card';

export const dynamicParams = false;

export function generateStaticParams() {
  return units.map((u) => ({ unit: u.slug }));
}

type Props = { params: Promise<{ locale: Locale; unit: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, unit: slug } = await params;
  const unit = getUnit(slug);
  if (!unit) return {};
  const t = await getTranslations({ locale, namespace: 'listing' });
  const lead = unit.photos[0];
  return pageMetadata({
    locale,
    path: `/stays/${unit.slug}`,
    title: pageTitles(units, locale).get(unit.code)!,
    description: metaLines(units, locale, t('metaTail')).get(unit.code)!,
    image: lead ? homeImage(lead, locale) : undefined,
  });
}

/**
 * A listing page. Photographs lead; the facts, the home's own words, what is there, where it is (an
 * area, never an address), what to know before booking and real reviews follow. Request to book sits
 * beside it all from laptops up and in a bar along the bottom on phones.
 */
export default async function UnitPage({ params }: Props) {
  const { locale, unit: slug } = await params;
  setRequestLocale(locale);
  const unit = getUnit(slug);
  if (!unit) notFound();

  const t = await getTranslations({ locale, namespace: 'listing' });
  const tStays = await getTranslations({ locale, namespace: 'stays' });
  const tTrust = await getTranslations({ locale, namespace: 'trust' });
  const area = homes.labels.areas[unit.destination];
  const { price } = unitFacts(unit, homes, locale, tStays as StaysWords);
  const compound = compoundName(unit, locale);
  const photos = unit.photos.map((photo) => ({ photo, alt: photo.alt[locale] }));
  const n = (v: number) => formatNumber(locale, v);

  const facts = [
    t('guests', { count: unit.guests, countText: n(unit.guests) }),
    t('bedrooms', { count: unit.bedrooms, countText: n(unit.bedrooms) }),
    t('beds', { count: unit.beds, countText: n(unit.beds) }),
    t('baths', { count: unit.baths, countText: n(unit.baths) }),
  ];

  // More stays: the same destination first, then the rest. The page shows three that sleep the party.
  const others = homesForLists.units
    .filter((u) => u.slug !== unit.slug)
    .sort((a, b) => Number(b.destination === unit.destination) - Number(a.destination === unit.destination));

  const data = listingStructuredData({
    unit,
    locale,
    destination: area[locale],
    compound,
    photos: unit.photos,
    reviews: reviewsOf(unit.code),
  });

  return (
    <>
      <article className="listing wrap" aria-labelledby="listing-title">
        <header className="listing__head">
          <nav aria-label={t('breadcrumb')} className="crumbs">
            <ol>
              <li>
                <Link href="/" className="link-underline">
                  {site.name}
                </Link>
              </li>
              <li>
                <Link href={`/destinations/${unit.destination}`} className="link-underline">
                  {area[locale]}
                </Link>
              </li>
              <li aria-current="page">{unit.name[locale]}</li>
            </ol>
          </nav>
          <h1 id="listing-title" className="listing__title">
            {unit.name[locale]}
          </h1>
          <div className="listing__where">
            <span>
              {compound} · {area[locale]}
            </span>
            <SaveButton slug={unit.slug} name={unit.name[locale]} variant="page" />
          </div>
        </header>

        <Gallery photos={photos} name={unit.name[locale]} />

        <div className="listing__body">
          <div className="listing__main">
            <div className="listing__intro">
              <ul className="listing__facts tabular">
                {facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
              <p className="listing__about">{unit.description[locale]}</p>
            </div>

            <section className="listing__section" aria-labelledby="amenities-title">
              <h2 id="amenities-title" className="listing__h2">
                {tStays('amenities')}
              </h2>
              <ul className="dots dots--two">
                {unit.amenities.map((a) => (
                  <li key={a}>{homes.labels.amenities[a][locale]}</li>
                ))}
              </ul>
            </section>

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
              <p className="listing__text">{t('whereText', { area: `${compound}, ${area[locale]}` })}</p>
              {unit.point ? <AreaMap center={[unit.point.lng, unit.point.lat]} /> : null}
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
              <ListingReviews code={unit.code} locale={locale} titleId="reviews-title" />
            </section>
          </div>

          <aside className="listing__aside" aria-label={t('requestLabel')}>
            <RequestPanel code={unit.code} name={unit.name[locale]} price={price} capacity={unit.guests} />
          </aside>
        </div>
      </article>

      {others.length ? (
        <MoreStays
          title={<SectionTitle id="more-title" light={t('moreLight')} bold={t('moreBold')} />}
          cards={others.map((u) => ({
            slug: u.slug,
            guests: u.guests,
            card: <UnitCard unit={u} data={homesForLists} sizes="(max-width: 40rem) 100vw, (max-width: 64rem) 50vw, 400px" />,
          }))}
        />
      ) : null}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
    </>
  );
}
