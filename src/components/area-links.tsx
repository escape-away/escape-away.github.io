'use client';

import { Link } from '@/i18n/navigation';
import { useLiveHomes } from '@/lib/use-homes';

/** Every area in the page's language, whether it had a home when the page was built, and when that was. */
export type FooterAreas = { areas: { slug: string; name: string; built: boolean }[]; asOf: string };

/**
 * The footer's areas: those with homes. The footer is on every page, so it only follows the live homes list where
 * something else on the page reads it; elsewhere it shows the last build's areas.
 */
export function AreaLinks({ areas, asOf, className }: FooterAreas & { className: string }) {
  const live = useLiveHomes(asOf, { ask: false });
  return areas
    .filter((a) => (live ? live.units.some((u) => u.destination === a.slug) : a.built))
    .map((a) => (
      <li key={a.slug}>
        <Link href={`/destinations/${a.slug}`} className={className}>
          {a.name}
        </Link>
      </li>
    ));
}
