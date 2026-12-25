// The homes list's checks: reading homes.json and its limits, a home that can't be read, the copy a page falls back to,
// what a home's own page may say, prices in both currencies, the words search results get, photos' addresses, and the
// build's fetch against a feed that fails in each way. Every home here is made up.
// Run: npm run test:homes   (Node 22.18+ reads the TypeScript rules directly)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { destinationSlugs } from '../src/lib/destination-slugs.ts';
import {
  MAX_LIST_BYTES,
  MAX_LIST_HOMES,
  cutText,
  homeAt,
  homeNow,
  metaLines,
  moreStays,
  newerOf,
  nightPrice,
  pageTitles,
  parseHomes,
  photoFile,
  photoSrcSet,
  rateOf,
  readHomes,
  sharePicture,
  shortStay,
  slimCopy,
  stayAddress,
} from '../src/lib/homes-list.ts';
import { typesInOrder } from '../src/lib/unit-types.ts';
import { PIN_ROOM, fanOffsets, offsetPlace } from '../src/lib/map-fan.ts';

let passed = 0;
const problems = [];
const check = async (name, fn) => {
  try {
    await fn();
    passed += 1;
  } catch (err) {
    problems.push(`${name}: ${err.message}`);
  }
};

const both = (en) => ({ en, ar: `ع ${en}` });
const photo = (n, more = {}) => ({ name: `testphotoabcdefghijklmnop${'abcdefghijklmnopqrstuvwxyz'[n]}`, format: 'webp', widths: [480, 960, 1440], width: 1440, height: 960, alt: both(`Photo ${n}`), ...more });
const home = (n, more = {}) => ({
  code: `XX-TST-00${n}`, slug: `made-up-${n}`, name: both(`Made-up home ${n}`),
  description: both(`A made-up home, number ${n}, with a balcony over a made-up garden and a made-up street.`),
  type: 'apartment', area: 'cairo', compound: 'New Cairo', bedrooms: 2, bathrooms: 1.5, beds: 3, guests: 4, sizeM2: null, minNights: null,
  amenities: ['wifi'], collections: ['city'], price: { currency: 'USD', night: 100 }, point: { lat: 28.1, lng: 30.2 },
  photos: [photo(1), photo(2)], featured: n, changedAt: '2026-12-24T10:00:00Z', ...more,
});
const list = (homes = [home(1), home(2)], more = {}) => ({
  generatedAt: '2026-12-24T10:00:00Z', rate: { day: '2026-12-24', egpPerUsd: 54.19 },
  lists: {
    areas: [{ key: 'cairo', name: both('Cairo') }],
    types: [{ key: 'apartment', name: both('Apartment') }, { key: 'treehouse', name: both('Tree house') }],
    amenities: [{ key: 'wifi', name: both('Wi-Fi') }, { key: 'sauna', name: both('Sauna') }],
    collections: [], compounds: [{ key: 'New Cairo', area: 'cairo', name: both('New Cairo') }],
  },
  homes, ...more,
});
const parse = (raw) => parseHomes(raw, destinationSlugs);
const bytes = (v) => new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v));

await check('a good list', () => {
  const data = parse(list());
  assert.equal(data.units.length, 2);
  assert.deepEqual(data.unreadable, []);
  assert.equal(data.units[0].baths, 1.5);
  assert.equal(data.units[0].destination, 'cairo');
  assert.deepEqual(data.rate, { day: '2026-12-24', egpPerUsd: 54.19 });
  assert.equal(data.labels.compounds['New Cairo'].ar, 'ع New Cairo');
});

await check('a type and an amenity the site never heard of show by the list\'s own names', () => {
  const data = parse(list([home(1, { type: 'treehouse', amenities: ['wifi', 'sauna'] })]));
  assert.equal(data.labels.types[data.units[0].type].en, 'Tree house');
  assert.deepEqual(data.units[0].amenities, ['wifi', 'sauna']);
  // One without a name anywhere has nothing to show; the home stays.
  assert.deepEqual(parse(list([home(1, { amenities: ['wifi', 'ghost'] })])).units[0].amenities, ['wifi']);
});

await check('a home that can\'t be read is left out alone, and named', () => {
  const bad = [
    { slug: 'Bad Slug' }, { slug: null }, { name: { en: 'x' } }, { description: null }, { area: 'atlantis' }, { area: null }, { type: 'castle' }, { compound: 'Nowhere' },
    { bedrooms: -1 }, { bedrooms: '2' }, { beds: null }, { guests: 1.5 }, { bathrooms: null }, { price: null }, { price: { currency: 'EUR', night: 5 } },
    { price: { currency: 'USD', night: 0 } }, { photos: null }, { amenities: 'wifi' }, { collections: [1] },
  ];
  for (const more of bad) {
    const data = parse(list([home(1, more), home(2)]));
    assert.deepEqual(data.units.map((u) => u.code), ['XX-TST-002'], JSON.stringify(more));
    assert.deepEqual(data.unreadable, ['XX-TST-001'], JSON.stringify(more));
  }
  // Two homes at one address: the first keeps it.
  assert.deepEqual(parse(list([home(1), home(2, { slug: 'made-up-1' })])).unreadable, ['XX-TST-002']);
  assert.deepEqual(parse(list([home(1), null, 5, home(2)])).units.length, 2);
});

await check('smaller parts that can\'t be read go alone', () => {
  assert.equal(parse(list([home(1, { point: { lat: 31, lng: 200 } })])).units[0].point, null);
  assert.equal(parse(list([home(1, { point: null })])).units[0].point, null);
  assert.equal(parse(list([home(1, { photos: [photo(1), { name: '../x' }, photo(2, { format: 'gif' }), photo(3, { format: 'jpeg' })] })])).units[0].photos.length, 2);
  assert.equal(parse(list([home(1)], { rate: { day: '2026-12-24', egpPerUsd: 9000 } })).rate, null);
  assert.equal(parse(list([home(1)], { rate: null })).rate, null);
});

await check('no list at all', () => {
  for (const raw of [null, [], {}, 'x', list([]), list([home(1, { slug: '' })]), { ...list(), generatedAt: 'today' }, { ...list(), homes: {} }, { ...list(), lists: null }]) {
    assert.equal(parse(raw), null, JSON.stringify(raw)?.slice(0, 60));
  }
  assert.equal(parse(list(Array.from({ length: MAX_LIST_HOMES + 1 }, (_, i) => home(1, { slug: `h-${i}`, code: `XX-TST-${i}` })))), null);
  assert.equal(parse(list(Array.from({ length: MAX_LIST_HOMES }, (_, i) => home(1, { slug: `h-${i}`, code: `XX-TST-${i}` })))).units.length, MAX_LIST_HOMES);
  for (const body of [null, bytes('<!doctype html>'), bytes(JSON.stringify(list()).slice(0, -40)), new Uint8Array([0xff, 0xfe])]) assert.equal(readHomes(body, destinationSlugs), null);
  assert.equal(readHomes(bytes(list()), destinationSlugs).units.length, 2);
  assert.equal(MAX_LIST_BYTES, 1572864);
});

await check('the committed copy is today\'s 21 homes', () => {
  const data = readHomes(new Uint8Array(readFileSync(new URL('../data/homes.json', import.meta.url))), destinationSlugs);
  assert.ok(data.units.length >= 21);
  assert.deepEqual(data.unreadable, []);
  assert.ok(data.units.every((u) => u.photos.length >= 5 && u.point));
});

await check('the live list wins unless it is older than the page\'s copy', () => {
  const built = parse(list());
  const live = parse(list([home(3)], { generatedAt: '2026-12-24T10:00:01Z' }));
  assert.equal(newerOf(built, live), live);
  assert.equal(newerOf(built, null), built);
  assert.equal(newerOf(live, built), live);
  assert.equal(newerOf(built, parse(list([home(3)]))).units[0].code, 'XX-TST-003');
});

await check('a list\'s copy carries no home\'s story and one photo each', () => {
  const slim = slimCopy(parse(list()));
  assert.deepEqual(slim.units[0].description, { en: '', ar: '' });
  assert.equal(slim.units[0].photos.length, 1);
  assert.equal(slim.units.length, 2);
});

await check('a home\'s own page', () => {
  const built = parse(list()).units[0];
  const live = parse(list([home(1, { price: { currency: 'USD', night: 130 } })]));
  assert.equal(homeNow(built, live, built.code).price.night, 130);
  // The list couldn't be read: the page stays as built, and never says the home is gone.
  assert.equal(homeNow(built, null, built.code), built);
  // Published, but unreadable here: as built. Not in a readable list: gone.
  assert.equal(homeNow(built, parse(list([home(1, { type: 'castle' }), home(2)])), built.code), built);
  assert.equal(homeNow(built, parse(list([home(2)])), built.code), 'gone');
  assert.equal(homeAt(live, 'made-up-1').code, 'XX-TST-001');
  assert.equal(homeAt(live, 'made-up-9'), null);
});

await check('"More stays" carries only what it may show, and every party still finds the same three', () => {
  const areas = [{ key: 'cairo', name: both('Cairo') }, { key: 'el-gouna', name: both('El Gouna') }];
  const homes = Array.from({ length: 120 }, (_, i) => home(i, { code: `T-${i}`, slug: `t-${i}`, guests: 1 + ((i * 7) % 11), area: i % 3 ? 'cairo' : 'el-gouna' }));
  const { units } = parse(list(homes, { lists: { ...list().lists, areas } }));
  const own = units[4];
  const kept = moreStays(units, own);
  assert.ok(kept.length <= 33 && !kept.includes(own), `${kept.length} kept`);
  const all = units.filter((u) => u !== own).sort((a, b) => Number(b.destination === own.destination) - Number(a.destination === own.destination));
  const three = (from, party) => from.filter((u) => u.guests >= party).slice(0, 3).map((u) => u.code);
  for (let party = 0; party <= 13; party += 1) assert.deepEqual(three(kept, party), three(all, party), `a party of ${party}`);
  assert.deepEqual(moreStays([own], own), []);
});

await check('the kinds of home the filter offers: the known ones in their order, then what staff added', () => {
  assert.deepEqual(typesInOrder(['villa', 'treehouse', 'studio', 'cabin', 'villa']), ['studio', 'villa', 'cabin', 'treehouse']);
});

await check('which addresses may be a home\'s', () => {
  assert.deepEqual(stayAddress('/en/stays/made-up-1/'), { locale: 'en', slug: 'made-up-1' });
  assert.deepEqual(stayAddress('/ar/stays/made-up-1'), { locale: 'ar', slug: 'made-up-1' });
  for (const p of ['/', '/en/', '/en/stays/', '/stays/x/', '/fr/stays/x/', '/en/stays/x/y/', '/en/stays/X/', '/en/stays/%2e%2e/', '/en/destinations/cairo/', '/en/stays/a.html']) {
    assert.equal(stayAddress(p), null, p);
  }
});

await check('prices: dollars rounded down, pounds to the nearest 10', () => {
  assert.deepEqual(nightPrice({ currency: 'USD', night: 118 }, 54.19), { usd: 118, egp: 6390 });
  assert.deepEqual(nightPrice({ currency: 'EGP', night: 5000 }, 54.19), { usd: 92, egp: 5000 }); // 92.27
  assert.deepEqual(nightPrice({ currency: 'EGP', night: 4996 }, 54.19), { usd: 92, egp: 5000 });
  assert.deepEqual(nightPrice({ currency: 'EGP', night: 40 }, 54.19), { usd: null, egp: 40 });
  assert.deepEqual(rateOf({ day: '2026-12-24', egpPerUsd: 55 }, { day: '2026-12-24', egpPerUsd: 54 }).egpPerUsd, 55);
  assert.deepEqual(rateOf({ day: '2026-11-24', egpPerUsd: 55 }, { day: '2026-12-24', egpPerUsd: 54 }).egpPerUsd, 54);
  assert.deepEqual(rateOf(null, { day: '2026-12-24', egpPerUsd: 54 }).egpPerUsd, 54);
});

await check('words for search results fit, whatever staff wrote', () => {
  const units = parse(list([
    home(1, { description: both('Long words about a home. '.repeat(160)) }),
    home(2, { description: both('Short.') }),
    home(3, { description: both('Word'.repeat(300)) }),
    home(4), home(5, { description: home(4).description, name: home(4).name }), home(6, { description: home(4).description, name: home(4).name }),
    home(7, { name: both('A very long name for a home that goes on and on past what a search result shows') }),
    home(8, { description: both('Two\n\nparagraphs of a made-up description, with a break between them.') }),
  ])).units;
  for (const locale of ['en', 'ar']) {
    const lines = metaLines(units, locale, 'Book it directly with Escape Away, with support around the clock.');
    const titles = pageTitles(units, locale);
    for (const [code, line] of lines) assert.ok(line.length >= 50 && line.length <= 170 && !/\n/.test(line), `${code} ${locale}: ${line.length}`);
    for (const [code, title] of titles) assert.ok(title.length > 0 && title.length <= 56, `${code} ${locale}: ${title}`);
    assert.equal(new Set(lines.values()).size, units.length);
    assert.equal(new Set(titles.values()).size, units.length);
  }
  assert.equal(metaLines([units[3]], 'en', '').get('XX-TST-004'), home(4).description.en); // one that fits is left alone
  assert.equal(cutText('one two three four five', 15), 'one two three…');
});

await check('a cut never splits a character: an emoji, a flag, a family, a letter with its marks', () => {
  const lone = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
  const kinds = { emoji: '😀', flag: '🇪🇬', family: '👨‍👩‍👧', heart: '❤️', marked: 'بِّ' };
  for (const [what, one] of Object.entries(kinds)) for (let before = 0; before <= 60; before += 1) {
    const cut = cutText('x'.repeat(before) + one.repeat(60), 55);
    assert.ok(cut.length <= 55 && cut.endsWith('…'), `${what} after ${before}: ${cut.length}`);
    assert.ok(!lone.test(cut), `${what} after ${before}: half a character`);
    const kept = cut.slice(Math.min(before, 54), -1);
    assert.equal(kept, one.repeat(kept.length / one.length), `${what} after ${before}: "${kept}"`);
  }
  // Without the browser's own splitter (an older phone), at least no half of an emoji.
  const { Segmenter } = Intl;
  try {
    Intl.Segmenter = undefined;
    for (let before = 0; before <= 60; before += 1) assert.ok(!lone.test(cutText('x'.repeat(before) + '😀'.repeat(60), 55)));
  } finally {
    Intl.Segmenter = Segmenter;
  }
  const units = parse(list([home(1, { name: both('x'.repeat(52) + '😀😀😀'), description: both('😀'.repeat(200)) })])).units;
  for (const text of [pageTitles(units, 'en').get('XX-TST-001'), metaLines(units, 'en', '').get('XX-TST-001')]) assert.ok(!lone.test(text), text);
});

await check('fewer nights than the home takes', () => {
  assert.equal(shortStay(1, 3), true);
  assert.equal(shortStay(2, 3), true);
  assert.equal(shortStay(3, 3), false);
  assert.equal(shortStay(5, 3), false);
  assert.equal(shortStay(0, 3), false); // no dates yet
  assert.equal(shortStay(1, null), false);
  assert.equal(shortStay(1, 1), false);
});

await check('photos\' addresses', () => {
  const webp = parse(list()).units[0].photos[0];
  assert.equal(photoFile('https://f.test/photos', webp, 960), `https://f.test/photos/${webp.name}/960.webp`);
  assert.equal(photoSrcSet('/p', { ...webp, widths: [480, 960] }), `/p/${webp.name}/480.webp 480w, /p/${webp.name}/960.webp 960w`);
  assert.equal(photoFile('/p', { ...webp, format: 'jpeg' }, 480), `/p/${webp.name}/480.jpg`);
  assert.equal(sharePicture('/p', { ...webp, format: 'jpeg' }), `/p/${webp.name}/og.jpg`);
});

await check('a cluster no zoom can part opens out: every home its own place, none over another or the cluster', () => {
  // Measured in the browser: a pin of "$1,250" is 77 pixels wide in English and 109 in Arabic, and 34 high.
  for (const [locale, wide] of [['en', 77], ['ar', 109]]) for (const n of [2, 3, 5, 6, 14, 60, 200]) {
    const places = fanOffsets(n, PIN_ROOM[locale]);
    assert.equal(places.length, n);
    for (const [i, [x, y]] of places.entries()) {
      assert.ok(Math.abs(x) >= wide / 2 + 30 || Math.abs(y) >= 17 + 30, `${n}: home ${i} is on the cluster`);
      for (const [x2, y2] of places.slice(0, i)) assert.ok(Math.abs(x - x2) >= wide || Math.abs(y - y2) >= 34, `${n}: two homes overlap (${x},${y} ${x2},${y2})`);
    }
  }
});

await check('pixels become places at the map\'s zoom', () => {
  assert.deepEqual(offsetPlace([31, 30], [0, 0], 16).map((v) => Number(v.toFixed(9))), [31, 30]);
  const [lng, lat] = offsetPlace([31, 30], [512, -512], 10); // one tile east, one north
  assert.ok(Math.abs(lng - 31 - 360 / 1024) < 1e-9 && lat > 30.29 && lat < 30.31);
});

// The build's fetch, against a server on this computer.
const root = mkdtempSync(join(tmpdir(), 'homes-'));
let answer = () => {};
const server = createServer((req, res) => answer(req, res));
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/homes.json`;
const script = join(dirname(fileURLToPath(import.meta.url)), 'fetch-homes.mjs');
const FILE = join(root, 'data/homes.json');
const CACHE = join(root, '.cache/homes/homes.json');
const put = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value));
};
const run = (env = {}) =>
  new Promise((done) => {
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', script], {
      env: { ...process.env, GITHUB_ACTIONS: '1', HOMES_ROOT: root, HOMES_TIMEOUT_MS: '1500', NEXT_PUBLIC_HOMES_URL: url, NODE_USE_ENV_PROXY: '', ...env },
    });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => done({ code, out }));
  });
const fileHomes = () => JSON.parse(readFileSync(FILE, 'utf8')).homes.map((h) => h.code).join();
const committed = list([home(1)], { generatedAt: '2026-11-24T00:00:00Z' });

await check('the build takes the feed\'s list, and keeps it', async () => {
  put(FILE, committed);
  answer = (_, res) => res.end(JSON.stringify(list([home(2), home(3, { type: 'castle' })])));
  const { code, out } = await run();
  assert.equal(code, 0);
  assert.equal(fileHomes(), 'XX-TST-002,XX-TST-003');
  assert.match(out, /::warning.*XX-TST-003/);
  assert.equal(readFileSync(CACHE, 'utf8'), readFileSync(FILE, 'utf8'));
});

await check('a feed that fails in any way leaves the last good copy, with a warning, and never fails the build', async () => {
  const older = list([home(4)], { generatedAt: '2026-12-01T00:00:00Z' });
  const ways = {
    'a server error': (_, res) => { res.statusCode = 503; res.end('Temporarily unavailable'); },
    'not found': (_, res) => { res.statusCode = 404; res.end('Not found'); },
    'a page instead': (_, res) => res.end('<!doctype html><p>Hello'),
    'cut off': (_, res) => { res.setHeader('content-length', '99999'); res.write('{"generatedAt":'); setTimeout(() => res.destroy(), 20); },
    'no home': (_, res) => res.end(JSON.stringify(list([]))),
    'no readable home': (_, res) => res.end(JSON.stringify(list([home(5, { type: 'castle' })]))),
    'an old list': (_, res) => res.end(JSON.stringify(older)),
    'no answer': () => {},
  };
  for (const [what, way] of Object.entries(ways)) {
    put(FILE, committed); // as a fresh checkout has it
    put(CACHE, list([home(2)]));
    answer = way;
    const { code, out } = await run();
    assert.equal(code, 0, what);
    assert.equal(fileHomes(), 'XX-TST-002', what);
    assert.match(out, /::warning title=Homes list::/, what);
  }
  // Without a cache: the committed copy. With neither readable: nothing is written over.
  rmSync(CACHE);
  put(FILE, committed);
  answer = ways['a server error'];
  await run();
  assert.equal(fileHomes(), 'XX-TST-001');
  rmSync(CACHE);
  put(FILE, 'broken');
  assert.equal((await run()).code, 0);
  assert.equal(readFileSync(FILE, 'utf8'), 'broken');
});

await check('a preview\'s copy in public/', async () => {
  put(FILE, committed);
  put(join(root, 'public/homes.preview.json'), list([home(6)]));
  await run({ NEXT_PUBLIC_HOMES_URL: '/homes.preview.json' });
  assert.equal(fileHomes(), 'XX-TST-006');
});

server.closeAllConnections();
server.close();
rmSync(root, { recursive: true, force: true });

if (problems.length) {
  console.error(`test-homes: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`test-homes: ${passed} checks passed (reading the list, homes it can't read, the copy a page keeps, a home's own page, prices, words for search results, photos, the map's opened clusters, the build's fetch).`);
