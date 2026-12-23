import type { ReactNode } from 'react';
import { setRequestLocale } from 'next-intl/server';
import type { Locale } from '@/i18n/routing';
import { SiteFooter } from '@/components/site-footer';
import { MotionLoader } from '@/components/motion-loader';
import { SiteHeader } from '@/components/site-header';
import { footerAreas } from '@/lib/footer-areas';

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/** The guest website's frame: header, the page, footer. The system's screens don't carry it. */
export default async function SiteLayout({ children, params }: Props) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);

  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter {...footerAreas(locale)} />
      <MotionLoader />
    </>
  );
}
