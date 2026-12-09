import type { HotelQuote } from './types';

/*
 * Shared by the warm script and the live pricing route, so a weekend priced on demand picks its
 * default and its alternatives by exactly the rule the pre-priced ones did.
 */


/** The rating the default has to clear. Below it, the cheapest room is usually cheap for a reason. */
const DEFAULT_MIN_RATING = 3.8;

/**
 * Three to five properties: the default first, then the next cheapest.
 *
 * The default is the cheapest one rated 3.8 or better on Google; if none clears that, the highest
 * rated. Totals are Google's all-in figure for the stay where it gives one. Where it gives only a
 * nightly all-in rate the total is that times the nights, which is still its figure. Where only a
 * pre-tax price exists the stay is kept but marked, so the interface can say so.
 */
export function pickStays(properties: HotelQuote[], nights: number) {
  const priced = properties
    .map((p) => {
      const allIn = p.totalRateUsd ?? (p.ratePerNightUsd !== null ? p.ratePerNightUsd * nights : null);
      const total = allIn ?? p.totalRateBeforeTaxUsd;
      if (total === null) return null;
      return {
        name: p.name,
        type: p.type,
        totalRateUsd: Math.round(total),
        ratePerNightUsd: Math.round(p.ratePerNightUsd ?? total / nights),
        taxesIncluded: allIn !== null,
        rating: p.rating,
        reviews: p.reviews,
        link: p.link,
        propertyToken: p.propertyToken,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .sort((a, b) => a.totalRateUsd - b.totalRateUsd);

  if (priced.length === 0) return [];
  const qualifying = priced.filter((p) => (p.rating ?? 0) >= DEFAULT_MIN_RATING);
  const best =
    qualifying[0] ?? [...priced].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
  const rest = priced.filter((p) => p !== best).slice(0, 4);
  return [{ ...best, isDefault: true }, ...rest.map((p) => ({ ...p, isDefault: false }))];
}
