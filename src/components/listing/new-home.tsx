'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { cutText, homeAt, stayAddress, type HomesData, type Rate, type Unit } from '@/lib/homes-list';
import { site } from '@/lib/site';
import { useHomesView, useLiveHomes } from '@/lib/use-homes';
import type { FooterAreas } from '../area-links';
import { MotionLoader } from '../motion-loader';
import { SiteFooter } from '../site-footer';
import { SiteHeader } from '../site-header';
import type { ListingReviewData } from './listing-reviews';
import { Listing } from './listing';

type Props = {
  /** When the build's list was written: an older live list isn't trusted. */
  asOf: string;
  /** The build's dollar rate, for a live list without one. */
  rate: Rate | null;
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
export function NewHome({ asOf, rate, reviews, footer, children }: Props) {
  // A list older than this build isn't trusted: it may still have a home that has left since.
  const list = useLiveHomes(asOf);
  const { status } = useHomesView();
  const [address, setAddress] = useState<ReturnType<typeof stayAddress>>(null);
  const [words, setWords] = useState<AbstractIntlMessages | null>(null);
  const [missing, setMissing] = useState(false);
  /** The home as first found, with the list it came from. */
  const [found, setFound] = useState<{ unit: Unit; from: HomesData } | null>(null);

  useEffect(() => {
    const at = stayAddress(window.location.pathname);
    setAddress(at);
    if (!at) setMissing(true);
    else wordsOf[at.locale]().then((m) => setWords(m.default as AbstractIntlMessages), () => setMissing(true));
  }, []);

  useEffect(() => {
    const unit = address && list ? homeAt(list, address.slug) : null;
    if (unit && list) setFound((was) => was ?? { unit, from: list });
  }, [address, list]);

  // No home counts as one this build has a page for, so every link from here loads its address.
  const built = useMemo<HomesData | null>(() => found && { generatedAt: asOf, rate, labels: found.from.labels, units: [], unreadable: [] }, [found, asOf, rate]);
  const unit = found?.unit ?? null;
  const given = missing || (!found && address !== null && status !== 'loading' && !(list && homeAt(list, address.slug)));
  const drawn = Boolean(unit && words && address && !missing);

  useEffect(() => {
    // The page's own timer shows its words again after 12 seconds. It runs until there is something to show, so that a
    // connection that stalls half way (the list in, the words not) never leaves the page empty.
    if (given || drawn) window.clearTimeout((window as unknown as { __eaStay?: number }).__eaStay);
    if (given) document.documentElement.removeAttribute('data-stay');
  }, [given, drawn]);

  useEffect(() => {
    if (!drawn || !address || !unit) return;
    const root = document.documentElement;
    root.lang = address.locale;
    root.dir = address.locale === 'ar' ? 'rtl' : 'ltr';
    document.title = `${cutText(unit.name[address.locale], 55)} · ${site.name}`;
  }, [drawn, address, unit]);

  if (!drawn || !found || !built || !words || !address) return children;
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
