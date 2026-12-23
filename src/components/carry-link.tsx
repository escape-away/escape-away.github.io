'use client';

import type { ComponentProps } from 'react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useSearch } from '@/lib/search-state';

/**
 * A link to a listing that carries the chosen dates and guests along, so nobody types them twice. `fresh`: a home
 * published since this build has no page to fetch ahead, so its link loads the address itself.
 */
export function CarryLink({ href, fresh = false, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string; fresh?: boolean }) {
  const locale = useLocale();
  const s = useSearch();
  const p = new URLSearchParams();
  if (s.checkin) p.set('in', s.checkin);
  if (s.checkout) p.set('out', s.checkout);
  if (s.adults) p.set('adults', String(s.adults));
  if (s.children) p.set('children', String(s.children));
  if (s.infants) p.set('infants', String(s.infants));
  const query = p.toString();
  if (fresh) {
    const { prefetch: _p, replace: _r, scroll: _s, locale: _l, ...anchor } = rest;
    return <a href={`/${locale}${href}/${query ? `?${query}` : ''}`} {...(anchor as ComponentProps<'a'>)} />;
  }
  return <Link href={query ? `${href}?${query}` : href} {...rest} />;
}
