'use client';

import { useSyncExternalStore } from 'react';
import { homeCalendar, nextExpiryDelay, readAvailability, readCapped, serverNowFrom, type AvailabilityFile, type HomeCalendar } from './availability';
import { site } from './site';

/**
 * The booking system's free dates in the browser: availability.json, fetched once per page load and shared
 * by every calendar on the page. The built page, and the page until the file arrives, keep today's
 * calendar. Ages are judged by the server's clock and keep running on an open page: when the file, or one
 * of its homes, turns two hours old, the calendars show it on request, even on a page left alone, and the
 * file is fetched again. Once the last fetch is ten minutes old, the file is also fetched again when the
 * page comes back into view, or when another page that shows free dates opens without a reload. A file
 * larger than the booking system ever writes is unreadable (readCapped, readAvailability): the page stops
 * downloading it and keeps today's request flow.
 */
export type AvailabilityView =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; file: AvailabilityFile; now(): number };

/** A file that hasn't arrived in this long has failed. */
const TIMEOUT_MS = 6000;
/** How old the last fetch must be before the page fetches the file again. */
const REFRESH_MS = 10 * 60 * 1000;

/** An instant on both of the device's clocks. */
type Moment = { wall: number; mono: number };

const loading: AvailabilityView = { status: 'loading' };
const failed: AvailabilityView = { status: 'failed' };
const listeners = new Set<() => void>();
let view: AvailabilityView = loading;
let fetching = false;
/** When the last fetch began; null before the first. */
let lastFetch: Moment | null = null;
/** The timer for the next moment the file, or one of its homes, turns two hours old. */
let expiry: number | undefined;

const moment = (): Moment => ({ wall: Date.now(), mono: performance.now() });
const notify = () => listeners.forEach((listener) => listener());

/**
 * The time passed on this device since then. The wall clock keeps counting while the device sleeps but
 * can be set back; the page's own clock can't be set back but may stop while the device sleeps. The
 * longer of the two never makes a file look younger than it is.
 */
const since = (then: Moment) => Math.max(Date.now() - then.wall, performance.now() - then.mono);

async function load() {
  if (fetching) return;
  fetching = true;
  lastFetch = moment();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  let next = failed;
  try {
    // The file is public, so no cookies go with it. Never a stored copy, from the browser or a cache on the
    // way (no-store also asks those to check with the feed): it keeps its old Date header, and an old file
    // would look fresh.
    const response = await fetch(site.availabilityUrl, { credentials: 'omit', cache: 'no-store', signal: controller.signal });
    const arrived = moment();
    // The server's time when it answered, plus the time since. Without a Date header the page can read,
    // NaN: the file's age can't be told, so every home is on request.
    const server = serverNowFrom(response.headers.get('date'), Number.NaN);
    // Read only up to MAX_FILE_BYTES: a longer body is cut off there, unread, and counts as unreadable.
    const file = response.ok ? readAvailability(await readCapped(response.body)) : null;
    if (file) next = { status: 'ready', file, now: () => server + since(arrived) };
  } catch {
    // Offline, too slow, refused, too large, or not JSON: today's request flow.
  } finally {
    window.clearTimeout(timer);
    fetching = false;
  }
  // A later fetch that fails keeps the file the page already has: its own two hours still run out.
  if (next.status === 'failed' && view.status === 'ready') return;
  view = next;
  scheduleExpiry();
  notify();
}

/**
 * Ages are judged whenever a calendar renders, so a page left alone would keep showing dates past their
 * two hours. This wakes the page at the next moment the file, or one of its homes, turns that old, by the
 * server's clock.
 */
function scheduleExpiry() {
  window.clearTimeout(expiry);
  if (view.status !== 'ready') return;
  // A second past the soonest limit, as exactly two hours old still counts; never more than two hours
  // ahead, whatever a stamp from the future says. None when nothing in the file is fresh any more, or the
  // server's time is unknown (NaN), when nothing was fresh to begin with.
  const delay = nextExpiryDelay(view.file, view.now());
  if (delay !== null) expiry = window.setTimeout(expire, delay);
}

function expire() {
  // A new snapshot of the same file, so that every calendar renders and judges its age again.
  if (view.status === 'ready') view = { ...view };
  notify();
  if (listeners.size && document.visibilityState === 'visible') void load();
  scheduleExpiry();
}

/** Fetches the file the first time, and again once the last fetch is REFRESH_MS old. */
function refresh() {
  if (!lastFetch || since(lastFetch) >= REFRESH_MS) void load();
}

function onVisibility() {
  if (document.visibilityState === 'visible') refresh();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) document.addEventListener('visibilitychange', onVisibility);
  refresh();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** The page's view of the free-dates file: loading in the built page, then ready or failed. */
export function useAvailability(): AvailabilityView {
  return useSyncExternalStore(subscribe, () => view, () => loading);
}

/**
 * A home's calendar for that view: null while the file loads (today's calendar), the request flow when it
 * couldn't be read, otherwise what the file says of the home at the server's time now.
 */
export function calendarFor(view: AvailabilityView, code: string): HomeCalendar | null {
  if (view.status === 'loading') return null;
  if (view.status === 'failed') return homeCalendar(null, code, Number.NaN);
  return homeCalendar(view.file, code, view.now());
}
