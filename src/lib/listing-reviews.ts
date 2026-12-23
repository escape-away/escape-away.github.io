import type { ListingReviewData } from '@/components/listing/listing-reviews';
import { companyReviews, ratingOf, reviewsOf } from './reviews';

/** A home's own reviews with their average, and a few of what guests say about Escape Away, never a wall of them. */
export function listingReviews(code: string | null): ListingReviewData {
  const own = code ? reviewsOf(code) : [];
  return { own, rating: ratingOf(own), company: own.length ? [] : companyReviews().slice(0, 4) };
}
