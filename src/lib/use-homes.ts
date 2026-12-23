'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { readCapped } from './availability';
import { destinationSlugs } from './destination-slugs';
import { MAX_LIST_BYTES, newerOf, readHomes, type HomesData } from './homes-list';
import { site } from './site';

/**
 * The booking system's homes list in the browser: homes.json, fetched once per page load and shared by everything on the
 * page that shows homes. Until it arrives, or when it can't be read, the page draws the copy it was built with, so it is
 * never blank. A later fetch that fails keeps the list the page already has. Once the last fetch is ten minutes old, it
 * is fetched again when the page comes back into view or another page opens without a reload.
 */
export type HomesView = { status: 'loading' | 'failed'; data: null } | { status: 'ready'; data: HomesData };

/** A list that hasn't arrived in this long has failed. */
const TIMEOUT_MS = 6000;
const REFRESH_MS = 10 * 60 * 1000;

const loading: HomesView = { status: 'loading', data: null };
const failed: HomesView = { status: 'failed', data: null };
const listeners = new Set<() => void>();
let view: HomesView = loading;
let fetching = false;
let lastFetch: number | null = null;

async function load() {
  if (fetching) return;
  fetching = true;
  lastFetch = Date.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  let data: HomesData | null = null;
  try {
    // Public, so no cookies go with it. The browser keeps the file for the minute the feed allows.
    const response = await fetch(site.homesUrl, { credentials: 'omit', signal: controller.signal });
    if (response.ok) data = readHomes(await readCapped(response.body, MAX_LIST_BYTES), destinationSlugs);
  } catch {
    // Offline, too slow or refused: the copy the page has stays.
  } finally {
    window.clearTimeout(timer);
    fetching = false;
  }
  if (!data && view.status === 'ready') return;
  // The same list again changes nothing, so nothing is drawn again.
  if (data && view.status === 'ready' && sameHomes(data, view.data)) return;
  view = data ? { status: 'ready', data } : failed;
  listeners.forEach((listener) => listener());
}

/** Two lists that show the same, whenever each was written. */
const sameHomes = (a: HomesData, b: HomesData) => JSON.stringify({ ...a, generatedAt: '' }) === JSON.stringify({ ...b, generatedAt: '' });

function refresh() {
  if (lastFetch === null || Math.abs(Date.now() - lastFetch) >= REFRESH_MS) void load();
}

function onVisibility() {
  if (document.visibilityState === 'visible') refresh();
}

/** Listeners that read the list whenever someone else fetched it, without asking for it themselves (the footer). */
function follow(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let readers = 0;
function subscribe(listener: () => void) {
  const unfollow = follow(listener);
  readers += 1;
  if (readers === 1) document.addEventListener('visibilitychange', onVisibility);
  refresh();
  return () => {
    unfollow();
    readers -= 1;
    if (!readers) document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** The page's view of the live list: loading in the built page, then ready or failed. */
export function useHomesView(ask = true): HomesView {
  return useSyncExternalStore(ask ? subscribe : follow, () => view, () => loading);
}

/**
 * The homes a page shows: the live list once it is in, and until then (or if it can't be read, or is older) the copy the
 * page was built with. `ask: false` takes the live list only if something else on the page reads it.
 */
export function useHomes(built: HomesData, { ask = true }: { ask?: boolean } = {}): HomesData {
  const { data } = useHomesView(ask);
  return useMemo(() => newerOf(built, data), [built, data]);
}

/**
 * The live list for a part of a page that carries only a number or a name of what was built (`asOf`: when that was
 * written): null until it is in, when it can't be read, or when it is older.
 */
export function useLiveHomes(asOf: string, { ask = true }: { ask?: boolean } = {}): HomesData | null {
  const { data } = useHomesView(ask);
  return data && data.generatedAt >= asOf ? data : null;
}
