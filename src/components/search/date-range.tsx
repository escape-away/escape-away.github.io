'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { dayView, pickDay, type HomeCalendar } from '@/lib/availability';
import { formatNumber } from '@/lib/format';
import {
  addDays,
  addMonths,
  calendarFormat,
  fromISO,
  monthGrid,
  monthOf,
  nightsBetween,
  shiftMonth,
  shortDate,
  todayISO,
} from '@/lib/dates';

type Props = {
  locale: Locale;
  open: boolean;
  checkin: string;
  checkout: string;
  onChange: (checkin: string, checkout: string) => void;
  onDone: () => void;
  /**
   * A home's free dates (src/lib/availability.ts): a taken night can't start a stay, no stay crosses one,
   * and days past the home's horizon are on request. Without them, every day from today can be picked.
   */
  availability?: HomeCalendar | null;
};

/**
 * A range calendar: two months on wider screens, one on phones. Arrow keys move by day and week
 * (mirrored in Arabic), Page Up and Page Down by month, Home and End to the week's edges. Past days are
 * disabled; a day a home's free dates won't let you pick is only marked so (aria-disabled), so the arrow
 * keys still move across it, and a click on it does nothing.
 */
export function DateRange({ locale, open, checkin, checkout, onChange, onDone, availability = null }: Props) {
  const t = useTranslations('search');
  const ta = useTranslations('availability');
  // Today is the visitor's, never the build's. The pages are built ahead of time (and again each
  // morning), so the calendar draws nothing that depends on the date until the browser knows it:
  // otherwise the built page's month and greyed-out days stay on screen until the next build.
  // Opening re-reads it, for a page left open overnight.
  const [today, setToday] = useState('');
  const [month, setMonth] = useState('');
  const [focus, setFocus] = useState('');
  const [wide, setWide] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const keyboardMove = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 48rem)');
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const now = todayISO();
    // A check-in date that has already passed (an old link) doesn't pull the calendar into the past.
    const start = checkin && checkin >= now ? checkin : now;
    setToday(now);
    setFocus(start);
    setMonth(monthOf(start));
    // Opening moves focus into the calendar so the arrow keys work straight away.
    if (open) keyboardMove.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || !keyboardMove.current) return;
    keyboardMove.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus({ preventScroll: true });
  }, [focus, month, open]);

  if (!today || !month) return <div className="cal" ref={grid} />;

  const months = wide ? [month, addMonths(month, 1)] : [month];

  const titles = calendarFormat(locale, { month: 'long', year: 'numeric' });
  const dayLabel = calendarFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dayNumber = calendarFormat(locale, { day: 'numeric' });
  const weekday = calendarFormat(locale, { weekday: locale === 'ar' ? 'narrow' : 'short' });
  // 6 January 2024 was a Saturday, the first day of the week here.
  const weekdays = Array.from({ length: 7 }, (_, i) => weekday.format(fromISO(addDays('2024-01-06', i))));
  const comma = locale === 'ar' ? '، ' : ', ';

  const goTo = (iso: string) => {
    const target = iso < today ? today : iso;
    keyboardMove.current = true;
    setFocus(target);
    const m = monthOf(target);
    const last = months.at(-1)!;
    if (m < month) setMonth(m);
    else if (m > last) setMonth(wide ? addMonths(m, -1) : m);
  };

  const pick = (iso: string) => {
    const next = pickDay(availability, iso, checkin, checkout);
    if (next) onChange(next.checkin, next.checkout);
    setFocus(iso);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, iso: string) => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const day = fromISO(iso).getUTCDay();
    const intoWeek = (day - 6 + 7) % 7;
    const moves: Record<string, () => string> = {
      [rtl ? 'ArrowLeft' : 'ArrowRight']: () => addDays(iso, 1),
      [rtl ? 'ArrowRight' : 'ArrowLeft']: () => addDays(iso, -1),
      ArrowDown: () => addDays(iso, 7),
      ArrowUp: () => addDays(iso, -7),
      PageDown: () => shiftMonth(iso, 1),
      PageUp: () => shiftMonth(iso, -1),
      Home: () => addDays(iso, -intoWeek),
      End: () => addDays(iso, 6 - intoWeek),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    goTo(move());
  };

  const nights = checkin && checkout ? nightsBetween(checkin, checkout) : 0;
  const status = !checkin
    ? t('pickCheckIn')
    : !checkout
      ? t('pickCheckOut')
      : `${shortDate(locale, checkin)} – ${shortDate(locale, checkout)} · ${t('nights', { count: nights, countText: formatNumber(locale, nights) })}`;

  return (
    <div className="cal" ref={grid}>
      <div className="cal__nav">
        <button
          type="button"
          className="cal__arrow pressable"
          onClick={() => setMonth(addMonths(month, -1))}
          disabled={month <= monthOf(today)}
          aria-label={t('prevMonth')}
        >
          <svg className="cal__icon cal__icon--back" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" className="cal__arrow pressable" onClick={() => setMonth(addMonths(month, 1))} aria-label={t('nextMonth')}>
          <svg className="cal__icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <div className="cal__months">
        {months.map((m) => (
          <div key={m} className="cal__month" role="group" aria-label={titles.format(fromISO(m))}>
            <p className="cal__title" aria-hidden="true">
              {titles.format(fromISO(m))}
            </p>
            <div className="cal__grid" aria-hidden="true">
              {weekdays.map((w, i) => (
                <span key={i} className="cal__weekday">
                  {w}
                </span>
              ))}
            </div>
            <div className="cal__grid">
              {monthGrid(m).map((iso, i) => {
                if (!iso) return <span key={`pad-${i}`} />;
                const past = iso < today;
                const day = dayView(availability, iso, today, checkin, checkout);
                const start = iso === checkin;
                const end = iso === checkout;
                const between = !!checkin && !!checkout && iso > checkin && iso < checkout;
                const label = [dayLabel.format(fromISO(iso)), day.taken ? ta('taken') : '', day.request ? ta('onRequest') : '']
                  .filter(Boolean)
                  .join(comma);
                return (
                  <button
                    key={iso}
                    type="button"
                    data-date={iso}
                    className="cal__day tabular"
                    data-state={start ? 'start' : end ? 'end' : between ? 'between' : undefined}
                    data-today={iso === today || undefined}
                    data-taken={day.taken || undefined}
                    data-request={day.request || undefined}
                    disabled={past}
                    aria-disabled={(!past && day.disabled) || undefined}
                    tabIndex={iso === focus ? 0 : -1}
                    aria-pressed={start || end}
                    aria-label={label}
                    onClick={() => pick(iso)}
                    onKeyDown={(e) => onKey(e, iso)}
                  >
                    {dayNumber.format(fromISO(iso))}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="cal__foot">
        <p className="cal__status tabular" aria-live="polite">
          {status}
        </p>
        <div className="cal__actions">
          {checkin ? (
            <button type="button" className="link-btn" onClick={() => onChange('', '')}>
              {t('clearDates')}
            </button>
          ) : null}
          <button type="button" className="btn btn--primary btn--small" onClick={onDone}>
            {t('done')}
          </button>
        </div>
      </div>
    </div>
  );
}
