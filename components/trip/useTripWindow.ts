'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { addLiveEntries } from '@/lib/cache/quotes';
import { WINDOWS, type TripWindow } from '@/lib/trip/catalogue';
import { quoteTrip } from '@/lib/trip/quote';
import type { Destination, Driver, PartySize } from '@/lib/trip/types';
import {
  isPrePriced,
  nearestPrePriced,
  todayInLA,
  upcomingWindows,
  windowFor,
} from '@/lib/trip/weekends';

/* ------------------------------------------------------------------ the offered weekends */

const noSubscribe = () => () => {};
let offered: { day: string; list: TripWindow[] } | null = null;

function offeredSnapshot(): TripWindow[] {
  const day = todayInLA();
  if (!offered || offered.day !== day) offered = { day, list: upcomingWindows() };
  return offered.list;
}

/**
 * The next eight weekends. The server renders the pre-priced pair, because a static page is
 * built on a different day from the one it is read on; the browser swaps in today's list after
 * hydration rather than mismatching it.
 */
export function useUpcomingWindows(): TripWindow[] {
  return useSyncExternalStore(noSubscribe, offeredSnapshot, () => WINDOWS);
}

/* ------------------------------------------------------------------ live pricing */

type Outcome =
  | { status: 'loading' }
  | { status: 'ready'; fromCache: boolean }
  | { status: 'refused'; message: string; fallback: string };

/* One request per destination and weekend per visit. A store rather than component state, so a
   result survives navigating between the trip and its summary, and so the fetch can report back
   without setting state inside an effect. */
const outcomes = new Map<string, Outcome>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function settle(key: string, outcome: Outcome) {
  outcomes.set(key, outcome);
  for (const l of listeners) l();
}

function requestLive(slug: string, windowId: string, simulateFloor: boolean): void {
  const key = `${slug}:${windowId}`;
  if (outcomes.has(key)) return;
  settle(key, { status: 'loading' });

  const query = new URLSearchParams({ slug, w: windowId });
  if (simulateFloor) query.set('simulate', 'floor');

  fetch(`/api/price?${query}`)
    .then((res) => res.json())
    .then((body) => {
      if (body.status === 'ok') {
        addLiveEntries([body.stays, body.flights]);
        settle(key, { status: 'ready', fromCache: Boolean(body.fromCache) });
      } else {
        settle(key, {
          status: 'refused',
          message: body.message ?? 'Live prices are paused, showing the nearest checked weekend.',
          fallback: body.fallback ?? nearestPrePriced(windowId).id,
        });
      }
    })
    .catch(() =>
      settle(key, {
        status: 'refused',
        message: 'Live prices could not be reached, showing the nearest checked weekend.',
        fallback: nearestPrePriced(windowId).id,
      }),
    );
}

export interface ResolvedWindow {
  window: TripWindow;
  /** True while a live lookup is in flight. The page shows a loading state, not a guess. */
  loading: boolean;
  /** Why the weekend shown is not the one asked for, in a sentence. */
  notice: string | null;
  /** The figures for this weekend were fetched on demand rather than pre-priced. */
  live: boolean;
}

/**
 * The weekend a trip page should cost, and whether it is ready.
 *
 * No weekend chosen: the cheaper pre-priced one. A pre-priced weekend: that, at once. Any other:
 * a live lookup, and on refusal the nearest pre-priced weekend with the reason.
 */
export function useTripWindow(
  dest: Destination,
  windowId: string | null,
  partySize: PartySize,
  driver: Driver,
): ResolvedWindow {
  const isLive = windowId !== null && !isPrePriced(windowId);
  const key = isLive ? `${dest.slug}:${windowId}` : '';

  const outcome = useSyncExternalStore(
    subscribe,
    () => (key ? outcomes.get(key) : undefined),
    () => undefined,
  );

  useEffect(() => {
    if (!isLive || !windowId) return;
    const simulate = new URLSearchParams(globalThis.location?.search ?? '').get('simulateFloor') === '1';
    requestLive(dest.slug, windowId, simulate);
  }, [isLive, dest.slug, windowId]);

  const cheapest = useMemo(() => {
    const ranked = WINDOWS.map((w) => ({ w, q: quoteTrip(dest, w, partySize, driver) }))
      .filter(({ q }) => q.perPersonTotal !== null)
      .sort((a, b) => (a.q.perPersonTotal ?? 0) - (b.q.perPersonTotal ?? 0));
    return ranked[0]?.w ?? WINDOWS[0];
  }, [dest, partySize, driver]);

  if (windowId === null) return { window: cheapest, loading: false, notice: null, live: false };
  if (!isLive) return { window: windowFor(windowId), loading: false, notice: null, live: false };
  if (!outcome || outcome.status === 'loading') {
    return { window: windowFor(windowId), loading: true, notice: null, live: true };
  }
  if (outcome.status === 'refused') {
    return { window: windowFor(outcome.fallback), loading: false, notice: outcome.message, live: false };
  }
  return { window: windowFor(windowId), loading: false, notice: null, live: true };
}
