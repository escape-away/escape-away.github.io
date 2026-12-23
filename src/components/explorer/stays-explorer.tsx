'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { amenities as amenityLabels } from '@/lib/amenities';
import { allShownFree, fileIsFresh, showOnDates, stayState } from '@/lib/availability';
import type { AreaInfo } from '@/lib/destinations';
import { filterAmenities, matches, priceSteps, whereKind, type FilterOptions } from '@/lib/explorer';
import { onMapViewRequest } from '@/lib/explorer-view';
import { formatNumber } from '@/lib/format';
import type { HomesData, Unit } from '@/lib/homes-list';
import { normalize } from '@/lib/normalize';
import type { StaysWords } from '@/lib/pricing';
import { useSaved } from '@/lib/saved';
import { clearFilters, clearSearch, filterCount, scrollToElement, searchQuery, setSearch, useSearch, type SearchState } from '@/lib/search-state';
import { whatsappLink } from '@/lib/site';
import { unitTypes } from '@/lib/unit-types';
import { calendarFor, useAvailability } from '@/lib/use-availability';
import { useHomes } from '@/lib/use-homes';
import { UnitCard } from '../unit-card';
import { explorerItems, knownSlugs } from './explorer-items';
import { FilterSheet } from './filter-sheet';
import { CloseIcon, HeartIcon, ListIcon, MapIcon } from './icons';
import { StaysMap } from './stays-map';

/** Cards shown before "Show more": four rows beside the map. */
const PAGE = 8;

/**
 * One card's place in the list. Memoised, so a filter or a hover re-renders only the cards whose
 * visibility or highlight changed, never the whole list (with 400 stays that is the difference
 * between an instant tap and a laggy one).
 */
const CardSlot = memo(function CardSlot({
  unit,
  data,
  fresh,
  visible,
  lit,
  onHover,
}: {
  unit: Unit;
  data: HomesData;
  fresh: boolean;
  visible: boolean;
  lit: boolean;
  onHover: Dispatch<SetStateAction<string | null>>;
}) {
  const { slug } = unit;
  return (
    <div
      className="explorer__card"
      hidden={!visible}
      data-lit={lit || undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(slug)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}
      onFocus={() => onHover(slug)}
      onBlur={() => onHover(null)}
    >
      <UnitCard
        unit={unit}
        data={data}
        fresh={fresh}
        sizes="(max-width: 40rem) 100vw, (max-width: 64rem) 50vw, (max-width: 80rem) 27vw, 340px"
      />
    </div>
  );
});

type Props = {
  /** The homes this page was built with, shown until the live list is in, or if it can't be read. */
  built: HomesData;
  /** Every area, for the chips of those with homes and the map's view of each. */
  areas: AreaInfo[];
};

/**
 * The stays explorer: the search's result as a list and a map that always show the same stays, the
 * areas with homes one tap away, and the filters. Each card and its pin light up together. On phones one
 * floating button switches between the list and the map; a search from the hero lands on the map.
 *
 * The homes are the booking system's (useHomes): a home published a minute ago is here, and one taken off isn't.
 *
 * Once the booking system's free dates arrive (useAvailability) and can be trusted, the search's dates
 * hide the stays whose calendars show them taken. Stays on request still show, and the team confirms
 * their dates; only when some stays are shown and every one of them is free does the line under the
 * count say so. Where the free dates can't be trusted, the dates hide nothing, as before, with a line
 * that says so.
 */
export function StaysExplorer({ built, areas: allAreas }: Props) {
  const t = useTranslations('explorer');
  const ts = useTranslations('staysSection');
  const tSearch = useTranslations('search');
  const ta = useTranslations('availability');
  const locale = useLocale() as Locale;
  const s = useSearch();
  const tSaved = useTranslations('saved');
  const tStays = useTranslations('stays');

  const data = useHomes(built);
  const { units, labels } = data;
  const known = useMemo(() => knownSlugs(built), [built]);
  const items = useMemo(() => explorerItems(data, allAreas, known, locale, tStays as StaysWords), [data, allAreas, known, locale, tStays]);
  const areas = useMemo(
    () => allAreas.filter((a) => units.some((u) => u.destination === a.slug)).map((a) => ({ value: a.slug, label: a.name[locale], center: a.center, zoom: a.zoom })),
    [allAreas, units, locale],
  );
  // Filters offer only what the stays have, so no choice leads nowhere. An amenity only one stay has
  // (a private pool, a sea view) is no filter at all: it appears once two stays or more have it.
  const options = useMemo<FilterOptions>(
    () => ({
      types: unitTypes.filter((type) => units.some((u) => u.type === type)).map((value) => ({ value, label: labels.types[value][locale] })),
      bedrooms: [1, 2, 3, 4].filter((n) => units.some((u) => u.bedrooms >= n)),
      amenities: filterAmenities
        .filter((a) => units.filter((u) => u.amenities.includes(a)).length >= 2)
        .map((value) => ({ value, label: (labels.amenities[value] ?? amenityLabels[value])[locale] })),
      prices: priceSteps(items.flatMap((i) => (i.priceUsd ? [i.priceUsd] : []))),
    }),
    [units, labels, items, locale],
  );

  // Saved stays, kept on this device. The chip shows only those; the list it shows is fixed when it
  // is turned on, so un-hearting a stay there doesn't pull the card (and the focus) out from under you.
  const saved = useSaved();
  const savedHere = useMemo(() => items.filter((item) => saved.includes(item.slug)).length, [items, saved]);
  const [savedView, setSavedView] = useState<readonly string[] | null>(null);

  // The booking system's free dates. Only once both dates are chosen and the file can be trusted, each
  // stay's calendar says, in the items' order, whether the dates leave it shown and whether they're free
  // there. While the file loads, and when it failed or is two hours old, the dates hide nothing.
  // useAvailability gives a new view whenever the file or one of its homes turns two hours old, so this is
  // judged again then.
  const availability = useAvailability();
  const freeDates = availability.status === 'ready' && fileIsFresh(availability.file, availability.now());
  /** Both dates are chosen and the free dates can be trusted: the dates are part of the search. */
  const datesOn = freeDates && Boolean(s.checkin && s.checkout);
  const onDates = useMemo(
    () =>
      datesOn
        ? items.map((item) => {
            const calendar = calendarFor(availability, item.code);
            return {
              shown: showOnDates(calendar, s.checkin, s.checkout),
              free: calendar !== null && stayState(calendar, s.checkin, s.checkout) === 'free',
            };
          })
        : null,
    [datesOn, items, availability, s.checkin, s.checkout],
  );

  const kind = whereKind(s.where, areas.map((a) => a.value), Object.keys(labels.compounds));
  const query = normalize(s.where);
  // The stays that fit the search without its dates (place, collection, party, filters) and the saved
  // chip; then those of them the dates leave shown.
  const kept = useMemo(
    () => items.map((item) => matches(item, s, kind, query) && (!savedView || savedView.includes(item.slug))),
    [items, s, kind, query, savedView],
  );
  const fits = useMemo(() => (onDates ? kept.map((fit, i) => fit && onDates[i].shown) : kept), [kept, onDates]);
  const matching = useMemo(() => items.filter((_, i) => fits[i]), [items, fits]);
  // How many stays a filter choice would leave, so the sheet can show it on each chip. A filter choice
  // never changes the dates, so each stay's answer for them is the one above.
  const countWith = useCallback(
    (change: Partial<SearchState>) => {
      const next = { ...s, ...change };
      let n = 0;
      for (const [i, item] of items.entries()) {
        const fit = matches(item, next, kind, query) && (!savedView || savedView.includes(item.slug));
        if (fit && (!onDates || onDates[i].shown)) n++;
      }
      return n;
    },
    [items, s, kind, query, savedView, onDates],
  );
  /**
   * Some stays are shown and every one of them is free on the dates, so the line under the count can say so.
   * With none shown, the empty list says so; while any shown is on request (not in the file, not checked for
   * two hours, no horizon, or dates past it), today's line stays.
   */
  const allFree = allShownFree(onDates, fits);
  const count = matching.length;
  const filters = filterCount(s);
  const searching = Boolean(s.where || s.collection || s.adults + s.children || filters || datesOn);
  /** A place, collection or party is set: "Clear search" has something besides the filters to clear. */
  const placeOrParty = Boolean(s.where || s.collection || s.adults + s.children);
  /** The rest of the search leaves stays, and the dates hid every one of them. */
  const datesHidAll = count === 0 && kept.some(Boolean);

  // What decides the matching set: never the infants, and the dates only while they're part of the search,
  // so only then do they re-frame the map.
  const setKey =
    searchQuery({ ...s, checkin: datesOn ? s.checkin : '', checkout: datesOn ? s.checkout : '', infants: 0 }) +
    (savedView ? `|saved:${savedView.join(',')}` : '');
  const [paging, setPaging] = useState({ key: setKey, limit: PAGE });
  const limit = paging.key === setKey ? paging.limit : PAGE;

  const [listHover, setListHover] = useState<string | null>(null);
  const [mapHover, setMapHover] = useState<string | null>(null);
  const [selectedSlug, setSelected] = useState<string | null>(null);
  const selected = selectedSlug && matching.some((i) => i.slug === selectedSlug) ? selectedSlug : null;

  const [view, setView] = useState<'list' | 'map'>('list');
  const root = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      onMapViewRequest(() => {
        setView('map');
        // Where the list and the map take turns, land on the map itself rather than the section's title.
        if (window.matchMedia('(max-width: 63.99rem)').matches) {
          requestAnimationFrame(() => root.current && scrollToElement(root.current, 16));
        }
      }),
    [],
  );

  // The floating switch shows while the list or the map is on screen (phones and tablets only, by CSS).
  const body = useRef<HTMLDivElement>(null);
  const [switchShown, setSwitchShown] = useState(false);
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setSwitchShown(entry.isIntersecting), {
      rootMargin: '-30% 0px -15% 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const switchView = () => {
    setView((v) => (v === 'list' ? 'map' : 'list'));
    if (root.current) scrollToElement(root.current, 16);
  };

  // "Show more" moves focus to the first new card, so keyboard users carry on from there.
  const grid = useRef<HTMLDivElement>(null);
  const focusFrom = useRef<number | null>(null);
  useEffect(() => {
    const from = focusFrom.current;
    if (from == null || !grid.current) return;
    focusFrom.current = null;
    grid.current.querySelectorAll<HTMLElement>('.explorer__card:not([hidden]) a')[from]?.focus();
  }, [limit]);

  let shown = 0;

  const whereChip =
    kind === 'compound' ? labels.compounds[s.where][locale] : kind === 'text' ? `“${s.where}”` : null;

  // What the empty list and the empty map say. Filters that leave stays the dates then hide aren't to blame.
  const emptyTitle = savedView
    ? tSaved('emptyTitle')
    : filters && !datesHidAll
      ? t('emptyTitle')
      : ts('matching', { count: 0, countText: '0' });
  // One main button, the first that applies; the rest are links. When the dates hid every stay, clearing
  // them alone is the fix, and the place, guests and filters stay.
  const emptyFixes = [
    datesHidAll ? { key: 'dates', label: tSearch('clearDates'), run: () => setSearch({ checkin: '', checkout: '' }) } : null,
    savedView ? { key: 'saved', label: tSaved('showAll'), run: () => setSavedView(null) } : null,
    filters ? { key: 'filters', label: t('clearFilters'), run: clearFilters } : null,
    placeOrParty ? { key: 'search', label: ts('clear'), run: clearSearch } : null,
  ].filter((fix) => fix !== null);
  const emptyActions = (
    <div className="explorer__empty-actions">
      {emptyFixes.map((fix, i) => (
        <button key={fix.key} type="button" className={i === 0 ? 'btn btn--primary' : 'link-btn'} onClick={fix.run}>
          {fix.label}
        </button>
      ))}
      <a href={whatsappLink(t('whatsappText'))} target="_blank" rel="noopener" className="link-btn">
        {t('askWhatsapp')}
      </a>
    </div>
  );

  return (
    <div ref={root} className="explorer" data-view={view}>
      <div className="explorer__bar">
        <FilterSheet options={options} count={count} countWith={countWith} />
        {savedHere || savedView ? (
          <button
            type="button"
            className="chip chip--saved"
            aria-pressed={savedView !== null}
            onClick={() => setSavedView(savedView ? null : saved)}
          >
            <HeartIcon />
            <span>{tSaved('chip')}</span>
            <span className="tabular">{formatNumber(locale, savedHere)}</span>
          </button>
        ) : null}
        <div className="explorer__areas" role="group" aria-label={t('areas')}>
          {whereChip ? (
            <button
              type="button"
              className="chip"
              aria-pressed="true"
              aria-label={t('clearWhere', { name: whereChip })}
              onClick={() => setSearch({ where: '' })}
            >
              <span className="chip__text">{whereChip}</span>
              <CloseIcon className="chip__x" />
            </button>
          ) : null}
          <button type="button" className="chip" aria-pressed={!s.where} onClick={() => setSearch({ where: '' })}>
            {t('allAreas')}
          </button>
          {areas.map((a) => (
            <button
              key={a.value}
              type="button"
              className="chip"
              aria-pressed={s.where === a.value}
              onClick={() => setSearch({ where: s.where === a.value ? '' : a.value })}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <div className="explorer__status">
        {/* When nothing matches, the panel below says so; this line stays for screen readers. */}
        <p className={count ? 'tabular' : 'sr-only'} aria-live="polite">
          {savedView && !searching
            ? tSaved('count', { count, countText: formatNumber(locale, count) })
            : searching
              ? ts('matching', { count, countText: formatNumber(locale, count) })
              : ts('all', { count, countText: formatNumber(locale, count) })}
        </p>
        {searching && count ? (
          <button type="button" className="link-btn" onClick={clearSearch}>
            {ts('clear')}
          </button>
        ) : null}
      </div>
      {/* With dates: the stays shown are all free on them; or, while any of them is on request, and while the
          free dates load or can't be trusted, the dates go with the request, as before, and a failed or old
          file says so. */}
      {s.checkin && s.checkout ? (
        <>
          <p className="explorer__note">{allFree ? ts('datesFree') : ts('datesNote')}</p>
          {availability.status !== 'loading' && !freeDates ? <p className="explorer__note">{ta('unavailable')}</p> : null}
        </>
      ) : null}
      {savedView ? <p className="explorer__note">{tSaved('onlyHere')}</p> : null}

      <div ref={body} className="explorer__body">
        <div className="explorer__list" id="explorer-list">
          <div ref={grid} className="explorer__grid">
            {items.map((item, i) => {
              const position = fits[i] ? shown++ : -1;
              const visible = position >= 0 && position < limit;
              const lit = item.slug === mapHover || item.slug === selected;
              return (
                <CardSlot key={item.slug} unit={units[i]} data={data} fresh={item.fresh} visible={visible} lit={lit} onHover={setListHover} />
              );
            })}
          </div>

          {count > limit ? (
            <div className="explorer__more">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  focusFrom.current = limit;
                  setPaging({ key: setKey, limit: limit + PAGE });
                }}
              >
                {t('showMore', { count: count - limit, countText: formatNumber(locale, count - limit) })}
              </button>
            </div>
          ) : null}

          {count === 0 ? (
            <div className="explorer__empty">
              <p className="explorer__empty-title">{emptyTitle}</p>
              <p className="explorer__empty-text">{t('emptyText')}</p>
              {emptyActions}
            </div>
          ) : null}
        </div>

        <div className="explorer__map" id="explorer-map">
          <StaysMap
            items={matching}
            fitKey={setKey}
            area={kind === 'destination' ? areas.find((a) => a.value === s.where) ?? null : null}
            selected={selected}
            linked={listHover}
            onSelect={setSelected}
            onHover={setMapHover}
            empty={
              <>
                <p className="map-empty__text">{emptyTitle}</p>
                {emptyFixes[0] ? (
                  <button type="button" className="btn btn--primary btn--small" onClick={emptyFixes[0].run}>
                    {emptyFixes[0].label}
                  </button>
                ) : null}
              </>
            }
            fallback={
              <button type="button" className="link-btn explorer__to-list" onClick={() => setView('list')}>
                {t('showList')}
              </button>
            }
          />
        </div>
      </div>

      <button
        type="button"
        className="btn btn--primary explorer__switch"
        data-shown={switchShown || undefined}
        aria-controls="explorer-list explorer-map"
        onClick={switchView}
      >
        {view === 'list' ? <MapIcon /> : <ListIcon />}
        {view === 'list' ? t('showMap') : t('showList')}
      </button>
    </div>
  );
}
