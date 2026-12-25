import type { HomePhoto as Photo } from '@/lib/homes-list';
import { photoFile, photoSrcSet } from '@/lib/homes-list';
import { site } from '@/lib/site';
import { EaMark } from './ea-mark';
import { PhotoPreload } from './photo-preload';

type Props = {
  photo: Photo;
  alt: string;
  /** The width this photo takes at each breakpoint, e.g. "(max-width: 768px) 100vw, 50vw". */
  sizes: string;
  /** For the one photo that is the page's largest paint: fetched first, and preloaded. */
  eager?: boolean;
  className?: string;
};

/** In a home's photo's place when it has none this site can read: the brand's sand with its mark, never an empty hole. */
export function NoPhoto() {
  return (
    <span aria-hidden="true" className="grid size-full place-items-center bg-sand text-fg-muted">
      <EaMark />
    </span>
  );
}

/**
 * A home's photo, from the booking system's feed site, in the widths staff's upload made (WebP, or JPEG where their
 * browser can't make WebP). The brand's sand shows until it arrives. The <picture> takes no box of its own, as
 * SlotImage's, so frames that size their photo with `> picture > img` work for both.
 */
export function HomePhoto({ photo, alt, sizes, eager = false, className }: Props) {
  const srcSet = photoSrcSet(site.photosUrl, photo);
  // For a browser that reads no srcset: a middling width every photo has.
  const src = photoFile(site.photosUrl, photo, photo.widths.includes(960) ? 960 : photo.widths[0]);
  return (
    <>
      {eager ? <PhotoPreload href={src} srcSet={srcSet} sizes={sizes} type={photo.format === 'jpeg' ? 'image/jpeg' : 'image/webp'} /> : null}
      <picture className="contents">
        {/* eslint-disable-next-line @next/next/no-img-element -- made in their widths already, on another host */}
        <img
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={alt}
          width={photo.width}
          height={photo.height}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
          decoding="async"
          className={className}
          style={{ backgroundColor: 'var(--ea-sand)' }}
        />
      </picture>
    </>
  );
}
