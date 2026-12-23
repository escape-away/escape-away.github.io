'use client';

import { useLocale } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { useLiveHomes } from '@/lib/use-homes';

/** The home a review is of, linked while it is published. The review stays when the home has left; the link doesn't. */
export function ReviewHome({ code, slug, name, asOf }: { code: string; slug: string; name: string; asOf: string }) {
  const locale = useLocale() as Locale;
  const live = useLiveHomes(asOf);
  const home = live?.units.find((u) => u.code === code);
  if (live && !home && !live.unreadable.includes(code)) return null;
  return (
    <>
      {' · '}
      <Link href={`/stays/${slug}`} className="trust__home">
        {home ? home.name[locale] : name}
      </Link>
    </>
  );
}
