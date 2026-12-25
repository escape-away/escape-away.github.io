import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { metaLines, moreStays, pageTitles } from '@/lib/homes-list';
import { listingReviews } from '@/lib/listing-reviews';
import { reviewsOf } from '@/lib/reviews';
import { homeImage, ogImage, pageMetadata } from '@/lib/seo';
import { jsonLd, listingStructuredData } from '@/lib/structured-data';
import { compoundName, getUnit, homes, homesForLists, units } from '@/lib/units';
import { Listing } from '@/components/listing/listing';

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
    // Without a photo this site can read, a shared link shows the site's own picture, as the homepage's does.
    image: lead ? homeImage(lead, locale) : ogImage('hero-01', locale),
  });
}

/**
 * A listing page: the home as this build has it, for search engines, link previews and the first moment. Listing takes
 * over in the browser with what the booking system says of the home now.
 */
export default async function UnitPage({ params }: Props) {
  const { locale, unit: slug } = await params;
  setRequestLocale(locale);
  const unit = getUnit(slug);
  if (!unit) notFound();

  const data = listingStructuredData({
    unit,
    locale,
    destination: homes.labels.areas[unit.destination][locale],
    compound: compoundName(unit, locale),
    photos: unit.photos,
    reviews: reviewsOf(unit.code),
  });

  return (
    <>
      <Listing unit={unit} built={{ ...homesForLists, units: moreStays(homesForLists.units, unit) }} reviews={listingReviews(unit.code)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
    </>
  );
}
