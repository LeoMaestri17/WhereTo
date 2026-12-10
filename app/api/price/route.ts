import { LiveRefused, livePrices } from '@/lib/live/price';
import { DESTINATIONS_BY_SLUG } from '@/lib/trip/catalogue';
import { isOfferedWindow, isPrePriced, nearestPrePriced, windowFor } from '@/lib/trip/weekends';

/**
 * GET /api/price?slug=joshua-tree&w=2026-12-18
 *
 * Prices one destination for one weekend that was not pre-priced. Answers with the stays (and
 * the fare, where there is a flight) in the same shape the committed cache uses, so the page
 * prices it with the same code. A refusal answers 200 with the nearest pre-priced weekend to fall
 * back to, because a refusal is an expected outcome the page has words for, not an error.
 *
 * `simulate=floor` makes this request behave as though the reserve had been reached. It can only
 * refuse, never spend, which is why it is safe to leave reachable: it exists so the paused state
 * can be shown without draining the account to get there.
 */

const MESSAGE = {
  paused: 'Live prices are paused, showing the nearest checked weekend.',
  limited: 'You have priced five weekends live in the last hour. Showing the nearest checked weekend.',
  failed: 'Google Hotels did not answer for that weekend. Showing the nearest checked weekend.',
} as const;

function visitorOf(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const dest = DESTINATIONS_BY_SLUG[params.get('slug') ?? ''];
  const windowId = params.get('w') ?? '';

  if (!dest || !/^\d{4}-\d{2}-\d{2}$/.test(windowId) || !isOfferedWindow(windowId)) {
    return Response.json({ status: 'bad_request' }, { status: 400 });
  }
  if (isPrePriced(windowId)) {
    return Response.json({ status: 'pre_priced' }, { status: 400 });
  }

  const window = windowFor(windowId);
  const fallback = nearestPrePriced(windowId).id;
  const refuse = (reason: keyof typeof MESSAGE, detail: string) => {
    console.log(`[live-price] refused ${reason} ${dest.slug} ${windowId}: ${detail}`);
    /* The detail never carries the key, only which brake bit, so a paused site can be diagnosed
       from the response alone. */
    return Response.json({ status: reason, message: MESSAGE[reason], fallback, detail });
  };

  if (params.get('simulate') === 'floor') return refuse('paused', 'simulated floor');

  try {
    const result = await livePrices(dest, window, visitorOf(request));
    console.log(
      `[live-price] ${result.fromCache ? 'cache hit' : 'searched'} ${dest.slug} ${windowId}` +
        (result.fromCache ? '' : `, ${result.remainingAfter} searches left`),
    );
    return Response.json({
      status: 'ok',
      fromCache: result.fromCache,
      pricedAt: new Date(result.pricedAt).toISOString(),
      stays: result.stays,
      flights: result.flights,
    });
  } catch (err) {
    if (err instanceof LiveRefused) return refuse(err.reason, err.message);
    return refuse('failed', err instanceof Error ? err.message : 'unknown');
  }
}
