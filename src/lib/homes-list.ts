/**
 * The homes the site shows, from the booking system's homes list: homes.json on feed.escape-away.com, the published
 * homes' public details and nothing else. Pure rules with no imports, so `npm run test:homes` runs them in Node, and the
 * build (scripts/fetch-homes.mjs) and the browser (use-homes.ts) read the file the same way.
 *
 * The site never goes blank. A home this can't read is left out and named (unreadable), so that a page never takes it
 * for one that left; a file with no readable home, or too large, is no list at all, and the last good copy stays.
 */

/** What a browser reads at most. The booking system's own check warns the team at half of it. */
export const MAX_LIST_HOMES = 300;
export const MAX_LIST_BYTES = 1.5 * 1024 * 1024;

export type Words = { en: string; ar: string };
export type HomePhoto = {
  /** The photo's folder on the feed site. */
  name: string;
  format: 'webp' | 'jpeg';
  /** The widths there are files for, smallest first. */
  widths: number[];
  width: number;
  height: number;
  alt: Words;
};

/** One home, as every page draws it. */
export type Unit = {
  code: string;
  slug: string;
  name: Words;
  description: Words;
  /** A key of HomesData.labels.types; the names come with the list, so a new type needs no change here. */
  type: string;
  destination: string;
  compound: string;
  bedrooms: number;
  beds: number;
  baths: number;
  guests: number;
  sizeM2: number | null;
  minNights: number | null;
  amenities: string[];
  collections: string[];
  /** Our nightly price as staff set it, in whole dollars or pounds. */
  price: { currency: 'USD' | 'EGP'; night: number };
  /** The home's public point on the map: about where it is, never its address. Null: the home isn't on the map. */
  point: { lat: number; lng: number } | null;
  photos: HomePhoto[];
  changedAt: string;
};

export type Rate = { day: string; egpPerUsd: number };
export type Labels = Record<'areas' | 'types' | 'amenities' | 'compounds', Record<string, Words>>;
export type HomesData = {
  generatedAt: string;
  rate: Rate | null;
  labels: Labels;
  /** In the order the homepage shows them: the featured first. */
  units: Unit[];
  /** Codes of homes that are published but that this version of the site can't read. */
  unreadable: string[];
};

const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[A-Za-z0-9-]{1,40}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PHOTO = /^[a-z2-7]{26}$/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isWhole = (v: unknown, min: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min;

function words(v: unknown): Words | null {
  return isRecord(v) && isText(v.en) && isText(v.ar) ? { en: v.en, ar: v.ar } : null;
}

function texts(v: unknown): string[] | null {
  return Array.isArray(v) && v.every(isText) ? (v as string[]) : null;
}

function photo(v: unknown): HomePhoto | null {
  if (!isRecord(v) || typeof v.name !== 'string' || !PHOTO.test(v.name)) return null;
  if (v.format !== 'webp' && v.format !== 'jpeg') return null;
  const alt = words(v.alt);
  const widths = Array.isArray(v.widths) && v.widths.length > 0 && v.widths.every((w) => isWhole(w, 1)) ? (v.widths as number[]) : null;
  if (!alt || !widths || !isWhole(v.width, 1) || !isWhole(v.height, 1)) return null;
  return { name: v.name, format: v.format, widths, width: v.width, height: v.height, alt };
}

function point(v: unknown): Unit['point'] {
  if (!isRecord(v) || typeof v.lat !== 'number' || typeof v.lng !== 'number') return null;
  // Egypt, or the two halves were swapped somewhere.
  return v.lat >= 21 && v.lat <= 32 && v.lng >= 24 && v.lng <= 37 ? { lat: v.lat, lng: v.lng } : null;
}

/** One home, or null when a part every page needs can't be read. A photo that can't be read is left out alone. */
function unit(v: Record<string, unknown>, areas: readonly string[], labels: Labels): Unit | null {
  const name = words(v.name);
  const description = words(v.description);
  const amenities = texts(v.amenities);
  const collections = texts(v.collections);
  if (typeof v.code !== 'string' || !CODE.test(v.code) || typeof v.slug !== 'string' || !SLUG.test(v.slug)) return null;
  if (!name || !description || !amenities || !collections || !Array.isArray(v.photos)) return null;
  // An area without a page and a guide here has nowhere to go: the builder adds both sides together.
  if (typeof v.area !== 'string' || !areas.includes(v.area) || !Object.hasOwn(labels.areas, v.area)) return null;
  if (typeof v.type !== 'string' || !Object.hasOwn(labels.types, v.type)) return null;
  if (typeof v.compound !== 'string' || !Object.hasOwn(labels.compounds, v.compound)) return null;
  if (!isWhole(v.bedrooms, 0) || !isWhole(v.beds, 0) || !isWhole(v.guests, 0)) return null;
  if (typeof v.bathrooms !== 'number' || !(v.bathrooms >= 0)) return null;
  const { price } = v;
  if (!isRecord(price) || (price.currency !== 'USD' && price.currency !== 'EGP') || !isWhole(price.night, 1)) return null;
  return {
    code: v.code,
    slug: v.slug,
    name,
    description,
    type: v.type,
    destination: v.area,
    compound: v.compound,
    bedrooms: v.bedrooms,
    beds: v.beds,
    baths: v.bathrooms,
    guests: v.guests,
    sizeM2: isWhole(v.sizeM2, 1) ? v.sizeM2 : null,
    minNights: isWhole(v.minNights, 1) ? v.minNights : null,
    // An amenity without a name in the list has nothing to show.
    amenities: amenities.filter((a) => Object.hasOwn(labels.amenities, a)),
    collections,
    price: { currency: price.currency, night: price.night },
    point: point(v.point),
    photos: v.photos.flatMap((p) => photo(p) ?? []),
    changedAt: typeof v.changedAt === 'string' ? v.changedAt : '',
  };
}

function names(v: unknown): Record<string, Words> {
  const out: [string, Words][] = [];
  for (const entry of Array.isArray(v) ? v : []) {
    const name = isRecord(entry) ? words(entry.name) : null;
    if (name && isRecord(entry) && isText(entry.key)) out.push([entry.key, name]);
  }
  return Object.fromEntries(out);
}

/** The homes list from its parsed JSON, or null when it isn't one or has no home that can be read. */
export function parseHomes(raw: unknown, areas: readonly string[], maxHomes: number = MAX_LIST_HOMES): HomesData | null {
  if (!isRecord(raw) || typeof raw.generatedAt !== 'string' || !STAMP.test(raw.generatedAt)) return null;
  if (!Number.isFinite(Date.parse(raw.generatedAt))) return null;
  if (!isRecord(raw.lists) || !Array.isArray(raw.homes) || raw.homes.length > maxHomes) return null;
  const labels: Labels = {
    areas: names(raw.lists.areas),
    types: names(raw.lists.types),
    amenities: names(raw.lists.amenities),
    compounds: names(raw.lists.compounds),
  };
  const units: Unit[] = [];
  const unreadable: string[] = [];
  const slugs = new Set<string>();
  const codes = new Set<string>();
  for (const entry of raw.homes) {
    const home = isRecord(entry) ? unit(entry, areas, labels) : null;
    if (home && !slugs.has(home.slug) && !codes.has(home.code)) {
      slugs.add(home.slug);
      codes.add(home.code);
      units.push(home);
    } else if (isRecord(entry) && typeof entry.code === 'string') unreadable.push(entry.code);
  }
  if (!units.length) return null;
  const { rate } = raw;
  const goodRate =
    isRecord(rate) && typeof rate.day === 'string' && DAY.test(rate.day) && typeof rate.egpPerUsd === 'number' && rate.egpPerUsd > 10 && rate.egpPerUsd < 500;
  return {
    generatedAt: raw.generatedAt,
    rate: goodRate ? { day: rate.day as string, egpPerUsd: rate.egpPerUsd as number } : null,
    labels,
    units,
    unreadable,
  };
}

/** The list from a body's bytes, or null: none (too large, cut off), not UTF-8, not JSON, or not a list. */
export function readHomes(bytes: Uint8Array | null, areas: readonly string[], maxHomes?: number): HomesData | null {
  if (!bytes) return null;
  try {
    return parseHomes(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), areas, maxHomes);
  } catch {
    return null;
  }
}

/**
 * The list a page draws: the live one unless it is older than the copy the page was built with (a feed that stopped). Its
 * dollar rate is the newer of the two, so that prices are never without one.
 */
export function newerOf(built: HomesData, live: HomesData | null): HomesData {
  if (!live || live.generatedAt < built.generatedAt) return built;
  const rate = built.rate ? rateOf(live.rate, built.rate) : live.rate;
  return rate === live.rate ? live : { ...live, rate };
}

/** How many homes each area and each collection has. */
export function countHomes(units: Unit[]): { areas: Record<string, number>; collections: Record<string, number> } {
  const counts = { areas: {} as Record<string, number>, collections: {} as Record<string, number> };
  for (const u of units) {
    counts.areas[u.destination] = (counts.areas[u.destination] ?? 0) + 1;
    for (const c of u.collections) counts.collections[c] = (counts.collections[c] ?? 0) + 1;
  }
  return counts;
}

/**
 * A copy with what lists of homes need: no descriptions, and each home's first photo. A page's own data travels with it
 * (twice, once drawn), so a page that draws cards doesn't carry every home's story.
 */
export function slimCopy(data: HomesData): HomesData {
  return { ...data, units: data.units.map((u) => ({ ...u, description: { en: '', ar: '' }, photos: u.photos.slice(0, 1) })) };
}

/** How many homes "More stays" shows. */
export const MORE_STAYS = 3;

/**
 * The homes "More stays" may show on a home's page: its own area's first, then the rest, and of those the first three that
 * sleep a party, for a party of any size. The other homes can never be shown there, so its page doesn't carry them: with
 * every home on every home's page, the site would grow with the square of their number.
 */
export function moreStays(units: Unit[], home: Pick<Unit, 'code' | 'destination'>): Unit[] {
  const others = units.filter((u) => u.code !== home.code);
  const inOrder = [...others.filter((u) => u.destination === home.destination), ...others.filter((u) => u.destination !== home.destination)];
  const keep = new Set<Unit>();
  for (const party of new Set(inOrder.map((u) => u.guests))) {
    for (const u of inOrder.filter((x) => x.guests >= party).slice(0, MORE_STAYS)) keep.add(u);
  }
  return inOrder.filter((u) => keep.has(u));
}

/** What a home's own page can say of it: the home, "gone" when a readable list doesn't have it, or what was built. */
export function homeNow(built: Unit | null, live: HomesData | null, code: string): Unit | 'gone' | null {
  if (!live) return built;
  const home = live.units.find((u) => u.code === code);
  if (home) return home;
  // Published, but this version of the site can't read it: the built page is the best there is.
  if (live.unreadable.includes(code)) return built;
  return 'gone';
}

/** The home an address names, on the page for homes published since the last build. */
export function homeAt(data: HomesData, slug: string): Unit | null {
  return data.units.find((u) => u.slug === slug) ?? null;
}

/** "/en/stays/some-home" or "/ar/stays/some-home/": its language and the home's address; null for any other page. */
export function stayAddress(pathname: string): { locale: 'en' | 'ar'; slug: string } | null {
  const m = /^\/(en|ar)\/stays\/([a-z0-9-]{1,100})\/?$/.exec(pathname);
  return m ? { locale: m[1] as 'en' | 'ar', slug: m[2] } : null;
}

/** The newer of the list's rate and the build's; the list's when they are of one day. */
export function rateOf(list: Rate | null, build: Rate): Rate {
  return list && list.day >= build.day ? list : build;
}

/**
 * A night's price in both currencies: dollars first, whole and rounded down, and pounds to the nearest 10. A price set
 * in dollars is that many dollars; one set in pounds is turned into dollars at the day's rate.
 */
export function nightPrice(price: Unit['price'], egpPerUsd: number): { usd: number | null; egp: number } {
  if (price.currency === 'USD') return { usd: price.night, egp: Math.round((price.night * egpPerUsd) / 10) * 10 };
  const usd = Math.floor(price.night / egpPerUsd);
  return { usd: usd > 0 ? usd : null, egp: Math.max(10, Math.round(price.night / 10) * 10) };
}

/**
 * Where to cut `text` so that at most `max` of its characters stay and none is halved: an emoji, a flag or a letter with
 * its marks is several of JavaScript's characters. A browser without Intl.Segmenter still never halves an emoji's pair.
 */
function cutAt(text: string, max: number): number {
  if (text.length <= max) return text.length;
  if (typeof Intl.Segmenter === 'function') {
    const at = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text.slice(0, max + 64)).containing(max)?.index;
    if (at) return at;
  }
  return /[\ud800-\udbff]/.test(text[max - 1]) ? max - 1 : max;
}

/** Text cut at a word to at most `max` characters, with an ellipsis; never through the middle of a character. */
export function cutText(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, cutAt(flat, max - 1));
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,،:;·.-]+$/u, '')}…`;
}

/**
 * Each home's line for search results and shared links: its description, 50 to 170 characters, and like no other's.
 * Staff write as much or as little as they like, and copy homes: a long text is cut at a word, a short one is filled out
 * with the home's name and `tail`, and one that another home has too says the home's code.
 */
export function metaLines(units: Unit[], locale: 'en' | 'ar', tail: string): Map<string, string> {
  const lines = units.map((u) => {
    const own = cutText(u.description[locale], 166);
    return own.length >= 50 ? own : cutText(`${own} ${u.name[locale]}. ${tail}`, 166);
  });
  const seen = new Map<string, number>();
  for (const line of lines) seen.set(line, (seen.get(line) ?? 0) + 1);
  return new Map(units.map((u, i) => [u.code, seen.get(lines[i])! > 1 ? `${cutText(lines[i], 140)} (${u.code})` : lines[i]]));
}

/** Each home's page title, at most 55 characters and like no other's: the code tells homes of one name apart. */
export function pageTitles(units: Unit[], locale: 'en' | 'ar'): Map<string, string> {
  const titles = units.map((u) => cutText(u.name[locale], 55));
  const seen = new Map<string, number>();
  for (const title of titles) seen.set(title, (seen.get(title) ?? 0) + 1);
  return new Map(units.map((u, i) => [u.code, seen.get(titles[i])! > 1 ? `${cutText(u.name[locale], 40)} (${u.code})` : titles[i]]));
}

/** Whether a stay has fewer nights than its home usually takes. The guest may still ask: staff can agree to it. */
export const shortStay = (nights: number, minNights: number | null): boolean => nights > 0 && minNights !== null && nights < minNights;

/** A photo's file at one of its widths, and its picture for shared links. */
export const photoFile = (origin: string, photo: HomePhoto, width: number) =>
  `${origin}/${photo.name}/${width}.${photo.format === 'jpeg' ? 'jpg' : 'webp'}`;
export const photoSrcSet = (origin: string, photo: HomePhoto) =>
  photo.widths.map((w) => `${photoFile(origin, photo, w)} ${w}w`).join(', ');
export const sharePicture = (origin: string, photo: HomePhoto) => `${origin}/${photo.name}/og.jpg`;
