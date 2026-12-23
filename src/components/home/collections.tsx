import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { builtCounts, homes } from '@/lib/units';
import { HomeCount } from '../home-count';
import { Photo } from '../photo';
import { SearchLink } from '../search-link';
import { SectionTitle } from '../section-title';

const collections = [
  { key: 'city', photo: 'coll-city' },
  { key: 'seaside', photo: 'coll-seaside' },
  { key: 'family', photo: 'coll-family' },
] as const;

/** The company profile's three collections, each an arch that filters the stays below. */
export async function Collections({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'collections' });

  return (
    <section id="collections" className="section bg-cream" aria-labelledby="collections-title">
      <div className="wrap">
        <SectionTitle id="collections-title" light={t('titleLight')} bold={t('titleBold')} />
        <ul className="tiles">
          {collections.map((c) => (
            <li key={c.key}>
              <SearchLink params={{ collection: c.key }} className="tile">
                <span className="arch tile__photo">
                  <Photo slot={c.photo} locale={locale} sizes="(max-width: 768px) 78vw, 30vw" />
                </span>
                <span className="tile__name">{t(c.key)}</span>
                <span className="tile__line">{t(`${c.key}Line`)}</span>
                <span className="tile__count tabular">
                  <HomeCount of="collections" name={c.key} built={builtCounts.collections[c.key] ?? 0} asOf={homes.generatedAt} />
                </span>
              </SearchLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
