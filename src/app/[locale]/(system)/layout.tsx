import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { common } from '@/system/copy';
import { SystemRoot } from '@/system/ui/overlays';
import '@/styles/system.css';

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/** The system demo runs on sample data: search engines never list it, even on the live site. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The Escape Away system: admin screens, the housekeeping app and the owner portal share one demo memory.
 * A banner above every screen says the data is made up and sends staff to the real system.
 */
export default async function SystemLayout({ children, params }: Props) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const lang = locale === 'ar' ? 'ar' : 'en';
  return (
    <>
      <p className="sys sys-banner" role="note">
        {common[lang].demoBanner} <a href="https://admin.escape-away.com/" dir="ltr">admin.escape-away.com</a>.
      </p>
      <SystemRoot>{children}</SystemRoot>
    </>
  );
}
