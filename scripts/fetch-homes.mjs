#!/usr/bin/env node
/**
 * Puts the booking system's homes list in data/homes.json before a build (`npm run homes`; the deploy runs it, the
 * nightly one included), so that each published home gets a full page, with its place in the sitemap and in what Google
 * reads. Homes are never edited here: staff publish them in the booking system.
 *
 * The newest copy that can be read wins: the feed's list, the last one a build read (.cache/homes, which the deploy
 * keeps between runs), or data/homes.json as committed. When the feed can't be read, or gives a list with no home, or one
 * older than the last, the last good copy stays and the run shows a warning. A home that can't be read is left out of
 * the build and named. It never fails the build.
 *
 * NEXT_PUBLIC_HOMES_URL names another list: a preview's address, or a path in public/ starting with "/".
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCapped } from '../src/lib/availability.ts';
import { destinationSlugs } from '../src/lib/destination-slugs.ts';
import { readHomes } from '../src/lib/homes-list.ts';

const root = process.env.HOMES_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(root, 'data/homes.json');
const CACHE = join(root, '.cache/homes/homes.json');
const from = process.env.NEXT_PUBLIC_HOMES_URL || 'https://feed.escape-away.com/homes.json';
/** A build reads more than a browser would: it runs once a day, and every home should get its page. */
const BUILD_MAX_BYTES = 16 * 1024 * 1024;
const BUILD_MAX_HOMES = 5000;

const say = (msg) => console.log(`fetch-homes: ${msg}`);
const warn = (msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning title=Homes list::${msg}` : `fetch-homes: ${msg}`);
const read = (bytes) => readHomes(bytes, destinationSlugs, BUILD_MAX_HOMES);
const fromFile = (path) => readFile(path).then((b) => ({ bytes: new Uint8Array(b), data: read(new Uint8Array(b)) }), () => null);

async function fromFeed() {
  if (from.startsWith('/')) return fromFile(join(root, 'public', from));
  try {
    const res = await fetch(from, { signal: AbortSignal.timeout(Number(process.env.HOMES_TIMEOUT_MS) || 20_000) });
    if (!res.ok) {
      warn(`the homes list answered HTTP ${res.status}`);
      return null;
    }
    const bytes = await readCapped(res.body, BUILD_MAX_BYTES);
    return bytes && { bytes, data: read(bytes) };
  } catch (error) {
    warn(`the homes list couldn't be fetched (${error.name})`);
    return null;
  }
}

try {
  const committed = await fromFile(FILE);
  const cached = await fromFile(CACHE);
  const last = [committed, cached].filter((c) => c?.data).sort((a, b) => (a.data.generatedAt < b.data.generatedAt ? 1 : -1))[0] ?? null;
  const live = await fromFeed();
  let use = last;
  if (!live?.data) warn(`no usable homes list from the feed: the build keeps the one of ${last?.data.generatedAt ?? 'never'}`);
  else if (last && live.data.generatedAt < last.data.generatedAt) warn(`the feed's homes list (${live.data.generatedAt}) is older than the last one: the build keeps that of ${last.data.generatedAt}`);
  else use = live;

  if (use) {
    if (use.data.unreadable.length) warn(`left out, as this site can't read them: ${use.data.unreadable.join(', ')}`);
    await writeFile(FILE, use.bytes);
    await mkdir(dirname(CACHE), { recursive: true });
    await writeFile(CACHE, use.bytes);
    say(`${use.data.units.length} homes, as of ${use.data.generatedAt}`);
  }
} catch (error) {
  warn(`the homes list was left as it is (${error.name})`);
}
