/**
 * The quote, for every group size the app offers (1 to 6).
 *
 * Every expected figure is worked out here from the stored inputs — the Enterprise quotes in
 * data/cars.json, the AAA rate, the nps.gov fees, the Google Hotels stays — rather than copied
 * from the output, so a test can only pass if the arithmetic is right. Free and offline: it reads
 * the committed cache and spends nothing.
 *
 *   npm test
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { CARS, DESTINATIONS_BY_SLUG, WINDOWS, carSizeFor, fuelRate } from '../lib/trip/catalogue';
import { getQuote } from '../lib/cache/quotes';
import { windowFor } from '../lib/trip/weekends';
import { defaultStayIndex, quoteTrip, roomsFor } from '../lib/trip/quote';
import { PARTY_SIZES, type Driver, type PartySize } from '../lib/trip/types';

const YOUNG: Driver = { hasLicence: true, ageBand: '21-24' };
const OLDER: Driver = { hasLicence: true, ageBand: '25-plus' };
const NOBODY: Driver = { hasLicence: false, ageBand: null };
const UNDER_21: Driver = { hasLicence: true, ageBand: 'under-21' };

const JAN22 = WINDOWS.find((w) => w.id === '2027-01-22')!;
const joshua = DESTINATIONS_BY_SLUG['joshua-tree'];
const zion = DESTINATIONS_BY_SLUG['zion'];
const sf = DESTINATIONS_BY_SLUG['san-francisco'];

/** Cents are where a wrong divisor hides, so compare to the cent rather than to the dollar. */
function near(actual: number | null, expected: number, what: string) {
  assert.ok(actual !== null, `${what}: got null`);
  assert.ok(Math.abs(actual - expected) < 0.01, `${what}: expected ${expected.toFixed(2)}, got ${actual.toFixed(2)}`);
}

const expectedRooms: Record<PartySize, number> = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3 };
const expectedCar: Record<PartySize, string> = {
  1: 'economy', 2: 'economy', 3: 'economy', 4: 'economy', 5: 'suv', 6: 'minivan',
};

describe('rooms and car size', () => {
  for (const n of PARTY_SIZES) {
    test(`${n} ${n === 1 ? 'person' : 'people'}: ${expectedRooms[n]} rooms, ${expectedCar[n]}`, () => {
      assert.equal(roomsFor(n), expectedRooms[n]);
      assert.equal(carSizeFor(n), expectedCar[n]);
      // A car the group does not fit in is not a car for the group.
      assert.ok(CARS.sizes[carSizeFor(n)].seats >= n, `${carSizeFor(n)} seats ${n}`);
      assert.equal(quoteTrip(joshua, JAN22, n, OLDER).rooms, expectedRooms[n]);
    });
  }
});

describe('Joshua Tree, 22-24 January, every line split correctly', () => {
  const quoted = CARS.quotes['2027-01-22'];
  const fuel = fuelRate();
  const stays = getQuote('joshua-tree', '2027-01-22', 'stays');
  assert.ok(stays && stays.kind === 'stays');
  const stay = stays.stays[defaultStayIndex(stays.stays)];

  for (const n of PARTY_SIZES) {
    for (const driver of [OLDER, YOUNG]) {
      const age = driver === YOUNG ? '21-24' : '25+';
      test(`${n} people, driver ${age}`, () => {
        const q = quoteTrip(joshua, JAN22, n, driver);
        const [travel, beds, car] = q.rows;
        const size = carSizeFor(n);
        const price = quoted[size];

        // Hire: the whole car, split. The surcharge is its own line, and only for 21-24.
        const hire = driver === YOUNG ? price.under25Total : price.total25;
        near(car.perPersonTotal, hire / n, 'car each');
        const surcharge = car.lines.find((l) => l.label === 'Under-25 surcharge');
        if (driver === YOUNG) {
          assert.ok(surcharge, 'surcharge line present');
          near(surcharge.amount, price.under25Total - price.total25, 'surcharge');
        } else {
          assert.equal(surcharge, undefined, 'no surcharge at 25');
        }

        // Fuel: the bigger the car, the more fuel, and one tank shared by everyone in it.
        const mpg = CARS.sizes[size].mpg;
        const fuelTotal = Math.round((joshua.drive.roundTripMiles / mpg) * fuel.usdPerGallon);
        assert.equal(travel.lines[0].amount, fuelTotal);
        near(travel.perPersonTotal, fuelTotal / n, 'fuel each');

        // Beds: one room per two people, every room paid for, split across everyone.
        near(beds.perPersonTotal, ((stay.totalRateUsd as number) * roomsFor(n)) / n, 'beds each');

        // Park: one vehicle pass, split.
        near(q.fees.perPersonTotal, 30 / n, 'park each');

        // Food: per head, so the group size does not change it.
        near(q.food.perPersonTotal, 40 * 3, 'food each');

        // The total is exactly the parts, and the group total is exactly the share times n.
        near(
          q.perPersonTotal,
          travel.perPersonTotal + beds.perPersonTotal + car.perPersonTotal + q.fees.perPersonTotal + q.food.perPersonTotal,
          'total each',
        );
        near(q.partyTotal, (q.perPersonTotal as number) * n, 'group total');
      });
    }
  }
});

describe('Zion: a vehicle pass is split, a per-person surcharge is not', () => {
  for (const n of PARTY_SIZES) {
    test(`${n} people`, () => {
      const q = quoteTrip(zion, JAN22, n, OLDER);
      near(q.fees.perPersonTotal, 35 / n + 100, 'Zion fees each');
    });
  }
});

describe('nobody can hire', () => {
  for (const n of PARTY_SIZES) {
    test(`${n} people, no licence: Joshua Tree says so instead of pricing a car`, () => {
      const q = quoteTrip(joshua, JAN22, n, NOBODY);
      assert.equal(q.reachable, false);
      assert.equal(q.perPersonTotal, null);
      assert.equal(q.rows[2].available, false);
      assert.equal(q.rows[2].blockedReason, 'No licence in the group');
      assert.equal(q.rows[2].lines.length, 0);
    });

    test(`${n} people, driver under 21: same, with the agency's age`, () => {
      const q = quoteTrip(joshua, JAN22, n, UNDER_21);
      assert.equal(q.perPersonTotal, null);
      assert.match(q.rows[2].blockedReason ?? '', /Agencies rent from 21/);
    });

    test(`${n} people, no licence: San Francisco flies and charges no car or fuel`, () => {
      const q = quoteTrip(sf, JAN22, n, NOBODY);
      assert.equal(q.reachable, true);
      assert.equal(q.rows[0].kind, 'travel');
      assert.match(q.rows[0].title, /Fly/);
      assert.equal(q.rows[2].perPersonTotal, 0);
      assert.equal(q.rows[2].lines.length, 0);
      assert.equal(q.alternative, null, 'driving is not offered to a group that cannot drive');
      near(q.food.perPersonTotal, 60 * 3, 'San Francisco food each');
    });
  }
});

describe('a weekend nobody quoted', () => {
  const dec18 = windowFor('2026-12-18');

  for (const n of PARTY_SIZES) {
    test(`${n} people: the car borrows the nearest Enterprise quote and says it is an estimate`, () => {
      const q = quoteTrip(joshua, dec18, n, YOUNG);
      const car = q.rows[2];
      const price = CARS.quotes['2027-01-22'][carSizeFor(n)];
      near(car.perPersonTotal, price.under25Total / n, 'borrowed car each');
      assert.ok(car.lines.every((l) => l.source === 'authored'), 'labelled as our estimate');
      assert.match(car.lines[0].note ?? '', /Quoted for 22-24 January, not these dates/);
      assert.equal(car.lines[0].checkedOn, CARS.quotes['2027-01-22'].checkedOn);
    });

    test(`${n} people: beds without a Google answer never get cheaper as the group grows`, () => {
      // No stays entry for 18 December in the committed cache, so this is the hand-collected path.
      const each = (m: PartySize) => (quoteTrip(joshua, dec18, m, OLDER).rows[1].perPersonTotal) * m;
      if (n > 1) assert.ok(each(n) >= each((n - 1) as PartySize), `${n} people pay at least what ${n - 1} do`);
      if (n === 6) assert.ok(each(6) > each(5), 'a sixth person is not free');
    });
  }

  test('Las Vegas, 22 January: no fare came back, so the 29 January fare stands in, labelled', () => {
    const vegas = DESTINATIONS_BY_SLUG['las-vegas'];
    const q = quoteTrip(vegas, JAN22, 4, NOBODY);
    const fare = q.rows[0].lines[0];
    assert.equal(fare.source, 'authored');
    assert.match(fare.note ?? '', /29-31 January, not these dates/);
  });
});
