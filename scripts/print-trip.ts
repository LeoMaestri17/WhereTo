/**
 * Prints one trip's every line, with its source and check date. Offline and free.
 *
 *   npx tsx scripts/print-trip.ts joshua-tree 4 21-24
 */
import { DESTINATIONS_BY_SLUG, WINDOWS } from '../lib/trip/catalogue';
import { money, perPerson, provenance, quoteTrip } from '../lib/trip/quote';
import type { AgeBand, PartySize } from '../lib/trip/types';

const [slug = 'joshua-tree', n = '4', age = '21-24'] = process.argv.slice(2);
const dest = DESTINATIONS_BY_SLUG[slug];
const party = Number(n) as PartySize;
const driver = age === 'none' ? { hasLicence: false, ageBand: null } : { hasLicence: true, ageBand: age as AgeBand };

const ranked = WINDOWS.map((w) => ({ w, q: quoteTrip(dest, w, party, driver) })).sort(
  (a, b) => (a.q.perPersonTotal ?? Infinity) - (b.q.perPersonTotal ?? Infinity),
);
for (const { w, q } of ranked) console.log(`${w.label}: ${money(q.perPersonTotal ?? 0)} a head`);
const { w, q } = ranked[0];
console.log(`\n${dest.name}, ${w.label}, ${party} people, driver ${age}, ${q.rooms} rooms\n`);
const rows: [string, number, string][] = [];
for (const row of q.rows) for (const l of row.lines) rows.push([l.label, perPerson(l, party, w.nights, q.rooms), provenance(l)]);
for (const l of [...q.fees.lines, q.food.line]) rows.push([l.label, perPerson(l, party, w.nights), provenance(l)]);
for (const [label, each, src] of rows) console.log(`${money(each).padStart(6)}  ${label}\n        ${src}`);
console.log(`\n${money(q.perPersonTotal ?? 0)} a head, ${money(q.partyTotal ?? 0)} for the group`);
console.log(`estimates: ${q.estimates.map((l) => l.label).join(', ') || 'none'}`);
