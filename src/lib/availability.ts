/**
 * Free dates on a home's calendar, from the name-free availability.json the booking system publishes on
 * feed.escape-away.com. Pure rules with no imports, and the capped read of the file's body, so
 * `npm run test:availability` runs them in Node.
 *
 * The site never offers a taken night. Whatever it can't trust falls back to today's request flow, where
 * the team confirms the dates on WhatsApp: a file that is missing, unreadable, larger than the booking
 * system ever writes (MAX_FILE_BYTES, MAX_HOMES) or over two hours old, and a home that is missing from it
 * or can't be read (more than MAX_TAKEN taken stays, say), has no check in the last two hours (the booking
 * system sends none while one of the home's sites isn't connected yet) or has no horizon. Ages are judged
 * by the server's clock, read from the response (serverNowFrom), not by the visitor's device.
 *
 * Dates are YYYY-MM-DD strings, compared as text. A taken pair [start, end] is a stay's check-in and
 * check-out: it holds the nights from start up to end, not end itself, so a guest can leave on the morning
 * the next stay arrives. The booking system's days are Cairo's, and the file speaks for nights from Cairo's
 * day on: a visitor's device can still be on the day before, and that day is past here too.
 */

/** How old the file, and each home's last check, may be before the site stops trusting them. */
export const MAX_AGE_MS = 2 * 60 * 60 * 1000;

/**
 * Limits far above anything the booking system writes, so a broken or foreign file can never slow a
 * visitor's page. A body longer than this many bytes is read no further, and counts as unreadable. Today's
 * file, 21 homes with their stays merged, is a few kilobytes.
 */
export const MAX_FILE_BYTES = 256 * 1024;
/** A file with more homes than this is unreadable. Raise it before the booking system holds this many. */
export const MAX_HOMES = 200;
/**
 * A home with more taken stays than this can't be read, and shows on request. Touching stays come merged,
 * so even two years of one-night stays, each with a free night after it, are under 400.
 */
export const MAX_TAKEN = 1000;

/**
 * Clocks differ by a second or so. A stamp further ahead of "now" than this means the clock judging it is
 * wrong, so its age can't be told and it isn't trusted.
 */
const MAX_AHEAD_MS = 5 * 60 * 1000;

export type HomeEntry = { taken: [string, string][]; until: string | null; checkedAt: string | null };
export type AvailabilityFile = { generatedAt: string; homes: Record<string, HomeEntry> };
export type RequestReason = 'no-file' | 'stale-file' | 'missing-home' | 'stale-home' | 'no-horizon';
/** With free dates: `from` is Cairo's day, the first night the file speaks for; `until` is the first night past its horizon. */
export type HomeCalendar =
  | { mode: 'dates'; from: string; taken: [string, string][]; until: string }
  | { mode: 'request'; reason: RequestReason };
export type DayView = { disabled: boolean; taken: boolean; request: boolean };

type FreeDates = Extract<HomeCalendar, { mode: 'dates' }>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STAMP = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const HTTP_DATE = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A real calendar day written YYYY-MM-DD: "2026-02-30" and "2026-12-1" aren't. */
function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY.test(v)) return false;
  const [year, month, day] = v.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) === v;
}

/** An ISO time with its zone. Without one, a browser would read it in the visitor's own time zone. */
function isStamp(v: unknown): v is string {
  const parts = typeof v === 'string' ? STAMP.exec(v) : null;
  return parts !== null && isDay(parts[1]) && Number.isFinite(Date.parse(parts[0]));
}

/** At most MAX_AGE_MS old at nowMs, and not from the future. A clock or stamp that can't be read fails. */
function recent(stamp: string, nowMs: number) {
  const age = nowMs - Date.parse(stamp);
  return age >= -MAX_AHEAD_MS && age <= MAX_AGE_MS;
}

/** One home's entry, or null when any part of it can't be read, or it has more than MAX_TAKEN taken stays. */
function homeEntry(raw: unknown): HomeEntry | null {
  if (!isRecord(raw) || !Array.isArray(raw.taken) || raw.taken.length > MAX_TAKEN) return null;
  const { until, checkedAt } = raw;
  if (!(until === null || isDay(until)) || !(checkedAt === null || isStamp(checkedAt))) return null;
  const taken: [string, string][] = [];
  for (const pair of raw.taken) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const [start, end] = pair;
    if (!isDay(start) || !isDay(end) || start >= end) return null;
    taken.push([start, end]);
  }
  return { taken, until, checkedAt };
}

/**
 * The fetched JSON as a file, or null when its top level can't be read or it has more than MAX_HOMES homes.
 * A home that can't be read is left out, so it shows on request.
 */
export function parseAvailability(raw: unknown): AvailabilityFile | null {
  if (!isRecord(raw) || !isStamp(raw.generatedAt) || !isRecord(raw.homes)) return null;
  const entries = Object.entries(raw.homes);
  if (entries.length > MAX_HOMES) return null;
  const homes: [string, HomeEntry][] = [];
  for (const [code, entry] of entries) {
    const home = homeEntry(entry);
    if (home) homes.push([code, home]);
  }
  return { generatedAt: raw.generatedAt, homes: Object.fromEntries(homes) };
}

/**
 * The body of the file's response, read until it ends, or null: when there is none, when it can't be read
 * (offline, or cut off by the page's own timeout), or as soon as it passes `cap` bytes. The rest of a body
 * that long is never downloaded.
 */
export async function readCapped(body: ReadableStream<Uint8Array> | null, cap: number = MAX_FILE_BYTES): Promise<Uint8Array | null> {
  if (!body) return null;
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > cap) {
        void reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

/**
 * The file from its body's bytes, or null: none, more than MAX_FILE_BYTES, not UTF-8 or not JSON, or a
 * top level parseAvailability can't read.
 */
export function readAvailability(bytes: Uint8Array | null): AvailabilityFile | null {
  if (!bytes || bytes.byteLength > MAX_FILE_BYTES) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  return parseAvailability(raw);
}

/** Whether the file was written in the last two hours, by the server's clock. */
export function fileIsFresh(file: AvailabilityFile | null, nowMs: number): boolean {
  return file !== null && recent(file.generatedAt, nowMs);
}

/**
 * How long, from nowMs by the server's clock, until the file or one of its homes next turns two hours old,
 * plus a second (exactly two hours old still counts), and never more than two hours and a second, whatever a
 * stamp from the future says. Null when nothing in it is fresh, or when the server's time is unknown (NaN).
 * The soonest is found in one pass, never by spreading every home into Math.min.
 */
export function nextExpiryDelay(file: AvailabilityFile, nowMs: number): number | null {
  let soonest = Number.POSITIVE_INFINITY;
  const consider = (stamp: string | null) => {
    if (stamp === null) return;
    const at = Date.parse(stamp) + MAX_AGE_MS;
    if (at >= nowMs && at < soonest) soonest = at;
  };
  consider(file.generatedAt);
  for (const home of Object.values(file.homes)) consider(home.checkedAt);
  return soonest === Number.POSITIVE_INFINITY ? null : Math.min(soonest - nowMs, MAX_AGE_MS) + 1000;
}

let cairoDays: Intl.DateTimeFormat | undefined;

/** The calendar day in Cairo at that instant, as YYYY-MM-DD, taken from the date's parts, never a locale's order. */
export function cairoDay(ms: number): string {
  cairoDays ??= new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = Object.fromEntries(cairoDays.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** What a home's calendar can show: its free dates, or the request flow and why. */
export function homeCalendar(file: AvailabilityFile | null, code: string, nowMs: number): HomeCalendar {
  if (!file) return { mode: 'request', reason: 'no-file' };
  if (!fileIsFresh(file, nowMs)) return { mode: 'request', reason: 'stale-file' };
  const home = Object.hasOwn(file.homes, code) ? file.homes[code] : undefined;
  if (!home) return { mode: 'request', reason: 'missing-home' };
  if (home.checkedAt === null || !recent(home.checkedAt, nowMs)) return { mode: 'request', reason: 'stale-home' };
  if (home.until === null) return { mode: 'request', reason: 'no-horizon' };
  // The booking system starts the file at Cairo's day as it writes it. Around midnight its clock can be a
  // little ahead of ours, so the later of the two days is the first night the file speaks for.
  const today = cairoDay(nowMs);
  const written = cairoDay(Date.parse(file.generatedAt));
  return { mode: 'dates', from: written > today ? written : today, taken: home.taken, until: home.until };
}

/** Whether the night from iso to the next morning lies in a taken pair. On request, no night is known. */
export function nightTaken(cal: HomeCalendar, iso: string): boolean {
  return cal.mode === 'dates' && cal.taken.some(([start, end]) => start <= iso && iso < end);
}

/** A guest can arrive from Cairo's day on, on any day whose night is free, the morning another stay leaves included. */
const canCheckIn = (cal: FreeDates, iso: string) => iso >= cal.from && !nightTaken(cal, iso);

/**
 * A guest can leave on any later day with no taken night in between, the day the next stay arrives
 * included, when the stay starts on a real day from Cairo's day on.
 */
const canCheckOut = (cal: FreeDates, checkin: string, iso: string) =>
  isDay(checkin) && checkin >= cal.from && iso > checkin && !cal.taken.some(([start, end]) => start < iso && checkin < end);

/**
 * A stay's dates on the home's calendar: free; taken, when a night is taken or the dates aren't a stay the
 * calendar could offer; or on request, past `until`. A home without free dates is always on request.
 */
export function stayState(cal: HomeCalendar, checkin: string, checkout: string): 'free' | 'taken' | 'request' {
  if (cal.mode === 'request') return 'request';
  // An impossible day from a link (2026-11-31, which the rest of the site reads as 1 December), a range
  // with no nights, or a check-in before Cairo's day: never offered.
  if (!isDay(checkin) || !isDay(checkout) || checkout <= checkin || checkin < cal.from) return 'taken';
  if (cal.taken.some(([start, end]) => start < checkout && checkin < end)) return 'taken';
  return checkout > cal.until ? 'request' : 'free';
}

/**
 * How the calendar shows a day. Past days are disabled, and a home without free dates keeps today's
 * calendar. Otherwise days before Cairo's day are past as well, a taken night can't start a stay but can
 * end one that reaches it without crossing a taken night, and days from `until` on are on request.
 */
export function dayView(cal: HomeCalendar | null, iso: string, today: string, checkin: string, checkout: string): DayView {
  if (iso < today) return { disabled: true, taken: false, request: false };
  if (!cal || cal.mode === 'request') return { disabled: false, taken: false, request: false };
  if (iso < cal.from) return { disabled: true, taken: false, request: false };
  const leaving = !checkout && canCheckOut(cal, checkin, iso);
  return { disabled: !(leaving || canCheckIn(cal, iso)), taken: nightTaken(cal, iso), request: iso >= cal.until };
}

/**
 * The dates a click on a day leaves, as DateRange's pick: a new check-in when there's none, after a full
 * stay or on a day up to the check-in, otherwise the check-out. A day that can't end the stay starts a new
 * one if it can; null when it can't be picked at all. Without free dates it is today's pick.
 */
export function pickDay(
  cal: HomeCalendar | null,
  iso: string,
  checkin: string,
  checkout: string,
): { checkin: string; checkout: string } | null {
  const startOver = !checkin || Boolean(checkout) || iso <= checkin;
  if (!cal || cal.mode === 'request') return startOver ? { checkin: iso, checkout: '' } : { checkin, checkout: iso };
  if (!startOver && canCheckOut(cal, checkin, iso)) return { checkin, checkout: iso };
  return canCheckIn(cal, iso) ? { checkin: iso, checkout: '' } : null;
}

/**
 * The server's time from a response's Date header, so a device clock hours slow can't make an old file
 * look fresh; fallbackMs when the header is missing or can't be read. Only the form servers send today is
 * read ("Wed, 25 Nov 2026 17:00:00 GMT"): the old asctime form has no zone, and browsers read it in local time.
 */
export function serverNowFrom(dateHeader: string | null, fallbackMs: number): number {
  const text = dateHeader?.trim() ?? '';
  const ms = HTTP_DATE.test(text) ? Date.parse(text) : Number.NaN;
  return Number.isFinite(ms) ? ms : fallbackMs;
}

/**
 * The line under a listing's dates: the file couldn't be read or trusted (the team checks the dates), this
 * home's free dates aren't known (they come with the request), or from which day dates are on request.
 * None while the file is still loading, when the panel is today's.
 */
export type PanelNote = 'unavailable' | 'homeOnRequest' | 'beyond' | null;

export function panelNote(cal: HomeCalendar | null): PanelNote {
  if (!cal) return null;
  if (cal.mode === 'dates') return 'beyond';
  return cal.reason === 'no-file' || cal.reason === 'stale-file' ? 'unavailable' : 'homeOnRequest';
}

/**
 * The listing's main button: add the dates, request them, or change them when the calendar shows them
 * taken (a shared or bookmarked link whose nights have since gone). On request and while the file loads,
 * any dates are requested and the team confirms them, as today.
 */
export function primaryAction(cal: HomeCalendar | null, checkin: string, checkout: string): 'addDates' | 'request' | 'changeDates' {
  if (!checkin || !checkout) return 'addDates';
  return cal && stayState(cal, checkin, checkout) === 'taken' ? 'changeDates' : 'request';
}

/**
 * Whether the search shows a home for its dates. Only a home whose calendar shows them taken is hidden: a
 * home on request shows, and the team confirms its dates, and without both dates or a calendar (while the
 * file loads, or when it can't be trusted) every home shows, as today.
 */
export function showOnDates(cal: HomeCalendar | null, checkin: string, checkout: string): boolean {
  if (!cal || !checkin || !checkout) return true;
  return stayState(cal, checkin, checkout) !== 'taken';
}

/**
 * Whether the line under the search's count can say the homes shown are free on the dates. `onDates` is one
 * answer per home, in the search's order, or null while the dates aren't part of the search; `shown` says
 * which homes the search shows. Only when at least one home is shown and every one of them is free: with
 * none shown, "no stays match" says it all, and while any shown home is on request, today's line stays.
 */
export function allShownFree(onDates: readonly { free: boolean }[] | null, shown: readonly boolean[]): boolean {
  if (onDates === null || !shown.some(Boolean)) return false;
  return shown.every((isShown, i) => !isShown || onDates[i]?.free === true);
}
