import { DEFAULT_BRIEF } from './brief';
import { WINDOWS } from './catalogue';
import { quoteTrip } from './quote';
import type { Destination } from './types';

/**
 * The one number a destination is introduced by, outside the app: in a search result, a page
 * title, a share preview. It is the figure a visitor sees on arrival — the default group of
 * four with a driver aged 21 to 24, on the cheaper of the two checked weekends — so a link never
 * promises a price the page then fails to show.
 */
export function headline(dest: Destination) {
  const { partySize, driver } = DEFAULT_BRIEF;
  const best = WINDOWS.map((w) => quoteTrip(dest, w, partySize, driver))
    .filter((q) => q.perPersonTotal !== null)
    .sort((a, b) => (a.perPersonTotal as number) - (b.perPersonTotal as number))[0];
  return {
    partySize,
    perPerson: best ? Math.round(best.perPersonTotal as number) : null,
    window: best?.window ?? WINDOWS[0],
  };
}

/** "Weekend in Joshua Tree from Los Angeles for 4: $376 each, all in". */
export function headlineTitle(dest: Destination): string {
  const h = headline(dest);
  return h.perPerson === null
    ? `Weekend in ${dest.name} from Los Angeles`
    : `Weekend in ${dest.name} from Los Angeles for ${h.partySize}: $${h.perPerson} each, all in`;
}

export function headlineDescription(dest: Destination): string {
  const h = headline(dest);
  return `${dest.hook} Travel, beds, the car, fuel, entry and food for ${h.partySize}, priced for ${h.window.label} and split per head.`;
}
