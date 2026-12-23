import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { areaInfo } from '@/lib/destinations';
import { homesForLists } from '@/lib/units';
import { StaysExplorer } from '../explorer/stays-explorer';
import { SectionTitle } from '../section-title';

/**
 * Where the search lands: the stays explorer. Every card is in the page as built, for search engines and
 * for the moment before the live homes list is in; the explorer shows the ones that fit the search and
 * the filters, beside the map.
 */
export async function StaysSection({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'staysSection' });

  return (
    <section id="stays" className="section bg-cream" aria-labelledby="stays-title">
      <div className="wrap">
        <SectionTitle id="stays-title" light={t('titleLight')} bold={t('titleBold')} />
        <StaysExplorer built={homesForLists} areas={areaInfo} />
      </div>
    </section>
  );
}
