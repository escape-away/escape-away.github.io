import type { Metadata } from 'next';
import { routing, type Locale } from '@/i18n/routing';
import { sharePicture, type HomePhoto } from './homes-list';
import { imageSlot } from './images';
import { localePath } from './locale-path';
import { site } from './site';

/**
 * A photo slot as the picture a shared link shows (WhatsApp, Facebook, X): the 1200 by 630 JPEG that
 * scripts/images.mjs makes for the slots pages share.
 */
export function ogImage(slot: string, locale: Locale) {
  const image = imageSlot(slot);
  if (!image) return undefined;
  return { url: `${site.url}/img/${slot}/share.jpg`, width: 1200, height: 630, alt: image.alt[locale] };
}

/** A home's photo as the picture a shared link shows: the 1200 by 630 JPEG the upload makes of every photo. */
export function homeImage(photo: HomePhoto, locale: Locale) {
  return { url: sharePicture(site.photosUrl, photo), width: 1200, height: 630, alt: photo.alt[locale] };
}

export { localePath };

type PageMeta = {
  locale: Locale;
  /** The page's path without the locale, e.g. "/owners". */
  path?: string;
  title: string;
  description: string;
  /** Use the title as-is instead of "<title> · Escape Away". */
  absolute?: boolean;
  /** The picture a shared link shows (WhatsApp, Facebook, X), as an absolute URL. */
  image?: { url: string; width: number; height: number; alt: string };
};

/** Title, description, canonical and the language pair (with English as x-default) for one page. */
export function pageMetadata({ locale, path = '/', title, description, absolute, image }: PageMeta): Metadata {
  const languages: Record<string, string> = {};
  for (const l of routing.locales) languages[l] = localePath(l, path);
  languages['x-default'] = localePath(routing.defaultLocale, path);
  const fullTitle = absolute ? title : `${title} · ${site.name}`;

  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: localePath(locale, path), languages },
    openGraph: {
      type: 'website',
      siteName: site.name,
      title: fullTitle,
      description,
      url: localePath(locale, path),
      locale: locale === 'ar' ? 'ar_EG' : 'en_US',
      alternateLocale: locale === 'ar' ? ['en_US'] : ['ar_EG'],
      ...(image ? { images: [image] } : {}),
    },
    ...(image ? { twitter: { card: 'summary_large_image', images: [image.url] } } : {}),
  };
}
