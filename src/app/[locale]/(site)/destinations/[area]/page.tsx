import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { allDestinations, areaInfo, getDestination } from '@/lib/destinations';
import { formatDate } from '@/lib/format';
import { imageSlot } from '@/lib/images';
import { homeImage, localePath, ogImage, pageMetadata } from '@/lib/seo';
import { site } from '@/lib/site';
import { destinationStructuredData, jsonLd } from '@/lib/structured-data';
import { builtCounts, homes, homesForLists, unitsIn } from '@/lib/units';
import { AreaCompounds, AreaCountLink, AreaCover, AreaStays, OtherAreas } from '@/components/destination/area-live';
import { Photo } from '@/components/photo';
import { SectionTitle } from '@/components/section-title';

export const dynamicParams = false;

export function generateStaticParams() {
  return allDestinations.map((d) => ({ area: d.slug }));
}

type Props = { params: Promise<{ locale: Locale; area: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, area } = await params;
  const destination = getDestination(area);
  if (!destination) return {};
  const { guide } = destination;
  const cover = unitsIn(destination.slug)[0]?.photos[0];
  return {
    ...pageMetadata({
      locale,
      path: `/destinations/${destination.slug}`,
      title: guide.title[locale],
      description: guide.description[locale],
      image: ogImage(destination.photo, locale) ?? (cover ? homeImage(cover, locale) : undefined),
    }),
    // Listed nowhere until it has a home: the next build after that lets search engines in.
    ...(builtCounts.areas[destination.slug] ? {} : { robots: { index: false, follow: true } }),
  };
}

/**
 * A destination page: what the place is and who it suits, answered up top in words that stand on
 * their own; the facts at a glance; the area's stays on the map and as cards; what to know before
 * going and the questions people ask about this place. Each guide is written for its own place, in
 * each language, so no two of these pages read alike. Owners get one band at the end. The stays, their
 * count and the other areas follow the live homes list (area-live.tsx).
 */
export default async function DestinationPage({ params }: Props) {
  const { locale, area } = await params;
  setRequestLocale(locale);
  const destination = getDestination(area);
  if (!destination) notFound();

  const { guide } = destination;
  const t = await getTranslations({ locale, namespace: 'destinations' });
  const tListing = await getTranslations({ locale, namespace: 'listing' });
  const tOwners = await getTranslations({ locale, namespace: 'owners' });

  const list = unitsIn(destination.slug);
  const built = { ...homesForLists, units: homesForLists.units.filter((u) => u.destination === destination.slug) };
  const [light, bold] = guide.heading[locale];

  const data = destinationStructuredData({
    destination,
    locale,
    title: `${guide.title[locale]} · ${site.name}`,
    stays: list,
  });

  return (
    <>
      <article className="area" aria-labelledby="area-title">
        <header className="wrap area-hero">
          <div className="area-hero__text">
            <nav aria-label={tListing('breadcrumb')} className="crumbs">
              <ol>
                <li>
                  <Link href="/" className="link-underline">
                    {site.name}
                  </Link>
                </li>
                <li aria-current="page">{destination.name[locale]}</li>
              </ol>
            </nav>
            <SectionTitle as="h1" id="area-title" light={light} bold={bold} />
            <p className="t-lead area-hero__answer">{guide.answer[locale]}</p>
            <p className="area-hero__meta tabular">
              <AreaCountLink area={destination.slug} built={built.units.length} asOf={homes.generatedAt} />
              <span>
                {t.rich('updated', {
                  when: formatDate(locale, guide.updated, { day: 'numeric', month: 'long', year: 'numeric' }),
                  date: (chunks) => <time dateTime={guide.updated}>{chunks}</time>,
                })}
              </span>
            </p>
          </div>
          <span className="arch area-hero__photo">
            {imageSlot(destination.photo) ? (
              <Photo slot={destination.photo} locale={locale} sizes="(max-width: 768px) 100vw, 60vw" eager />
            ) : (
              <AreaCover area={destination.slug} built={built} />
            )}
          </span>
        </header>

        <section className="wrap area-glance" aria-labelledby="glance-title">
          <h2 id="glance-title" className="area-h2 title-rule">
            {t('glanceTitle')}
          </h2>
          <dl className="glance">
            {guide.glance.map((row) => (
              <div key={row.key}>
                <dt>{t(`glance.${row.key}`)}</dt>
                <dd>{row[locale]}</dd>
              </div>
            ))}
            <AreaCompounds area={destination.slug} built={built} />
          </dl>
          <p className="area-note">{t('timesNote')}</p>
        </section>

        <section id="stays" className="wrap area-stays" aria-labelledby="stays-title">
          <SectionTitle id="stays-title" light={t('staysLight')} bold={t('staysBold')} />
          <AreaStays area={areaInfo.find((a) => a.slug === destination.slug)!} areas={areaInfo} built={built} />
        </section>

        <div className="wrap area-guide">
          <section aria-labelledby="know-title">
            <SectionTitle id="know-title" light={t('knowLight')} bold={t('knowBold')} />
            <ul className="dots area-know">
              {guide.know[locale].map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="questions-title">
            <SectionTitle id="questions-title" light={t('faqLight')} bold={t('faqBold')} />
            <dl className="area-faq">
              {guide.faq.map((item) => (
                <div key={item.q.en}>
                  <dt>{item.q[locale]}</dt>
                  <dd>{item.a[locale]}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <nav className="wrap area-more" aria-labelledby="more-title">
          <SectionTitle id="more-title" light={t('moreLight')} bold={t('moreBold')} />
          <OtherAreas
            areas={allDestinations
              .filter((d) => d.slug !== destination.slug)
              .map((d) => ({
                slug: d.slug,
                name: d.name[locale],
                built: builtCounts.areas[d.slug] ?? 0,
                photo: imageSlot(d.photo) ? <Photo slot={d.photo} locale={locale} sizes="(max-width: 48rem) 75vw, 34vw" /> : null,
              }))}
            asOf={homes.generatedAt}
          />
        </nav>
      </article>

      <section className="ground-navy area-owners" aria-labelledby="owners-title">
        <div className="wrap area-owners__inner">
          <div className="area-owners__text">
            <h2 id="owners-title" className="t-subtitle">
              {guide.owners[locale]}
            </h2>
            <p className="t-lead">{t('ownersText')}</p>
          </div>
          <a href={`${localePath(locale, '/owners')}#list-your-unit`} className="btn btn--on-navy">
            {tOwners('ctaEstimate')}
          </a>
        </div>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
    </>
  );
}
