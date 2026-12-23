'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { cutText, homeAt, stayAddress, type HomesData, type Unit } from '@/lib/homes-list';
import { site } from '@/lib/site';
import { useHomesView, useLiveHomes } from '@/lib/use-homes';
import type { FooterAreas } from '../area-links';
import { MotionLoader } from '../motion-loader';
import { SiteFooter } from '../site-footer';
import { SiteHeader } from '../site-header';
import type { ListingReviewData } from './listing-reviews';
import { Listing } from './listing';

type Props = {
  built: HomesData;
  reviews: ListingReviewData;
  footer: Record<Locale, FooterAreas>;
  /** The usual "page not found". */
  children: ReactNode;
};

const wordsOf: Record<Locale, () => Promise<{ default: unknown }>> = {
  en: () => import('@/messages/en.json'),
  ar: () => import('@/messages/ar.json'),
};

/**
 * The page of a home published since the last build, at its own address: the site has no file there yet, so GitHub Pages
 * answers with "page not found", which looks the address up in the live homes list and draws the home, in the address's
 * language, with the site's header and footer. The next nightly build makes the page itself. Any other address, or one the
 * list doesn't have, gets the usual page (children). not-found.tsx keeps that page hidden while a home's address is being
 * looked up, so that a guest never sees it flash by.
 *
 * Once drawn, the home stays: if it leaves while the guest is on the page, Listing says so, as on any home's page.
 */
export function NewHome({ built, reviews, footer, children }: Props) {
  // A list older than this build isn't trusted: it may still have a home that has left since.
  const list = useLiveHomes(built.generatedAt);
  const { status } = useHomesView();
  const [address, setAddress] = useState<ReturnType<typeof stayAddress>>(null);
  const [words, setWords] = useState<AbstractIntlMessages | null>(null);
  const [missing, setMissing] = useState(false);
  /** The home as first found, with the list it came from. */
  const [found, setFound] = useState<{ unit: Unit; from: HomesData } | null>(null);

  useEffect(() => {
    // This takes over from the page's own timer, which shows its words again if these scripts never run.
    window.clearTimeout((window as unknown as { __eaStay?: number }).__eaStay);
    const at = stayAddress(window.location.pathname);
    setAddress(at);
    if (!at) setMissing(true);
    else wordsOf[at.locale]().then((m) => setWords(m.default as AbstractIntlMessages), () => setMissing(true));
  }, []);

  useEffect(() => {
    const unit = address && list ? homeAt(list, address.slug) : null;
    if (unit && list) setFound((was) => was ?? { unit, from: list });
  }, [address, list]);

  const unit = found?.unit ?? null;
  const given = missing || (!found && address !== null && status !== 'loading' && !(list && homeAt(list, address.slug)));
  const drawn = Boolean(unit && words && address && !missing);

  useEffect(() => {
    if (given) document.documentElement.removeAttribute('data-stay');
  }, [given]);

  useEffect(() => {
    if (!drawn || !address || !unit) return;
    const root = document.documentElement;
    root.lang = address.locale;
    root.dir = address.locale === 'ar' ? 'rtl' : 'ltr';
    document.title = `${cutText(unit.name[address.locale], 55)} · ${site.name}`;
  }, [drawn, address, unit]);

  if (!drawn || !found || !words || !address) return children;
  return (
    <NextIntlClientProvider locale={address.locale} messages={words} timeZone="Africa/Cairo">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <Listing unit={found.unit} from={found.from} built={built} reviews={reviews} />
      </main>
      <SiteFooter {...footer[address.locale]} />
      <MotionLoader />
    </NextIntlClientProvider>
  );
}
