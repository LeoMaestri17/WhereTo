# Wandertab: changes since the midterm

Live site: **https://whereto-iota.vercel.app** (wandertab.app is registered but has no DNS yet; see
the end of this file). Midterm baseline: commit `bbc3280`. Final: `f2b4d51` and this file.

The midterm feedback was that prices were estimates or generic supplier links, so the "all in"
promise needed clearer edges. Everything below answers that: one complete trip with dated,
specific sources; estimates and exclusions labelled on screen; party sizes tested; and prices that
hold up on dates and group sizes nobody planned for.

## Before and after

| | Midterm (`bbc3280`) | Now |
|---|---|---|
| Name | WhereTo, written into the wordmark, titles and share text separately | Wandertab, from one value in `lib/site.ts` |
| Weekends | 6-8, 13-15, 20-22 November and 4-6 December, all in the past by the time of grading | The next 8 weekends, counted from today in Los Angeles. 22-24 and 29-31 January are pre-priced; the other six are priced live on request |
| Hotel prices | None quoted. Every bed was a hand-collected group total (Joshua Tree, 4 people: $190 for the weekend) | Google Hotels through SerpApi, 1 room for 2 adults, taxes and fees included, for all 20 destinations on both weekends. 3 to 5 properties each, with rating, reviews, nightly rate, link and fetch time |
| Default hotel | Not applicable | The cheapest rated 3.8 or higher on Google; failing that, the highest rated |
| Flights | None quoted | Google Flights round trips from LAX for every flying destination, both weekends |
| Car hire | One hand-entered rate, $52 a day, plus "approximately $25 a day" for under-25s, the same on every date | Six real Enterprise LAX quotes (economy, standard SUV, minivan, on both weekends), Friday 10:00 to Sunday 18:00, each quoted at 25+ and at 24 so the surcharge is the exact difference |
| Car size | One compact for any group | Economy for 1 to 4, SUV for 5, minivan for 6 |
| Fuel | $6.02 a gallon at an assumed 30 mpg, checked 16 September | AAA California average, $5.26, checked 9 December, at the EPA mpg of the car actually hired (39, 27 or 22) |
| Park fees | Checked 16 September | Re-read on nps.gov on 9 December; vehicle passes split per person |
| Food | Not counted | A labelled estimate per person per day for 3 days: $40 small places, $50 default, $60 expensive |
| Exclusions | Not stated | Under every total: "Not included: activities and tickets, tolls, hotel parking, drinks, souvenirs." |
| Labels | "Live price", "Published rate", "Our estimate", though nothing on screen was live | Every line says Provider quote, Operator figure or Our estimate, with provider and date, e.g. "Provider quote · Google Hotels · checked 9 Dec 2026" |
| Party size | 1 to 5 | 1 to 6, with 55 tests covering every size |
| Hotel choice | A developer chip reading `npm run warm` | Up to five cards compared on group price, nightly rate, rating and reviews; picking one updates the running total on the spot |
| Links | "Check prices" to company home pages | The hotel's own page; a Google Flights search with route and both dates; Enterprise's LAX branch; the park's fees page. Where a site cannot take dates in a link, the row says what to enter |
| Sharing | Generic title, no image | A share image per trip ("$376 each with 4"), a title per destination, sitemap.xml and robots.txt |
| Joshua Tree, 4 people, driver 21-24 | **$127.25 a head**, identical on all four weekends because nothing in it depended on the date | **$376.12 a head** on 22-24 January ($395 on 29-31 January) |

The jump in that last row is the point of the work. The midterm figure was low mostly because
the beds were a hand-collected guess: $190 for two rooms for two nights. Google's real price for
the default hotel is $576.

## How live pricing behaves

A weekend that was not pre-priced is priced on the server through `/api/price`. The SerpApi key
never reaches the browser; `server-only` makes importing that module from client code a build
error. Three brakes:

1. **Cache.** One entry per destination and weekend, kept 24 hours in Next's data cache. Room count
   is not in the key because the search is always 1 room for 2 adults, so every group size shares
   one search. Shown on the live site: two repeat requests for 25-27 December came back
   `fromCache: true` with the original timestamp, and the account count stayed at 204.
2. **Rate limit.** Five live weekends per visitor per hour.
3. **Floor.** Before every search, SerpApi's free account endpoint is asked how many remain. The
   search is refused unless 30 would still be left afterwards. A refusal shows "Live prices are
   paused, showing the nearest checked weekend." and costs the nearest pre-priced weekend instead.
   To see it without draining the account, add `?simulateFloor=1` to a trip URL.

A weekend with no car quote uses the nearest quoted weekend's figure for the same car size,
labelled "Our estimate" with that quote's date.

## SerpApi

**203 searches left** of 250 for the month (47 used), read from the account endpoint on
10 December 2026. The plan renews on 4 January 2027.

- 44: the pre-pricing run. Hotels for 20 destinations on 2 weekends, plus flights. One flight search,
  LAX to LAS on 22 January, returned no results and was still charged; that weekend uses the
  29 January fare, labelled as an estimate.
- 3: live pricing tests. Joshua Tree 18-20 December from the local server, 25-27 December from
  the live site, and 8-10 January from the live site when the hotel picker opened on it.

## The final Joshua Tree breakdown

22-24 January 2027, 4 people, driver aged 21-24, 2 rooms, 2 nights. The cheaper of the two checked
weekends.

| Line | Group cost | Each | Source | Provider | Checked | Link |
|---|---|---|---|---|---|---|
| Fuel, 290 miles round trip | $39 | $9.75 | Operator figure | AAA California average, regular, $5.26 a gallon, at 39 mpg (EPA, Mitsubishi Mirage) | 9 Dec 2026 | https://gasprices.aaa.com/?state=CA |
| Holiday Inn Express & Suites Twentynine Palms, 2 nights | $288 a room, $576 for 2 rooms | $144.00 | Provider quote | Google Hotels, via SerpApi; rated 4.3 from 715 reviews; taxes and fees included | 9 Dec 2026 | https://www.ihg.com/holidayinnexpress/hotels/us/en/twentynine-palms/tnpma/hoteldetail |
| Economy hire, 3 days, Mitsubishi Mirage or similar | $287.59 | $71.90 | Operator figure | Enterprise, LAX, Fri 10:00 to Sun 18:00, taxes and fees included | 9 Dec 2026 | https://www.enterprise.com/en/car-rental-locations/us/ca/los-angeles-international-airport-320l.html |
| Under-25 surcharge | $91.89 | $22.97 | Operator figure | Enterprise, LAX: the same car quoted at 24 ($379.48) minus at 25 ($287.59) | 9 Dec 2026 | as above |
| Park entrance | $30 per vehicle | $7.50 | Operator figure | Joshua Tree National Park, nps.gov | 9 Dec 2026 | https://www.nps.gov/jotr/planyourvisit/fees.htm |
| Food, 3 days at $40 a day | $480 | $120.00 | **Our estimate** | Wandertab, small-town rate | 9 Dec 2026 | none |
| **Total** | **$1,504.48** | **$376.12** | | | | |

Every figure except food was checked on 9 December 2026. Not included: activities and tickets,
tolls, hotel parking, drinks, souvenirs.

The same trip at other sizes, from the tests: at 6 people it is $363 a head (3 rooms, a
7-seat minivan at $82 each, the park pass at $5 each); with a driver aged 25 or over it is $353.

## Verification

Run on 10 December 2026 at `f2b4d51`:

```
npm run typecheck    clean
npm run lint         clean
npm test             55 passed, 0 failed
npm run probe:budget 31 passed, 0 failed
npm run probe:trip   296 passed, 0 failed
npm run build        compiled; 20 trip pages, 20 summaries, 20 share images, sitemap, robots
```

`npm run check` runs all six and was green before every commit.

Live-site screenshots, in `docs/final/`:

1. `1-board.jpg`: the board, 20 places from $278 to $473 a head
2. `2-joshua-tree-4.jpg`: Joshua Tree at 4, $376 a head
3. `3-hotel-picker.jpg`: the hotel picker, five places, default selected
4. `4-joshua-tree-6.jpg`: Joshua Tree at 6, $363 a head, 3 rooms, minivan
5. `5-live-weekend.jpg`: 25-27 December, priced live, "priced live for these dates"
6. `6-summary.jpg`: the summary with its specific links and date hints
7. `7-share-image.png`: the share image served at `/trip/joshua-tree/opengraph-image`

## Known limits

- **Domain.** wandertab.app has no DNS. Canonical links, the sitemap and share images use
  `https://whereto-iota.vercel.app`, set once in `SITE.url` in `lib/site.ts`. Change that line
  when the domain points at Vercel.
- **Dates in links.** Enterprise's booking form and the hotels' own pages ignore dates in a URL,
  so those rows state what to enter. Google Flights takes route and dates from the link.
- **Trains.** San Diego, Santa Barbara, Ventura and Pismo Beach fares are hand-collected Pacific
  Surfliner figures, labelled as estimates, because SerpApi has no rail engine.
- **Food** is an estimate and says so wherever it appears.
- **Share image type** uses the renderer's default font, so the bold weight shows as regular.
- **Keys.** The SerpApi and Anthropic keys have both been pasted into a chat log. Rotate them after
  grading and update both `.env.local` and the Vercel environment variables.
- **Trip page links.** A shared summary link carries its weekend, group and driver; a link to the
  trip page itself opens on the visitor's own settings.
