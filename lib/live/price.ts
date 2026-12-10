import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { unstable_cache } from 'next/cache';
import { toQuote as flightQuote } from '@/lib/pricing/flights';
import { toQuote as hotelQuote } from '@/lib/pricing/hotels';
import { pickStays } from '@/lib/pricing/stays';
import type { FlightQuote, HotelQuote } from '@/lib/pricing/types';
import type { QuoteEntry } from '@/lib/cache/quotes';
import { DESTINATIONS_BY_SLUG, ORIGIN } from '@/lib/trip/catalogue';
import { windowFor } from '@/lib/trip/weekends';
import type { Destination } from '@/lib/trip/types';
import type { TripWindow } from '@/lib/trip/catalogue';

/**
 * Live prices for a weekend nobody pre-priced. The only code in the running app that spends
 * SerpApi quota, and it runs on the server only: the key is read from process.env here and never
 * crosses into a client bundle (`server-only` makes importing this from a client component a
 * build error rather than a leak).
 *
 * Three brakes, in the order they bite:
 *
 *   1. The cache. One entry per destination and weekend, kept 24 hours in Next's data cache,
 *      which survives across instances. Rooms are not in the key because they are not in the
 *      search: Google is asked for one room for two adults and the group's room count is ours to
 *      multiply, so every group size shares the one search.
 *   2. A per-visitor limit, five priced weekends an hour. In memory, so per server instance: on a
 *      hobby deployment that is one or two instances and "about five" is what it delivers.
 *   3. The floor. Before every search SerpApi's free account endpoint is asked how many remain,
 *      and the search is refused unless at least 30 would still be left afterwards. Thirty is
 *      the reserve kept for exactly this route.
 *
 * Brakes 2 and 3 live inside the cached function, so they run only on a miss. A cache hit costs
 * nothing and is never refused.
 */

export const FLOOR = 30;
export const PER_VISITOR_PER_HOUR = 5;
const DAY_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 15_000;

export type Refusal = 'paused' | 'limited' | 'failed';

export class LiveRefused extends Error {
  constructor(
    readonly reason: Refusal,
    message: string,
  ) {
    super(message);
  }
}

export interface LivePrices {
  stays: Extract<QuoteEntry, { kind: 'stays' }>;
  flights: Extract<QuoteEntry, { kind: 'flights' }> | null;
  /** Epoch ms the searches ran. Earlier than the request means it came from the cache. */
  pricedAt: number;
  /** SerpApi's own count after the last search, for the log line. */
  remainingAfter: number | null;
}

/* ------------------------------------------------------------------ the visitor */

const visitorScope = new AsyncLocalStorage<{ visitor: string }>();
const recent = new Map<string, number[]>();

function withinLimit(visitor: string, now = Date.now()): boolean {
  const hour = (recent.get(visitor) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  recent.set(visitor, hour);
  return hour.length < PER_VISITOR_PER_HOUR;
}

function record(visitor: string, now = Date.now()): void {
  recent.set(visitor, [...(recent.get(visitor) ?? []), now]);
}

/* ------------------------------------------------------------------ SerpApi */

/** Free, and authoritative. Null when it cannot be read, which is treated as a refusal. */
export async function searchesLeft(): Promise<number | null> {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`https://serpapi.com/account.json?api_key=${key}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { total_searches_left?: number };
    return typeof data.total_searches_left === 'number' ? data.total_searches_left : null;
  } catch {
    return null;
  }
}

/** One search, preceded by its own floor check, as the rule asks: before every live search. */
async function search(params: Record<string, string | number>): Promise<{ data: Record<string, unknown>; left: number }> {
  if (!process.env.SERPAPI_API_KEY) throw new LiveRefused('paused', 'No SerpApi key on this server.');
  const left = await searchesLeft();
  if (left === null) throw new LiveRefused('paused', 'SerpApi did not say how many searches remain.');
  if (left - 1 < FLOOR) throw new LiveRefused('paused', `Only ${left} searches left; the floor is ${FLOOR}.`);

  const url = new URL('https://serpapi.com/search.json');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  url.searchParams.set('api_key', process.env.SERPAPI_API_KEY as string);

  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.error === 'string') {
    throw new LiveRefused('failed', `SerpApi: ${typeof data.error === 'string' ? data.error : res.status}`);
  }
  return { data, left: left - 1 };
}

/* ------------------------------------------------------------------ the lookup */

async function priceNow(dest: Destination, window: TripWindow): Promise<LivePrices> {
  const scope = visitorScope.getStore();
  const visitor = scope?.visitor ?? 'unknown';
  if (!withinLimit(visitor)) {
    throw new LiveRefused('limited', `More than ${PER_VISITOR_PER_HOUR} live weekends in an hour.`);
  }
  record(visitor);

  const hotels = await search({
    engine: 'google_hotels',
    q: dest.hotelQuery,
    check_in_date: window.outbound,
    check_out_date: window.return,
    adults: 2,
    currency: 'USD',
    hl: 'en',
    gl: 'us',
  });
  const properties = [
    ...(Array.isArray(hotels.data.properties) ? hotels.data.properties : []),
  ]
    .map((p) => hotelQuote(p as Parameters<typeof hotelQuote>[0]))
    .filter((p): p is HotelQuote => p !== null);
  const stays = pickStays(properties, window.nights);
  if (stays.length === 0) throw new LiveRefused('failed', 'Google Hotels returned no priced rooms.');

  const fetchedAt = new Date().toISOString();
  let remainingAfter = hotels.left;

  let flights: LivePrices['flights'] = null;
  if (dest.airport) {
    try {
      const res = await search({
        engine: 'google_flights',
        departure_id: ORIGIN.airport,
        arrival_id: dest.airport,
        outbound_date: window.outbound,
        return_date: window.return,
        type: 1,
        adults: 1,
        currency: 'USD',
        hl: 'en',
        gl: 'us',
      });
      remainingAfter = res.left;
      const raw = [
        ...(Array.isArray(res.data.best_flights) ? res.data.best_flights : []),
        ...(Array.isArray(res.data.other_flights) ? res.data.other_flights : []),
      ];
      const quotes = raw
        .map((r) => flightQuote(r as Parameters<typeof flightQuote>[0], 1))
        .filter((q): q is FlightQuote => q !== null)
        .sort((a, b) => a.totalPriceUsd - b.totalPriceUsd)
        .slice(0, 3);
      if (quotes.length > 0) {
        flights = {
          kind: 'flights',
          key: `${dest.slug}:${window.id}:flights`,
          destination: dest.slug,
          window: window.id,
          provider: 'Google Flights',
          fetchedAt,
          searchedFor: `1 adult, return ${ORIGIN.airport}-${dest.airport}, ${window.label}`,
          originAirport: ORIGIN.airport,
          destinationAirport: dest.airport,
          outboundDate: window.outbound,
          returnDate: window.return,
          adults: 1,
          flights: quotes.map((f) => ({
            airline: f.legs[0]?.airline ?? 'Unknown airline',
            flightNumber: f.legs[0]?.flightNumber ?? '',
            stops: f.stops,
            durationMinutes: f.legs.reduce((sum, l) => sum + l.durationMinutes, 0),
            perPersonUsd: f.perPersonUsd,
          })),
        };
      }
    } catch (err) {
      /* No fare is not a failed weekend: the hotel answer stands, and the trip falls back to the
         nearest quoted fare, labelled an estimate. A paused floor is the exception — it should
         say so, not quietly half-price the trip. */
      if (err instanceof LiveRefused && err.reason === 'paused') throw err;
    }
  }

  return {
    stays: {
      kind: 'stays',
      key: `${dest.slug}:${window.id}:stays`,
      destination: dest.slug,
      window: window.id,
      provider: 'Google Hotels',
      fetchedAt,
      searchedFor: `1 room, 2 adults, ${window.nights} nights, ${window.label}`,
      query: dest.hotelQuery,
      checkInDate: window.outbound,
      checkOutDate: window.return,
      adultsPerRoom: 2,
      stays,
    },
    flights,
    pricedAt: Date.now(),
    remainingAfter,
  };
}

/*
 * The visitor is deliberately not an argument: unstable_cache keys on its arguments, and the
 * whole point is that every visitor shares one entry per destination and weekend. It reaches the
 * function through AsyncLocalStorage instead. A thrown refusal is not cached, so a weekend that
 * was paused today can still be priced tomorrow.
 */
const cachedPrice = unstable_cache(
  async (slug: string, windowId: string) => priceNow(DESTINATIONS_BY_SLUG[slug], windowFor(windowId)),
  ['live-price-v1'],
  { revalidate: DAY_SECONDS, tags: ['live-price'] },
);

export async function livePrices(
  dest: Destination,
  window: TripWindow,
  visitor: string,
): Promise<LivePrices & { fromCache: boolean }> {
  const started = Date.now();
  const result = await visitorScope.run({ visitor }, () => cachedPrice(dest.slug, window.id));
  return { ...result, fromCache: result.pricedAt < started };
}
