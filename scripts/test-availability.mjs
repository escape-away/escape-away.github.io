// Free-dates checks: reading availability.json and its limits, when a home falls back to today's request
// flow, how a home's calendar treats taken nights, what the listing's request panel says and offers, and
// which homes the search's dates hide. Nights are half-open, so a guest may check out on the morning the
// next stay checks in, and days follow Cairo, as the booking system's do.
// Run: npm run test:availability   (Node 22.18+ reads the TypeScript rules directly)
import assert from 'node:assert/strict';
import {
  MAX_AGE_MS,
  MAX_FILE_BYTES,
  MAX_HOMES,
  MAX_TAKEN,
  allShownFree,
  cairoDay,
  dayView,
  fileIsFresh,
  homeCalendar,
  nextExpiryDelay,
  nightTaken,
  panelNote,
  parseAvailability,
  pickDay,
  primaryAction,
  readAvailability,
  readCapped,
  serverNowFrom,
  showOnDates,
  stayState,
} from '../src/lib/availability.ts';

let passed = 0;
const problems = [];
const check = (name, fn) => {
  try {
    fn();
    passed += 1;
  } catch (err) {
    problems.push(`${name}: ${err.message}`);
  }
};
/** The same for a check that reads a body: awaited, so the count below includes it. */
const checkAsync = async (name, fn) => {
  try {
    await fn();
    passed += 1;
  } catch (err) {
    problems.push(`${name}: ${err.message}`);
  }
};

const MINUTE = 60 * 1000;
/** A time as the booking system stamps it: UTC, to the second ("2026-11-20T09:58:00Z"). */
const stamp = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const addDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
const daysFrom = (iso, count) => Array.from({ length: count }, (_, i) => addDays(iso, i));
const request = (reason) => ({ mode: 'request', reason });
const range = (checkin, checkout) => `${checkin || '-'} to ${checkout || '-'}`;

/** Every day the calendar offers can be picked, every day it greys out can't, and no pick makes a stay it can't offer. */
const pickerAgrees = (shown, today, picks) => {
  for (const [checkin, checkout] of picks) {
    for (const iso of daysFrom(today, 30)) {
      const next = pickDay(shown, iso, checkin, checkout);
      const where = `${iso}, picked ${range(checkin, checkout)}: got ${JSON.stringify(next)}`;
      assert.equal(dayView(shown, iso, today, checkin, checkout).disabled, next === null, where);
      if (next?.checkout) assert.notEqual(stayState(shown, next.checkin, next.checkout), 'taken', where);
    }
  }
};

// The visitor's day, the server's time (noon in Cairo), and a fresh file: one home with a stay from 1 to 4
// December, checked five minutes ago and written two minutes ago. Home codes are the site's own (data/units.json).
const today = '2026-11-20';
const now = Date.parse('2026-11-20T10:00:00Z');
const home = (checkedMs, more = {}) => ({
  taken: [['2026-12-01', '2026-12-04']],
  until: '2027-11-20',
  checkedAt: stamp(checkedMs),
  ...more,
});
const file = (generatedMs, homes) => ({ generatedAt: stamp(generatedMs), homes });
const fresh = parseAvailability(file(now - 2 * MINUTE, { 'CA-LVR-001': home(now - 5 * MINUTE) }));
const cal = homeCalendar(fresh, 'CA-LVR-001', now);

// ---------- Reading the file ----------
check('parse_rejects_bad_top_level', () => {
  const bad = [
    null,
    {},
    { generatedAt: 'x', homes: {} },
    [],
    'not yet parsed',
    { generatedAt: stamp(now) },
    { generatedAt: stamp(now), homes: [] },
    // A time without its zone would be read in the visitor's own time zone.
    { generatedAt: '2026-11-20T09:58:00', homes: {} },
  ];
  for (const raw of bad) assert.equal(parseAvailability(raw), null, JSON.stringify(raw));
});

check('parse_drops_bad_home', () => {
  const parsed = parseAvailability(
    file(now - 2 * MINUTE, {
      'CA-LVR-001': home(now - 5 * MINUTE),
      'CA-MDN-001': home(now - 5 * MINUTE, { taken: [['2026-12-04', '2026-12-01']] }),
      'CA-RHB-001': home(now - 5 * MINUTE, { taken: [['2026-12-01', '2026-12-01']] }),
      'CA-NC1-001': home(now - 5 * MINUTE, { taken: [['2027-02-27', '2027-02-30']] }),
      'CA-NC1-002': home(now - 5 * MINUTE, { taken: [['2026-12-1', '2026-12-04']] }),
      'CA-NC1-003': home(now - 5 * MINUTE, { checkedAt: '2026-11-20T09:55:00' }),
      'CA-AND-R01': home(now - 5 * MINUTE, { until: '2027-11-20T00:00:00Z' }),
      'GN-GCR-001': { taken: [['2026-12-01', '2026-12-04']], checkedAt: stamp(now - 5 * MINUTE) },
      // How the booking system writes a home it can't vouch for: kept, and shown on request.
      'TB-LAI-001': { taken: [], until: null, checkedAt: null },
    }),
  );
  assert.deepEqual(Object.keys(parsed.homes), ['CA-LVR-001', 'TB-LAI-001']);
  assert.deepEqual(parsed.homes['CA-LVR-001'], home(now - 5 * MINUTE));
  assert.deepEqual(homeCalendar(parsed, 'CA-MDN-001', now), request('missing-home'));
});

// ---------- The file's limits: far above what the booking system writes ----------
const bytesOf = (text) => new TextEncoder().encode(text);
/** A file's JSON, padded with spaces (which JSON allows) to exactly `size` bytes. */
const padded = (raw, size) => {
  const text = JSON.stringify(raw);
  assert.ok(size >= text.length, `the file is already ${text.length} bytes`);
  return bytesOf(text + ' '.repeat(size - text.length));
};
/** A home as the booking system writes one it can't vouch for: the smallest a home can be. */
const unknownHome = { taken: [], until: null, checkedAt: null };

check('homes_over_the_cap_unreadable', () => {
  const homes = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`T-CAP-${String(i).padStart(3, '0')}`, unknownHome]));
  const atCap = parseAvailability(file(now - 2 * MINUTE, homes(MAX_HOMES)));
  assert.equal(Object.keys(atCap.homes).length, MAX_HOMES);
  // One home more, and the whole file can't be read: today's request flow everywhere.
  assert.equal(parseAvailability(file(now - 2 * MINUTE, homes(MAX_HOMES + 1))), null);
});

check('taken_over_the_cap_drops_the_home', () => {
  // One-night stays, each with a free night after it, from 1 December: as many as a home may have, and one more.
  const stays = (n) => Array.from({ length: n }, (_, i) => [addDays('2026-12-01', 2 * i), addDays('2026-12-01', 2 * i + 1)]);
  const parsed = parseAvailability(
    file(now - 2 * MINUTE, {
      'CA-LVR-001': home(now - 5 * MINUTE, { taken: stays(MAX_TAKEN) }),
      'CA-MDN-001': home(now - 5 * MINUTE, { taken: stays(MAX_TAKEN + 1) }),
      'GN-GCR-001': home(now - 5 * MINUTE),
    }),
  );
  assert.deepEqual(Object.keys(parsed.homes), ['CA-LVR-001', 'GN-GCR-001']);
  assert.equal(parsed.homes['CA-LVR-001'].taken.length, MAX_TAKEN);
  // The home over the cap can't be read, so it shows on request, like a home missing from the file.
  assert.deepEqual(homeCalendar(parsed, 'CA-MDN-001', now), request('missing-home'));
  assert.equal(homeCalendar(parsed, 'GN-GCR-001', now).mode, 'dates');
});

check('body_over_the_cap_unreadable', () => {
  const raw = file(now - 2 * MINUTE, { 'CA-LVR-001': home(now - 5 * MINUTE) });
  // A body of exactly MAX_FILE_BYTES bytes is read; a byte more, and the file can't be read.
  assert.deepEqual(readAvailability(padded(raw, MAX_FILE_BYTES)), parseAvailability(raw));
  assert.equal(readAvailability(padded(raw, MAX_FILE_BYTES + 1)), null);
  // No body, bytes that aren't UTF-8, text that isn't JSON, or JSON that isn't the file: unreadable too.
  assert.equal(readAvailability(null), null);
  assert.equal(readAvailability(Uint8Array.of(0x7b, 0xff, 0x7d)), null);
  assert.equal(readAvailability(bytesOf('not json')), null);
  assert.equal(readAvailability(bytesOf('{"generatedAt": "x", "homes": {}}')), null);
});

await checkAsync('body_read_stops_past_the_cap', async () => {
  // As a response's body arrives: whole, up to the cap, whether in one piece or several.
  const text = 'x'.repeat(MAX_FILE_BYTES);
  const read = await readCapped(new Response(text).body);
  assert.equal(read?.byteLength, MAX_FILE_BYTES);
  assert.equal(new TextDecoder().decode(read), text);
  const pieces = new ReadableStream({
    start(controller) {
      for (const piece of ['{"generatedAt":', ' "x", ', '"homes": {}}']) controller.enqueue(bytesOf(piece));
      controller.close();
    },
  });
  assert.equal(new TextDecoder().decode(await readCapped(pieces)), '{"generatedAt": "x", "homes": {}}');
  // Not a byte more.
  assert.equal(await readCapped(new Response(`${text}x`).body), null);
  // A body that never ends stops being downloaded once it passes the cap.
  let pulls = 0;
  let cancelled = false;
  const endless = new ReadableStream({
    pull(controller) {
      pulls += 1;
      controller.enqueue(new Uint8Array(64 * 1024));
    },
    cancel() {
      cancelled = true;
    },
  });
  assert.equal(await readCapped(endless), null);
  assert.equal(cancelled, true);
  assert.ok(pulls < MAX_FILE_BYTES / (64 * 1024) + 4, `${pulls} pieces pulled`);
  // No body, or one cut off half way (offline, or the page's own timeout).
  assert.equal(await readCapped(null), null);
  const cut = new ReadableStream({
    start(controller) {
      controller.enqueue(bytesOf('{"generatedAt"'));
      controller.error(new Error('connection reset'));
    },
  });
  assert.equal(await readCapped(cut), null);
});

// ---------- When a home falls back to the request flow ----------
check('missing_file_is_request', () => {
  assert.deepEqual(homeCalendar(null, 'CA-LVR-001', now), request('no-file'));
  assert.equal(fileIsFresh(null, now), false);
});

check('stale_file_is_request', () => {
  const old = parseAvailability(file(now - MAX_AGE_MS - MINUTE, { 'CA-LVR-001': home(now - MAX_AGE_MS - 4 * MINUTE) }));
  assert.deepEqual(homeCalendar(old, 'CA-LVR-001', now), request('stale-file'));
  assert.equal(fileIsFresh(old, now), false);
  // A stale file is the reason even for a home it doesn't have.
  assert.deepEqual(homeCalendar(old, 'CA-MDN-001', now), request('stale-file'));
  // Exactly two hours old still counts.
  const edge = parseAvailability(file(now - MAX_AGE_MS, { 'CA-LVR-001': home(now - MAX_AGE_MS) }));
  assert.equal(fileIsFresh(edge, now), true);
  assert.equal(homeCalendar(edge, 'CA-LVR-001', now).mode, 'dates');
  // A file stamped well after "now" means the clock judging it is wrong, so its age can't be told.
  // A few seconds ahead is only two clocks differing.
  const ahead = parseAvailability(file(now + 10 * MINUTE, { 'CA-LVR-001': home(now + 10 * MINUTE) }));
  assert.deepEqual(homeCalendar(ahead, 'CA-LVR-001', now), request('stale-file'));
  assert.equal(fileIsFresh(parseAvailability(file(now + 30_000, {})), now), true);
  // A clock that can't be read leaves nothing fresh.
  assert.equal(fileIsFresh(fresh, Number.NaN), false);
});

check('missing_home_is_request', () => {
  assert.deepEqual(homeCalendar(fresh, 'CA-MDN-001', now), request('missing-home'));
  // Only the file's own homes count, never a name every object answers to.
  assert.deepEqual(homeCalendar(fresh, 'toString', now), request('missing-home'));
});

check('stale_home_is_request', () => {
  const late = parseAvailability(
    file(now - 2 * MINUTE, {
      'CA-LVR-001': home(now - MAX_AGE_MS - MINUTE),
      'TB-LAI-001': { taken: [], until: null, checkedAt: null },
      'CA-MDN-001': home(now + 10 * MINUTE),
    }),
  );
  for (const code of ['CA-LVR-001', 'TB-LAI-001', 'CA-MDN-001']) {
    assert.deepEqual(homeCalendar(late, code, now), request('stale-home'), code);
  }
});

check('null_until_is_request', () => {
  const open = parseAvailability(file(now - 2 * MINUTE, { 'CA-LVR-001': home(now - 5 * MINUTE, { until: null }) }));
  assert.deepEqual(homeCalendar(open, 'CA-LVR-001', now), request('no-horizon'));
});

check('fresh_home_has_dates', () => {
  assert.equal(fileIsFresh(fresh, now), true);
  assert.deepEqual(cal, { mode: 'dates', from: '2026-11-20', taken: [['2026-12-01', '2026-12-04']], until: '2027-11-20' });
});

// ---------- Taken nights on the calendar ----------
check('night_taken_half_open', () => {
  assert.equal(nightTaken(cal, '2026-12-01'), true);
  assert.equal(nightTaken(cal, '2026-12-03'), true);
  assert.equal(nightTaken(cal, '2026-12-04'), false);
  assert.equal(nightTaken(cal, '2026-11-30'), false);
  assert.equal(nightTaken(request('no-file'), '2026-12-01'), false);
});

check('checkout_allowed_on_first_taken_night', () => {
  assert.deepEqual(dayView(cal, '2026-12-01', today, '2026-11-28', ''), { disabled: false, taken: true, request: false });
  assert.deepEqual(pickDay(cal, '2026-12-01', '2026-11-28', ''), { checkin: '2026-11-28', checkout: '2026-12-01' });
  assert.equal(stayState(cal, '2026-11-28', '2026-12-01'), 'free');
});

check('checkin_on_checkout_day', () => {
  // A guest who arrives the morning the stay leaves (4 December) can stay on from there.
  assert.equal(dayView(cal, '2026-12-05', today, '2026-12-04', '').disabled, false);
  assert.deepEqual(pickDay(cal, '2026-12-05', '2026-12-04', ''), { checkin: '2026-12-04', checkout: '2026-12-05' });
  assert.equal(stayState(cal, '2026-12-04', '2026-12-05'), 'free');
});

check('cannot_select_across_taken', () => {
  assert.deepEqual(pickDay(cal, '2026-12-05', '2026-11-28', ''), { checkin: '2026-12-05', checkout: '' });
  assert.equal(pickDay(cal, '2026-12-02', '2026-11-28', ''), null);
  pickerAgrees(cal, today, [['', ''], ['2026-11-28', ''], ['2026-11-28', '2026-12-01'], ['2026-12-02', ''], ['2026-12-04', '']]);
});

check('taken_night_not_a_checkin', () => {
  assert.equal(dayView(cal, '2026-12-02', today, '', '').disabled, true);
  assert.equal(dayView(cal, '2026-12-01', today, '', '').disabled, true);
  assert.equal(pickDay(cal, '2026-12-02', '', ''), null);
  // The morning the stay leaves, the next guest can arrive.
  assert.deepEqual(dayView(cal, '2026-12-04', today, '', ''), { disabled: false, taken: false, request: false });
  assert.deepEqual(pickDay(cal, '2026-12-04', '', ''), { checkin: '2026-12-04', checkout: '' });
});

check('beyond_until_on_request', () => {
  assert.deepEqual(dayView(cal, '2027-11-20', today, '', ''), { disabled: false, taken: false, request: true });
  assert.equal(dayView(cal, '2027-11-19', today, '', '').request, false);
  assert.equal(stayState(cal, '2027-11-18', '2027-11-22'), 'request');
  assert.equal(stayState(cal, '2027-11-18', '2027-11-20'), 'free');
});

check('stay_state_taken_for_crossing_range', () => {
  assert.equal(stayState(cal, '2026-11-28', '2026-12-02'), 'taken');
  assert.equal(stayState(cal, '2026-12-02', '2026-12-03'), 'taken');
  assert.equal(stayState(cal, '2026-11-28', '2026-12-10'), 'taken');
  assert.equal(stayState(cal, '2026-12-04', '2026-12-06'), 'free');
  // A stay over a taken night is taken even when it also runs past `until`.
  const late = { mode: 'dates', from: today, taken: [['2027-11-15', '2027-11-17']], until: '2027-11-20' };
  assert.equal(stayState(late, '2027-11-14', '2027-11-22'), 'taken');
  assert.equal(stayState(request('stale-home'), '2026-11-28', '2026-12-02'), 'request');
});

check('impossible_date_is_taken', () => {
  // The site's links take any NNNN-NN-NN, and the rest of the site reads 31 November as 1 December. With
  // free dates, dates that make no real stay are never offered; without them they stay on request.
  const odd = [
    ['2026-11-31', '2026-12-03'], // ?in=2026-11-31&out=2026-12-03, over the taken nights
    ['2026-12-06', '2026-12-05'], // reversed
    ['2026-12-06', '2026-12-06'], // no nights
    ['2026-12-6', '2026-12-08'],
    ['', '2026-12-08'],
  ];
  for (const [checkin, checkout] of odd) {
    assert.equal(stayState(cal, checkin, checkout), 'taken', range(checkin, checkout));
    assert.equal(stayState(request('stale-file'), checkin, checkout), 'request', range(checkin, checkout));
  }
  // Such a check-in never starts a stay the picker makes: the first taken night can't end it.
  assert.equal(pickDay(cal, '2026-12-01', '2026-11-31', ''), null);
  pickerAgrees(cal, today, [['2026-11-31', '']]);
});

// ---------- Whose clock ----------
check('staleness_uses_server_date', () => {
  const header = 'Wed, 25 Nov 2026 17:00:00 GMT';
  const server = Date.parse('2026-11-25T17:00:00Z');
  assert.equal(serverNowFrom(header, 0), server);
  for (const missingOrBad of [null, '', 'soon', '2026-11-25T17:00:00', 'Wed Nov 25 17:00:00 2026']) {
    assert.equal(serverNowFrom(missingOrBad, 0), 0, JSON.stringify(missingOrBad));
  }
  const written = parseAvailability({
    generatedAt: '2026-11-25T14:03:00Z',
    homes: { 'CA-LVR-001': home(Date.parse('2026-11-25T14:00:00Z')) },
  });
  // The device clock is only the fallback: right, three hours slow, a day slow, or stopped at 1970.
  for (const device of [server, Date.parse('2026-11-25T14:30:00Z'), Date.parse('2026-11-24T17:00:00Z'), 0]) {
    const at = serverNowFrom(header, device);
    assert.deepEqual(homeCalendar(written, 'CA-LVR-001', at), request('stale-file'), `device at ${stamp(device)}`);
    assert.equal(fileIsFresh(written, at), false, `device at ${stamp(device)}`);
  }
  // Without the header, a clock far behind the file still can't make it fresh.
  assert.equal(fileIsFresh(written, serverNowFrom(null, 0)), false);
});

check('no_server_date_is_request', () => {
  // The browser's clock (src/lib/use-availability.ts) is the response's Date header plus the time since it
  // arrived. Without a header it can read, the file's age can't be told: every home is on request.
  const unknown = serverNowFrom(null, Number.NaN) + 5 * MINUTE;
  assert.ok(Number.isNaN(unknown));
  for (const at of [unknown, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(fileIsFresh(fresh, at), false, String(at));
    assert.deepEqual(homeCalendar(fresh, 'CA-LVR-001', at), request('stale-file'), String(at));
    assert.deepEqual(homeCalendar(fresh, 'CA-MDN-001', at), request('stale-file'), String(at));
  }
});

check('next_expiry_takes_the_soonest', () => {
  // The fresh file: written 2 minutes ago, its home checked 5 minutes ago, so the home turns two hours old
  // first, in 1 h 55 min, and the page wakes a second after.
  assert.equal(nextExpiryDelay(fresh, now), MAX_AGE_MS - 5 * MINUTE + 1000);
  // Among as many homes as a file may have, the soonest wins, wherever it is; a home never checked, and one
  // two hours old already, don't count.
  const many = Object.fromEntries(
    Array.from({ length: MAX_HOMES }, (_, i) => [`T-EXP-${String(i).padStart(3, '0')}`, home(now - ((i * 7) % 60) * MINUTE)]),
  );
  many['T-EXP-150'] = home(now - 61 * MINUTE);
  many['T-EXP-151'] = { taken: [], until: null, checkedAt: null };
  many['T-EXP-152'] = home(now - MAX_AGE_MS - MINUTE);
  const big = parseAvailability(file(now - 2 * MINUTE, many));
  assert.equal(Object.keys(big.homes).length, MAX_HOMES);
  assert.equal(nextExpiryDelay(big, now), MAX_AGE_MS - 61 * MINUTE + 1000);
  // Nothing fresh: nothing to wake for. Nor when the server's time can't be told.
  const old = parseAvailability(file(now - MAX_AGE_MS - MINUTE, { 'CA-LVR-001': home(now - MAX_AGE_MS - 4 * MINUTE) }));
  assert.equal(nextExpiryDelay(old, now), null);
  assert.equal(nextExpiryDelay(fresh, Number.NaN), null);
  // Exactly two hours old still counts: a second from now.
  assert.equal(nextExpiryDelay(parseAvailability(file(now - MAX_AGE_MS, {})), now), 1000);
  // Stamps from the future never put the wake-up more than two hours and a second away.
  const ahead = parseAvailability(file(now + 30 * MINUTE, { 'CA-LVR-001': home(now + 40 * MINUTE) }));
  assert.equal(nextExpiryDelay(ahead, now), MAX_AGE_MS + 1000);
});

check('cairo_day_cuts_device_day', () => {
  // 22:30 in London on 1 December is 00:30 on 2 December in Cairo. The file starts at Cairo's day, so last
  // night, with a guest in the home, isn't in it: on a device still on 1 December it mustn't look free.
  const late = Date.parse('2026-12-01T22:30:00Z');
  const device = '2026-12-01';
  const written = parseAvailability(
    file(late - 2 * MINUTE, { 'CA-LVR-001': home(late - 5 * MINUTE, { taken: [['2026-12-02', '2026-12-05']] }) }),
  );
  const night = homeCalendar(written, 'CA-LVR-001', late);
  assert.equal(night.from, '2026-12-02');
  assert.deepEqual(dayView(night, '2026-12-01', device, '', ''), { disabled: true, taken: false, request: false });
  assert.equal(pickDay(night, '2026-12-01', '', ''), null);
  assert.equal(stayState(night, '2026-12-01', '2026-12-02'), 'taken');
  pickerAgrees(night, device, [['', ''], ['2026-12-01', ''], ['2026-12-05', '']]);
  // Written just before Cairo's midnight, a file still holds last night; read after it, that day is past.
  const before = homeCalendar(
    parseAvailability(
      file(Date.parse('2026-12-01T21:58:00Z'), {
        'CA-LVR-001': home(Date.parse('2026-12-01T21:55:00Z'), { taken: [['2026-12-01', '2026-12-05']] }),
      }),
    ),
    'CA-LVR-001',
    late,
  );
  assert.equal(before.from, '2026-12-02');
  assert.deepEqual(dayView(before, '2026-12-01', device, '', ''), { disabled: true, taken: false, request: false });
  // A file written just after Cairo's midnight, read by a clock a minute behind, still starts at its own day.
  const early = parseAvailability(file(Date.parse('2026-12-01T22:00:30Z'), { 'CA-LVR-001': home(Date.parse('2026-12-01T21:58:00Z')) }));
  assert.equal(homeCalendar(early, 'CA-LVR-001', Date.parse('2026-12-01T21:59:30Z')).from, '2026-12-02');
  // Cairo is UTC+2 in winter and UTC+3 in summer time.
  assert.equal(cairoDay(Date.parse('2026-12-01T21:59:59Z')), '2026-12-01');
  assert.equal(cairoDay(Date.parse('2026-12-01T22:00:00Z')), '2026-12-02');
  assert.equal(cairoDay(Date.parse('2026-07-15T20:59:59Z')), '2026-07-15');
  assert.equal(cairoDay(Date.parse('2026-07-15T21:00:00Z')), '2026-07-16');
});

// ---------- Today's picker, where free dates can't be trusted ----------
check('request_and_null_keep_todays_picker', () => {
  // DateRange's own pick, as it is today.
  const todays = (iso, checkin, checkout) =>
    !checkin || checkout || iso <= checkin ? { checkin: iso, checkout: '' } : { checkin, checkout: iso };
  for (const shown of [null, request('no-file'), request('stale-home')]) {
    for (const [checkin, checkout] of [['', ''], ['2026-11-28', ''], ['2026-11-28', '2026-12-01']]) {
      for (const iso of daysFrom(today, 30)) {
        const where = `${shown?.reason ?? 'no calendar'}, ${iso}, picked ${range(checkin, checkout)}`;
        assert.deepEqual(dayView(shown, iso, today, checkin, checkout), { disabled: false, taken: false, request: false }, where);
        assert.deepEqual(pickDay(shown, iso, checkin, checkout), todays(iso, checkin, checkout), where);
      }
    }
  }
});

check('past_days_disabled', () => {
  const past = { disabled: true, taken: false, request: false };
  for (const shown of [cal, request('no-file'), null]) {
    for (const [checkin, checkout] of [['', ''], ['2026-11-28', ''], ['2026-11-28', '2026-12-01']]) {
      assert.deepEqual(dayView(shown, '2026-11-19', today, checkin, checkout), past, range(checkin, checkout));
    }
    assert.equal(dayView(shown, today, today, '', '').disabled, false);
  }
  // A stay that began before today: its past nights are only past, tonight is taken.
  const running = { mode: 'dates', from: today, taken: [['2026-11-18', '2026-11-22']], until: '2027-11-20' };
  assert.deepEqual(dayView(running, '2026-11-19', today, '', ''), past);
  assert.deepEqual(dayView(running, today, today, '', ''), { disabled: true, taken: true, request: false });
});

// ---------- The listing's request panel ----------
const reasons = ['no-file', 'stale-file', 'missing-home', 'stale-home', 'no-horizon'];

check('panel_note_by_reason', () => {
  // The file couldn't be read or trusted: the team checks the dates. Only this home: its dates come with the request.
  assert.equal(panelNote(request('no-file')), 'unavailable');
  assert.equal(panelNote(request('stale-file')), 'unavailable');
  for (const reason of ['missing-home', 'stale-home', 'no-horizon']) assert.equal(panelNote(request(reason)), 'homeOnRequest', reason);
  // With free dates, the line says from when dates are on request.
  assert.equal(panelNote(cal), 'beyond');
  // While the file loads, today's panel: no line.
  assert.equal(panelNote(null), null);
});

check('primary_action_for_taken_dates', () => {
  // A shared or bookmarked link whose dates have since been taken never offers "Request to book".
  assert.equal(primaryAction(cal, '2026-11-28', '2026-12-02'), 'changeDates');
  assert.equal(primaryAction(cal, '2026-12-02', '2026-12-03'), 'changeDates');
  assert.equal(primaryAction(cal, '2026-11-31', '2026-12-03'), 'changeDates'); // 31 November, read as 1 December
  assert.equal(primaryAction(cal, '2026-11-20', '2026-11-25'), 'request');
  // Leaving the morning the next stay arrives is free; past the horizon is a request, as today.
  assert.equal(primaryAction(cal, '2026-11-28', '2026-12-01'), 'request');
  assert.equal(primaryAction(cal, '2027-11-18', '2027-11-22'), 'request');
  // No dates, or a check-in alone: add them.
  assert.equal(primaryAction(cal, '', ''), 'addDates');
  assert.equal(primaryAction(cal, '2026-11-28', ''), 'addDates');
  assert.equal(primaryAction(cal, '2026-12-02', ''), 'addDates');
  // On request, or while the file loads, any dates go to the team, as today.
  for (const shown of [null, ...reasons.map(request)]) {
    const where = shown?.reason ?? 'no calendar';
    assert.equal(primaryAction(shown, '2026-11-28', '2026-12-02'), 'request', where);
    assert.equal(primaryAction(shown, '2026-11-20', '2026-11-25'), 'request', where);
    assert.equal(primaryAction(shown, '', ''), 'addDates', where);
  }
});

// ---------- The search's date filter ----------
check('show_on_dates_hides_only_taken', () => {
  // A home whose calendar shows the dates taken leaves the results.
  assert.equal(showOnDates(cal, '2026-11-28', '2026-12-02'), false);
  assert.equal(showOnDates(cal, '2026-12-02', '2026-12-03'), false);
  // So do dates its calendar could never offer: 31 November, read as 1 December, and a check-in before Cairo's day.
  assert.equal(showOnDates(cal, '2026-11-31', '2026-12-03'), false);
  assert.equal(showOnDates(cal, '2026-11-19', '2026-11-22'), false);
  // Free dates, leaving the morning the next stay arrives included, and dates past the horizon, on request: shown.
  assert.equal(showOnDates(cal, '2026-11-20', '2026-11-25'), true);
  assert.equal(showOnDates(cal, '2026-11-28', '2026-12-01'), true);
  assert.equal(showOnDates(cal, '2027-11-18', '2027-11-22'), true);
  // A home on request shows, whatever the dates: the team confirms them.
  for (const reason of reasons) assert.equal(showOnDates(request(reason), '2026-11-28', '2026-12-02'), true, reason);
  // Without both dates, or without a calendar (the file is loading, failed or two hours old), nothing is hidden.
  for (const [checkin, checkout] of [['', ''], ['2026-12-02', ''], ['', '2026-12-03']]) {
    assert.equal(showOnDates(cal, checkin, checkout), true, range(checkin, checkout));
  }
  assert.equal(showOnDates(null, '2026-11-28', '2026-12-02'), true);
});

check('dates_free_line_needs_a_home_shown', () => {
  // The line under the count says the homes shown are free on the dates only when the search shows some
  // and every one of them is free. One answer per home, in the search's order.
  const free = { free: true };
  const onRequest = { free: false };
  assert.equal(allShownFree([free, free], [true, true]), true);
  // A home the search leaves out doesn't count, free or not.
  assert.equal(allShownFree([free, onRequest], [true, false]), true);
  // While any home shown is on request, today's line stays.
  assert.equal(allShownFree([free, onRequest], [true, true]), false);
  // When the dates (or the rest of the search) hide every home, nothing is shown: "No stays match" says it all.
  assert.equal(allShownFree([free, onRequest], [false, false]), false);
  assert.equal(allShownFree([free], [false]), false);
  assert.equal(allShownFree([], []), false);
  // Without the dates in the search (no dates, or a file still loading, failed or two hours old): today's line.
  assert.equal(allShownFree(null, [true, true]), false);
  assert.equal(allShownFree(null, [false]), false);
  // A home shown without an answer is never counted free.
  assert.equal(allShownFree([free], [true, true]), false);
});

if (problems.length) {
  console.error(`${problems.length} problem(s), ${passed} checks passed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(
  `test-availability: ${passed} checks passed (the file and its limits, falling back to requests, taken nights, whose clock, Cairo's day, the request panel, the search's dates).`,
);
