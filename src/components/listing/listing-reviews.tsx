import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { calendarFormat, fromISO } from '@/lib/dates';
import { formatNumber, intlLocale } from '@/lib/format';
import type { Review } from '@/lib/reviews';

/** What the build knows of a home's reviews (data/reviews.json), and a few of Escape Away itself. */
export type ListingReviewData = { own: Review[]; rating: { value: number; count: number } | null; company: Review[] };

function Quote({ review, locale, by }: { review: Review; locale: Locale; by: string }) {
  const when = review.date
    ? calendarFormat(locale, { month: 'long', year: 'numeric' }).format(fromISO(review.date.length === 7 ? `${review.date}-01` : review.date))
    : null;
  return (
    <figure className="review">
      <blockquote lang={review.lang} dir={review.lang === 'ar' ? 'rtl' : 'ltr'} className="review__text">
        <p>&ldquo;{review.text}&rdquo;</p>
      </blockquote>
      <figcaption className="review__by">
        {by}
        {when ? <span className="tabular"> · {when}</span> : null}
        {review.rating ? <span className="tabular"> · {formatNumber(locale, review.rating)}/5</span> : null}
      </figcaption>
    </figure>
  );
}

/**
 * Reviews, only ever real ones (data/reviews.json). A home's own reviews show with their average once
 * there are any. Until then the page says so, and shows what guests have said about Escape Away,
 * labelled as that and never as a review of this home.
 */
export function ListingReviews({ own, rating, company, titleId }: ListingReviewData & { titleId: string }) {
  const t = useTranslations('listing');
  const tt = useTranslations('trust');
  const locale = useLocale() as Locale;

  if (own.length) {
    return (
      <>
        <h2 id={titleId} className="listing__h2">
          {t('reviewsTitle')}
        </h2>
        {rating ? (
          <p className="reviews__summary tabular">
            {t('ratingSummary', {
              value: new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rating.value),
              count: rating.count,
              countText: formatNumber(locale, rating.count),
            })}
          </p>
        ) : null}
        <ul className="reviews">
          {own.map((r) => (
            <li key={r.id}>
              <Quote review={r} locale={locale} by={r.name[locale]} />
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <>
      <h2 id={titleId} className="listing__h2">
        {t('reviewsTitle')}
      </h2>
      <p className="reviews__none">{t('noReviewsYet')}</p>
      {company.length ? (
        <div className="reviews__company">
          <p className="reviews__company-title">{t('companyReviewsTitle')}</p>
          <ul className="reviews">
            {company.map((r) => (
              <li key={r.id}>
                <Quote review={r} locale={locale} by={tt('quoteBy', { name: r.name[locale] })} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
