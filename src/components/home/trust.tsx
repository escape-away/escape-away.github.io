import { getTranslations } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { calendarFormat, fromISO } from '@/lib/dates';
import { formatNumber, intlLocale } from '@/lib/format';
import { featuredReviews } from '@/lib/reviews';
import { site } from '@/lib/site';
import { units } from '@/lib/units';
import { SectionTitle } from '../section-title';

/**
 * Proof, told plainly: the company's real figures in one sentence (never a stat strip), its guest
 * promises in an even two-by-two grid, three real reviews (the guest's first name, the month and the
 * home they stayed in, in the page's language first), the Airbnb rating with a link to read every
 * review there, and where else the homes are listed.
 */
export async function Trust({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'trust' });
  const picks = featuredReviews(locale);
  const month = calendarFormat(locale, { month: 'long', year: 'numeric' });
  const { airbnb } = site;

  return (
    <section className="section bg-sand trust" aria-labelledby="trust-title">
      <div className="wrap trust__grid">
        <div className="trust__main">
          <SectionTitle id="trust-title" light={t('titleLight')} bold={t('titleBold')} />
          <p className="trust__numbers">{t.rich('numbers', { b: (chunks) => <strong>{chunks}</strong> })}</p>
          <ul className="trust__promises">
            {(['promise1', 'promise2', 'promise3', 'promise4'] as const).map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
        </div>
        <div className="trust__side">
          {picks.length ? (
            <ul className="trust__reviews" aria-label={t('reviewsLabel')}>
              {picks.map((r) => {
                const home = units.find((u) => u.code === r.unit);
                return (
                  <li key={r.id}>
                    <figure className="trust__quote">
                      <blockquote lang={r.lang} dir={r.lang === 'ar' ? 'rtl' : 'ltr'}>
                        <p>&ldquo;{r.text}&rdquo;</p>
                      </blockquote>
                      <figcaption>
                        {r.name[locale]}
                        <span className="tabular"> · {month.format(fromISO(`${r.date!.slice(0, 7)}-01`))}</span>
                        {home ? (
                          <>
                            {' · '}
                            <Link href={`/stays/${home.slug}`} className="trust__home">
                              {home.name[locale]}
                            </Link>
                          </>
                        ) : null}
                      </figcaption>
                    </figure>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="trust__rating">
            {t.rich('airbnb', {
              value: new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(airbnb.rating),
              count: airbnb.reviews,
              countText: formatNumber(locale, airbnb.reviews),
              b: (chunks) => <strong>{chunks}</strong>,
            })}{' '}
            <a href={airbnb.profileUrl} target="_blank" rel="noopener" className="trust__rating-link">
              {t('airbnbLink')}
            </a>
          </p>
        </div>
        <div className="trust__listed">
          <p>{t('platforms')}</p>
        </div>
      </div>
    </section>
  );
}
