import { freshness, getQuote, windowsFor, type QuoteEntry } from '@/lib/cache/quotes';
import { carQuoteFor, carRules, carSizeFor, fuelRate, ORIGIN, WINDOWS, type TripWindow } from './catalogue';
import type { PriceSource, CostLine, Destination, Driver, FoodTier, PartySize, TransitRoute } from './types';

/**
 * What a weekend actually costs this group.
 *
 * Pure and synchronous. Everything it needs is already committed — the warm cache for stays and
 * fares, cars.json for the hire and the surcharge, destinations.json for park fees. There is no
 * fetch in here and there must never be one: a page load that can reach the network is a page
 * load that can spend quota, and the architecture exists to make that impossible rather than
 * merely unlikely.
 *
 * Two things carry the product. The first is `source` on every line, so a live quote and a
 * hand-collected one are never confused on screen. The second is the eligibility check: a group with no
 * licence, or one under 21, is told plainly that a hire is not available and why, rather than
 * being shown a price nobody in it can act on.
 */

/** Google prices a room at a time, and the warm run searched two adults in one room. */
const ADULTS_PER_ROOM = 2;

export function roomsFor(partySize: PartySize): number {
  return Math.ceil(partySize / ADULTS_PER_ROOM);
}

/** Reduce one line to what it costs each person. */
export function perPerson(
  line: CostLine,
  partySize: PartySize,
  nights: number,
  rooms = 1,
): number {
  switch (line.unit) {
    case 'per-person':
      return line.amount;
    case 'per-vehicle':
    case 'per-party':
      return line.amount / partySize;
    case 'per-vehicle-day':
      // A Friday-to-Sunday weekend is three hire days for two nights.
      return (line.amount * (nights + 1)) / partySize;
    case 'per-room-stay':
      return (line.amount * rooms) / partySize;
  }
}

/** The weakest claim in a set of lines is the claim the set can make. */
const RANK: Record<PriceSource, number> = { api: 0, operator: 1, authored: 2 };

/* ------------------------------------------------------------------ provenance */

const SOURCE_WORD: Record<PriceSource, string> = {
  api: 'Provider quote',
  operator: 'Operator figure',
  authored: 'Our estimate',
};

/** "9 Dec 2026". The date a figure was read, not how long ago, because a screenshot outlives "2 days ago". */
export function checkedDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/**
 * One line on where a figure came from, in words: "Provider quote · Google Hotels · checked
 * 9 Dec 2026". Every costed line on screen carries one. Food has no provider, so it says only
 * that it is ours.
 */
export function provenance(line: CostLine): string {
  if (line.source === 'authored' && !line.url) return `${SOURCE_WORD.authored}${line.note ? ` · ${line.note}` : ''}`;
  return `${SOURCE_WORD[line.source]} · ${line.provider} · checked ${checkedDate(line.checkedOn)}`;
}

/** What no total on this site includes, said once under every total. */
export const NOT_INCLUDED =
  'Not included: activities and tickets, tolls, hotel parking, drinks, souvenirs.';

/* ------------------------------------------------------------------ food */

export const FOOD_PER_DAY: Record<FoodTier, number> = { small: 40, default: 50, expensive: 60 };

const FOOD_NOTE: Record<FoodTier, string> = {
  small: 'a small-town rate',
  default: 'our standard rate',
  expensive: 'an expensive-town rate',
};

/** A Friday-to-Sunday weekend is three days of eating for two nights of beds. */
export function foodLine(dest: Destination, window: TripWindow): CostLine {
  const days = window.nights + 1;
  const perDay = FOOD_PER_DAY[dest.foodTier];
  return {
    label: `Food, ${days} days at $${perDay} a day`,
    provider: 'Wandertab',
    amount: perDay * days,
    unit: 'per-person',
    source: 'authored',
    url: '',
    checkedOn: '2026-12-09',
    note: `$${perDay} a head a day, ${FOOD_NOTE[dest.foodTier]}`,
  };
}

export function weakestSource(lines: CostLine[]): PriceSource {
  return lines.reduce<PriceSource>(
    (worst, l) => (RANK[l.source] > RANK[worst] ? l.source : worst),
    'api',
  );
}

/* ------------------------------------------------------------------ the rows */

export interface TripRow {
  kind: 'travel' | 'stay' | 'car';
  title: string;
  /** Two lines of detail for the row, as the build canvas renders them. */
  detail: string[];
  lines: CostLine[];
  perPersonTotal: number;
  available: boolean;
  /** Why not, when unavailable. Shown verbatim — a conflict surfaced, not an error afterwards. */
  blockedReason?: string;
  source: PriceSource;
  /** "checked 3 days ago", when any line in the row came from a real lookup. */
  checkedLabel: string | null;
  /** Where each figure in the row came from, one entry per distinct source, in words. */
  provenance: string[];
  bookingLink?: string;
  /** The one place to go and check this row, as specific as the provider's links allow. */
  link?: RowLink | null;
  /** Door to door, one way. Only the travel row has one. */
  hoursEachWay?: number;
  hoursNote?: string;
}

/**
 * Where a row's figure can be checked. Never a generic "check prices" home page: the hotel's own
 * page, a flight search already set to the route and dates, the hire branch, the fees page. Where
 * a provider's links cannot carry the dates (Enterprise's cannot), the hint says what to enter.
 */
export interface RowLink {
  href: string;
  label: string;
  hint?: string;
}

/** A Google Hotels search for a place or a property. */
function googleHotelsUrl(query: string): string {
  return `https://www.google.com/travel/hotels/${encodeURIComponent(query)}`;
}

/** A Google Flights search with the route and both dates already filled in. */
export function googleFlightsUrl(from: string, to: string, outbound: string, inbound: string): string {
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${from} to ${to} on ${outbound} through ${inbound}`)}&curr=USD`;
}

/** "Fri 22 Jan". */
function shortDay(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function hostLabel(url: string): string {
  try {
    return new URL(url).host.replace(/^www./, '');
  } catch {
    return 'the provider';
  }
}

function money(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

/** `6h 30m`, `45m`, `2h`. */
export function formatHours(hours: number): string {
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  if (whole === 0) return `${minutes}m`;
  return minutes === 0 ? `${whole}h` : `${whole}h ${minutes}m`;
}

/* ------------------------------------------------------------------ stay */

export function stayRow(
  dest: Destination,
  window: TripWindow,
  partySize: PartySize,
  /** Which property, by index into the warmed list. Null picks the cheapest. */
  stayIndex: number | null = null,
  now = new Date(),
): TripRow {
  const rooms = roomsFor(partySize);
  const cached = getQuote(dest.slug, window.id, 'stays');
  const priced = cached?.stays.filter((s) => s.totalRateUsd !== null) ?? [];
  const chosen =
    stayIndex !== null && priced[stayIndex] ? priced[stayIndex] : (priced[defaultStayIndex(priced)] ?? null);

  if (cached && chosen && chosen.totalRateUsd !== null) {
    const preTax = chosen.taxesIncluded === false;
    const line: CostLine = {
      label: `${chosen.name}, ${window.nights} nights`,
      provider: cached.provider,
      amount: chosen.totalRateUsd,
      unit: 'per-room-stay',
      source: 'api',
      url: chosen.link ?? cached.query,
      checkedOn: cached.fetchedAt,
      note: preTax
        ? 'Before tax: Google gave no all-in price for this one'
        : `All-in for one room for 2 adults, taxes and fees included`,
    };
    return {
      kind: 'stay',
      title: chosen.name,
      detail: [
        `${rooms} ${rooms === 1 ? 'room' : 'rooms'}, ${window.nights} nights`,
        chosen.rating
          ? `Rated ${chosen.rating}${chosen.reviews ? ` (${chosen.reviews.toLocaleString('en-US')} reviews)` : ''}`
          : chosen.type,
        preTax ? 'Before tax' : '',
      ].filter(Boolean),
      lines: [line],
      perPersonTotal: perPerson(line, partySize, window.nights, rooms),
      available: true,
      source: 'api',
      checkedLabel: freshness(cached.fetchedAt, now).label,
      provenance: [provenance(line)],
      bookingLink: chosen.link,
      link: chosen.link
        ? {
            href: chosen.link,
            label: `Book on ${hostLabel(chosen.link)}`,
            hint: `Opens without dates: enter ${shortDay(window.outbound)} to ${shortDay(window.return)}, ${rooms} ${rooms === 1 ? 'room' : 'rooms'}, 2 adults each`,
          }
        : { href: googleHotelsUrl(`${chosen.name} ${dest.hotelQuery}`), label: 'Find it on Google Hotels' },
    };
  }

  /* No warm entry for this destination and window. Surface 3 must never show an empty row, so
     the seeded fallback stands in and says so — a figure the reader can see is seeded beats a
     blank where a price should be. A warm run replaces this with a quoted line. */
  const line: CostLine = {
    label: `${window.nights} nights, ${partySize} ${partySize === 1 ? 'person' : 'people'}`,
    provider: 'Collected by hand, not yet quoted',
    amount: seededStayTotal(dest, partySize),
    unit: 'per-party',
    source: 'authored',
    url: googleHotelsUrl(dest.hotelQuery),
    checkedOn: '2026-09-16',
  };
  return {
    kind: 'stay',
    title: `Beds in ${dest.hotelQuery.split(',')[0]}`,
    detail: [
      `${rooms} ${rooms === 1 ? 'room' : 'rooms'}, ${window.nights} nights`,
      'Not yet priced for these dates',
    ],
    lines: [line],
    perPersonTotal: perPerson(line, partySize, window.nights),
    available: true,
    source: 'authored',
    checkedLabel: null,
    link: { href: line.url, label: 'Search Google Hotels' },
    provenance: [provenance(line)],
  };
}

/**
 * The hand-collected total for a group this size. The figures were collected for one to five;
 * a sixth person used to be priced as though they were the fifth, which made them free. Past the
 * last collected size, each extra person adds the per-head share of the largest group.
 */
export function seededStayTotal(dest: Destination, partySize: PartySize): number {
  const totals = dest.seededStayTotals;
  if (partySize <= totals.length) return totals[partySize - 1];
  const last = totals[totals.length - 1];
  return Math.round((last / totals.length) * partySize);
}

/** Which stay the warm run marked as the default, or the first if it marked none. */
export function defaultStayIndex(stays: { isDefault?: boolean }[]): number {
  const i = stays.findIndex((s) => s.isDefault);
  return i === -1 ? 0 : i;
}

/* ------------------------------------------------------------------ travel */

function fuelLine(dest: Destination, partySize: PartySize): CostLine {
  const fuel = fuelRate();
  const { spec } = carQuoteFor(WINDOWS[0].id, carSizeFor(partySize));
  return {
    label: `Fuel, ${dest.drive.roundTripMiles} miles round trip`,
    provider: `${fuel.provider}, $${fuel.usdPerGallon.toFixed(2)} a gallon, at ${spec.mpg} mpg (EPA, ${spec.model.replace(' or similar', '')})`,
    amount: Math.round((dest.drive.roundTripMiles / spec.mpg) * fuel.usdPerGallon),
    unit: 'per-party',
    /* A sourced price times a guessed distance is a guess. The fuel rate is the AAA state
       average either way, but the line only claims that credibility once the mileage is real. */
    source: dest.drive.distanceSource === 'routed' ? fuel.source : 'authored',
    url: fuel.url,
    checkedOn: fuel.checkedOn,
    note:
      dest.drive.distanceSource === 'routed'
        ? 'The state average, over a routed distance.'
        : 'The state average, over an estimated distance.',
  };
}

interface TravelOption {
  id: 'drive' | 'transit';
  row: TripRow;
}

function driveOption(dest: Destination, window: TripWindow, partySize: PartySize): TravelOption {
  const line = fuelLine(dest, partySize);
  return {
    id: 'drive',
    row: {
      kind: 'travel',
      title: `Drive to ${dest.name}`,
      detail: [dest.drive.time, `${dest.drive.roundTripMiles} miles there and back`],
      lines: [line],
      perPersonTotal: perPerson(line, partySize, window.nights),
      available: true,
      source: line.source,
      checkedLabel: null,
      provenance: [provenance(line)],
      link: { href: line.url, label: 'AAA California average' },
      hoursEachWay: dest.drive.hoursEachWay,
      hoursNote: dest.drive.hoursNote,
    },
  };
}

function transitOption(
  dest: Destination,
  window: TripWindow,
  partySize: PartySize,
  now: Date,
): TravelOption | null {
  if (!dest.transit) return null;

  /* A flight has a real quote in the cache; a train does not, because SerpApi has no engine for
     one. So the same row is `quoted` for San Francisco and `seeded` for San Diego, and says so. */
  const exact = dest.airport ? getQuote(dest.slug, window.id, 'flights') : null;
  /* No fare for these dates (Google Flights returned nothing for LAX-LAS on 22 January): borrow
     the nearest weekend that has one, and call it an estimate with that quote's date. */
  const cached: Extract<QuoteEntry, { kind: 'flights' }> | null =
    exact ??
    (dest.airport ? (nearestEntry(windowsFor(dest.slug, 'flights'), window.id) as Extract<QuoteEntry, { kind: 'flights' }> | null) : null);
  const cheapest = cached?.flights[0] ?? null;

  const fare: CostLine =
    cached && cheapest
      ? {
          label: `Return flight, ${cached.originAirport} to ${cached.destinationAirport}`,
          provider: `${cheapest.airline}, via ${cached.provider}`,
          amount: cheapest.perPersonUsd,
          unit: 'per-person',
          source: exact ? 'api' : 'authored',
          url: googleFlightsUrl(cached.originAirport, cached.destinationAirport, window.outbound, window.return),
          checkedOn: cached.fetchedAt,
          note: exact ? cached.searchedFor : `The fare for ${labelFor(cached.window)}, not these dates`,
        }
      : dest.transit.fare;

  const lines = [fare, ...(dest.transit.local ? [dest.transit.local] : [])];

  return {
    id: 'transit',
    row: {
      kind: 'travel',
      title: dest.transit.label,
      detail: [
        `${formatHours(dest.transit.hoursEachWay)} each way, door to door`,
        dest.transit.local ? dest.transit.local.label : dest.transit.journeyTime,
      ],
      lines,
      perPersonTotal: lines.reduce((sum, l) => sum + perPerson(l, partySize, window.nights), 0),
      available: true,
      source: weakestSource(lines),
      checkedLabel: cached ? freshness(cached.fetchedAt, now).label : null,
      provenance: unique(lines.map(provenance)),
      link: dest.airport
        ? {
            href: googleFlightsUrl(ORIGIN.airport, dest.airport, window.outbound, window.return),
            label: `Google Flights, ${shortDay(window.outbound)} to ${shortDay(window.return)}`,
          }
        : { href: dest.transit.fare.url, label: hostLabel(dest.transit.fare.url) },
      hoursEachWay: dest.transit.hoursEachWay,
      hoursNote: dest.transit.hoursNote,
    },
  };
}

/* ------------------------------------------------------------------ car */

export function carRow(
  dest: Destination,
  window: TripWindow,
  partySize: PartySize,
  driver: Driver,
): TripRow {
  const rules = carRules();
  const days = window.nights + 1;
  const car = carQuoteFor(window.id, carSizeFor(partySize));
  const shared = {
    provider: car.window.provider,
    unit: 'per-party' as const,
    source: (car.exact ? 'operator' : 'authored') as PriceSource,
    url: car.window.url,
    checkedOn: car.window.checkedOn,
  };
  const rate: CostLine = {
    ...shared,
    label: `${car.spec.label} hire, ${days} days, ${car.spec.model}`,
    amount: car.price.total25,
    note: car.exact
      ? 'Friday 10:00 to Sunday 18:00, taxes and fees included'
      : `Quoted for ${labelFor(car.quotedFor)}, not these dates`,
  };
  const surcharge: CostLine = {
    ...shared,
    label: 'Under-25 surcharge',
    amount: Math.round((car.price.under25Total - car.price.total25) * 100) / 100,
    note: 'The difference between the same car quoted at 24 and at 25, tax included',
  };

  /* Short enough to sit on a row. The agency detail belongs in the car panel, not here. */
  const blockedReason = !driver.hasLicence
    ? 'No licence in the group'
    : driver.ageBand === 'under-21'
      ? `Agencies rent from ${rules.minimumAge}`
      : undefined;

  const canHire = driver.hasLicence && driver.ageBand !== null && driver.ageBand !== 'under-21';

  const lines: CostLine[] = [rate];
  /* The surcharge goes in the headline, not a footnote. It is the single cost other travel sites
     hide from exactly this cohort, and it is often larger than the saving they came for. */
  if (driver.ageBand === '21-24') lines.push(surcharge);
  if (dest.parkingPerNight) lines.push(dest.parkingPerNight);

  return {
    kind: 'car',
    title: canHire ? `Enterprise ${car.spec.label.toLowerCase()}, ${days} days` : 'No hire available',
    detail: canHire
      ? [
          car.spec.model,
          driver.ageBand === '21-24' ? `+${money(surcharge.amount)} under-25 surcharge` : '',
          dest.parkingPerNight ? `+${money(dest.parkingPerNight.amount)}/night parking` : '',
        ].filter(Boolean)
      : [],
    lines: canHire ? lines : [],
    perPersonTotal: canHire
      ? lines.reduce((sum, l) => sum + perPerson(l, partySize, window.nights), 0)
      : 0,
    available: canHire,
    blockedReason: canHire ? undefined : blockedReason,
    source: canHire ? weakestSource(lines) : 'operator',
    checkedLabel: null,
    link: {
      href: car.window.url,
      label: 'Enterprise, LAX',
      hint: `Opens without dates: pick up ${shortDay(window.outbound)} 10:00, return ${shortDay(window.return)} 18:00`,
    },
    provenance: canHire ? unique(lines.map(provenance)) : [],
  };
}

function unique(items: string[]): string[] {
  return [...new Set(items)];
}

function labelFor(windowId: string): string {
  return WINDOWS.find((w) => w.id === windowId)?.label ?? checkedDate(windowId);
}

function nearestEntry(entries: QuoteEntry[], windowId: string): QuoteEntry | null {
  let best: QuoteEntry | null = null;
  for (const e of entries) {
    if (!best || Math.abs(Date.parse(e.window) - Date.parse(windowId)) < Math.abs(Date.parse(best.window) - Date.parse(windowId))) best = e;
  }
  return best;
}

/* ------------------------------------------------------------------ choosing */

export interface TripChoices {
  travel?: 'drive' | 'transit' | null;
  /** Index into the warmed property list. Null means the cheapest. */
  stayIndex?: number | null;
}

/**
 * One comparable option on a row.
 *
 * `tradeoff` is the thing that actually decides it, and it differs by row: hours for travel, a
 * rating and a property type for a bed, the hire terms for a car. Price alone never settles any
 * of these, which is why the configurator shows both.
 */
export interface RowOption {
  id: string;
  title: string;
  tradeoff: string[];
  perPersonTotal: number;
  source: PriceSource;
  selected: boolean;
  bookingLink?: string;
  /** The facts a hotel is compared on. Only stay options carry them. */
  stay?: StayFacts;
}

export interface StayFacts {
  /** What the whole group pays for every room it needs, for every night. */
  groupTotal: number;
  /** One room, one night, as Google gave it. */
  nightlyPerRoom: number;
  rooms: number;
  nights: number;
  rating: number | null;
  reviews: number | null;
  taxesIncluded: boolean;
  /** The one the rule picks: cheapest rated 3.8 or better, else the best rated. */
  isDefault: boolean;
  type: string;
}

/**
 * The real alternatives for one row.
 *
 * Returns what exists and nothing more. Where a row has one option it says so by returning one,
 * and the interface shows an honest state rather than padding the row out to look like a choice.
 */
export function optionsFor(
  kind: TripRow['kind'],
  dest: Destination,
  window: TripWindow,
  partySize: PartySize,
  driver: Driver,
  choices: TripChoices = {},
  now = new Date(),
): RowOption[] {
  const quote = quoteTrip(dest, window, partySize, driver, choices, now);

  if (kind === 'travel') {
    const chosen = quote.rows[0];
    const options: RowOption[] = [];

    /* Travel and car move together: taking the train means no hire, so the comparable figure is
       the pair, not the fare on its own. */
    options.push({
      id: quote.alternative?.id === 'drive' ? 'transit' : 'drive',
      title: chosen.title,
      tradeoff: [
        chosen.hoursEachWay ? `${formatHours(chosen.hoursEachWay)} each way` : '',
        quote.rows[2].perPersonTotal > 0 ? 'Hire included' : 'No car needed',
      ].filter(Boolean),
      perPersonTotal: chosen.perPersonTotal + quote.rows[2].perPersonTotal,
      source: chosen.source,
      selected: true,
      bookingLink: chosen.bookingLink,
    });
    if (quote.alternative) {
      options.push({
        id: quote.alternative.id,
        title: quote.alternative.label,
        tradeoff: [
          `${formatHours(quote.alternative.hoursEachWay)} each way`,
          quote.alternative.car.perPersonTotal > 0 ? 'Hire included' : 'No car needed',
        ],
        perPersonTotal: quote.alternative.perPersonTotal,
        source: quote.alternative.travel.source,
        selected: false,
        bookingLink: quote.alternative.travel.bookingLink,
      });
    }
    return options;
  }

  if (kind === 'stay') {
    const cached = getQuote(dest.slug, window.id, 'stays');
    const priced = cached?.stays.filter((s) => s.totalRateUsd !== null) ?? [];
    const rooms = roomsFor(partySize);
    const chosenIndex = choices.stayIndex ?? defaultStayIndex(priced);

    if (priced.length === 0) {
      return [
        {
          id: 'seeded',
          title: quote.rows[1].title,
          tradeoff: quote.rows[1].detail.filter(Boolean),
          perPersonTotal: quote.rows[1].perPersonTotal,
          source: quote.rows[1].source,
          selected: true,
        },
      ];
    }

    const defaultIndex = defaultStayIndex(priced);
    return priced.slice(0, 5).map((property, i) => ({
      id: String(i),
      stay: {
        groupTotal: (property.totalRateUsd as number) * rooms,
        nightlyPerRoom: property.ratePerNightUsd ?? (property.totalRateUsd as number) / window.nights,
        rooms,
        nights: window.nights,
        rating: property.rating ?? null,
        reviews: property.reviews ?? null,
        taxesIncluded: property.taxesIncluded !== false,
        isDefault: i === defaultIndex,
        type: property.type,
      },
      title: property.name,
      tradeoff: [
        property.type,
        property.rating ? `Rated ${property.rating}` : '',
        `${rooms} ${rooms === 1 ? 'room' : 'rooms'}`,
      ].filter(Boolean),
      perPersonTotal: ((property.totalRateUsd as number) * rooms) / partySize,
      source: 'api' as const,
      selected: i === chosenIndex,
      bookingLink: property.link,
    }));
  }

  const car = quote.rows[2];
  if (!car.available || car.lines.length === 0) return [];
  return [
    {
      id: 'compact',
      title: car.title,
      tradeoff: car.detail.filter(Boolean),
      perPersonTotal: car.perPersonTotal,
      source: car.source,
      selected: true,
      bookingLink: car.lines[0]?.url,
    },
  ];
}

/* ------------------------------------------------------------------ the whole thing */

/** A complete way of doing the trip: how you get there, and what the car costs under it. */
export interface TravelChoice {
  id: 'drive' | 'transit';
  /** The full name, for a heading: "Fly LAX to SFO". */
  label: string;
  /**
   * The name as it reads mid-sentence: "flying", "the train", "driving".
   *
   * Not `label.toLowerCase()`, which turns "Fly LAX to SFO" into "fly lax to sfo" and makes the
   * airport codes look like a typo.
   */
  shortLabel: string;
  travel: TripRow;
  car: TripRow;
  /** Travel plus car, per person. The stay and the fees are the same either way. */
  perPersonTotal: number;
  hoursEachWay: number;
}

export interface TripQuote {
  destination: Destination;
  window: TripWindow;
  partySize: PartySize;
  driver: Driver;
  rooms: number;
  /** Travel, stay, car — in the order the build canvas shows them. Always three. */
  rows: [TripRow, TripRow, TripRow];
  fees: { lines: CostLine[]; perPersonTotal: number };
  /** Our estimate, and the only one on a fully checked trip. Counted in the total. */
  food: { line: CostLine; perPersonTotal: number };
  /** Every line in the total that is our estimate rather than a checked figure. */
  estimates: CostLine[];
  /** Null when this group cannot reach this destination at all. */
  perPersonTotal: number | null;
  partyTotal: number | null;
  /** The claim the whole total can make. */
  source: PriceSource;
  /** The other way in, when there is one. The build canvas offers it behind Change. */
  alternative: TravelChoice | null;
  /**
   * True when neither option wins on both money and time, so there is a real trade and the
   * person going should make it rather than us.
   */
  closeCall: boolean;
  /** What the numbers say, with the numbers in it. A question when it is a close call. */
  verdict: string;
  /** The researched editorial view, which the arithmetic does not always share. */
  writtenVerdict: string;
  reachable: boolean;
}

const SHORT_LABEL: Record<TransitRoute['mode'], string> = {
  plane: 'flying',
  train: 'the train',
  coach: 'the coach',
};

/** Sentence case for a label that has to start a clause. */
function opening(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The opposite, for a reason that has to follow a colon. Leaves acronyms alone. */
function continuing(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

function noCarRow(): TripRow {
  return {
    kind: 'car',
    title: 'No car needed',
    detail: [],
    lines: [],
    perPersonTotal: 0,
    available: true,
    source: 'operator',
    checkedLabel: null,
    provenance: [],
  };
}

export function quoteTrip(
  dest: Destination,
  window: TripWindow,
  partySize: PartySize,
  driver: Driver,
  /**
   * What the person has picked, where they have picked anything.
   *
   * A choice wins outright: if they have looked at the alternatives and decided, re-deciding for
   * them on the next render is the opposite of what choosing means. An unavailable option is
   * ignored, because it was never a choice.
   */
  choices: TripChoices = {},
  now = new Date(),
): TripQuote {
  const prefer = choices.travel ?? null;
  const rooms = roomsFor(partySize);
  const canHire = driver.hasLicence && driver.ageBand !== null && driver.ageBand !== 'under-21';

  const stay = stayRow(dest, window, partySize, choices.stayIndex ?? null, now);
  const feeLines = dest.fees.filter((f) => f.amount > 0);
  const fees = {
    lines: feeLines,
    perPersonTotal: feeLines.reduce((sum, l) => sum + perPerson(l, partySize, window.nights), 0),
  };

  const hire = carRow(dest, window, partySize, driver);
  const food = { line: foodLine(dest, window), perPersonTotal: 0 };
  food.perPersonTotal = perPerson(food.line, partySize, window.nights);

  /* Driving costs the fuel AND the vehicle, so the comparison counts both or it flatters the
     car. The hire and the parking are most of it, and the parking is the whole argument in
     San Francisco. */
  const driveRow = driveOption(dest, window, partySize).row;
  const drive: TravelChoice | null = canHire
    ? {
        id: 'drive',
        label: 'Driving',
        shortLabel: 'driving',
        travel: driveRow,
        car: hire,
        perPersonTotal: driveRow.perPersonTotal + hire.perPersonTotal,
        hoursEachWay: dest.drive.hoursEachWay,
      }
    : null;

  const transitOpt = transitOption(dest, window, partySize, now);
  const transit: TravelChoice | null =
    transitOpt && dest.transit
      ? {
          id: 'transit',
          label: dest.transit.label,
          shortLabel: SHORT_LABEL[dest.transit.mode],
          travel: transitOpt.row,
          car: noCarRow(),
          perPersonTotal: transitOpt.row.perPersonTotal,
          hoursEachWay: dest.transit.hoursEachWay,
        }
      : null;

  /* ---------------------------------------------------------------- the decision
   *
   * No price is put on an hour. Any figure for that would be invented, and this product does not
   * put invented numbers next to real ones — that is the whole of its claim.
   *
   * So: if one option is cheaper AND no slower, it wins outright and we say so plainly. If each
   * wins on one axis there is a genuine trade between money and a Friday afternoon, and the
   * person going is better placed to settle it than we are. Some people will spend six hours in
   * a car to save fifty dollars and some will not, and neither of them is wrong. We state both
   * sides and let them pick.
   *
   * The pre-filled default when it is close is the cheaper one, because cost is what this
   * product is for, and because Surface 3 must never open on an empty row.
   */
  let chosen: TravelChoice | null;
  let alternative: TravelChoice | null = null;
  let closeCall = false;

  if (drive && transit) {
    const driveCheaper = drive.perPersonTotal <= transit.perPersonTotal;
    const driveFaster = drive.hoursEachWay <= transit.hoursEachWay;
    closeCall = driveCheaper !== driveFaster;

    // A deliberate choice outranks the default, but never invents an option.
    const picked =
      prefer === 'drive' ? drive : prefer === 'transit' ? transit : driveCheaper ? drive : transit;
    chosen = picked;
    alternative = picked === drive ? transit : drive;
  } else {
    chosen = drive ?? transit;
  }

  const reachable = chosen !== null;

  const rows: [TripRow, TripRow, TripRow] = reachable
    ? [chosen!.travel, stay, chosen!.car]
    : [
        {
          kind: 'travel',
          title: 'No way in',
          detail: [],
          lines: [],
          perPersonTotal: 0,
          available: false,
          blockedReason: hire.blockedReason,
          source: 'operator',
          checkedLabel: null,
          provenance: [],
        },
        stay,
        hire,
      ];

  const perPersonTotal = reachable
    ? chosen!.perPersonTotal + stay.perPersonTotal + fees.perPersonTotal + food.perPersonTotal
    : null;
  const counted = [...rows.flatMap((r) => r.lines), ...fees.lines, food.line];

  return {
    destination: dest,
    window,
    partySize,
    driver,
    rooms,
    rows,
    fees,
    food,
    estimates: counted.filter((l) => l.source === 'authored'),
    perPersonTotal,
    partyTotal: perPersonTotal === null ? null : perPersonTotal * partySize,
    source: weakestSource([...rows.flatMap((r) => r.lines), ...fees.lines]),
    alternative,
    closeCall,
    verdict: buildVerdict(dest, chosen, alternative, closeCall, hire, partySize),
    writtenVerdict: dest.drive.verdict,
    reachable,
  };
}

function buildVerdict(
  dest: Destination,
  chosen: TravelChoice | null,
  alternative: TravelChoice | null,
  closeCall: boolean,
  hire: TripRow,
  partySize: PartySize,
): string {
  if (!chosen) {
    return `${dest.name} has no realistic way in without a car, and this group cannot hire one. ${hire.blockedReason ?? ''}`.trim();
  }

  if (!alternative) {
    return chosen.id === 'drive'
      ? dest.drive.verdict
      : `${chosen.label} is the way in: ${continuing(hire.blockedReason ?? '')}`;
  }

  const moneyGap = Math.abs(chosen.perPersonTotal - alternative.perPersonTotal);
  const hoursGap = Math.abs(chosen.hoursEachWay - alternative.hoursEachWay);

  if (closeCall) {
    return (
      `Your call. ${opening(chosen.shortLabel)} saves ${money(moneyGap)} a head; ` +
      `${alternative.shortLabel} saves ${formatHours(hoursGap)} each way, ` +
      `${formatHours(hoursGap * 2)} across the weekend.`
    );
  }

  if (moneyGap < 1) {
    return `${opening(chosen.shortLabel)} and ${alternative.shortLabel} cost about the same a head, and ${chosen.shortLabel} is ${formatHours(hoursGap)} shorter each way.`;
  }

  return hoursGap < 0.25
    ? `${opening(chosen.shortLabel)} is ${money(moneyGap)} a head cheaper split ${partySize} ways, and takes about as long. There is nothing to weigh up.`
    : `${opening(chosen.shortLabel)} is ${money(moneyGap)} a head cheaper split ${partySize} ways and ${formatHours(hoursGap)} shorter each way. There is nothing to weigh up.`;
}

/** `$1,240`. Whole dollars — this app never shows cents, and never shows a range. */
export { money };
