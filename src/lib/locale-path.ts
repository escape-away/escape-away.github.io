import type { Locale } from '@/i18n/routing';

/** A path inside a locale, in the trailing-slash form the static export writes. */
export function localePath(locale: Locale, path = '/') {
  const inner = path.replace(/^\/+|\/+$/g, '');
  return inner ? `/${locale}/${inner}/` : `/${locale}/`;
}
