import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { lagosToday, offsetDate, resolveDealSeeds } from '../src/seeds/dealSeeds.ts';
import { readSeededDeals, writeSeededDeals } from '../src/seeds/seedStorage.ts';
import { quoteHotelStay } from '../src/utils/hotelStayPricing.ts';
import { quotePackageDeal } from '../src/utils/packageDealPricing.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const admin = path.join(path.dirname(root), 'aeropoint-admin');
const customer = path.join(path.dirname(root), 'aeropoint-express');
const importFile = (...parts) => import(pathToFileURL(path.join(...parts)).href);
const fixed = '2030-12-29';
const seeds = resolveDealSeeds(fixed);

test('canonical copies resolve identically and referenced assets have identical bytes', async () => {
  for (const parts of [['src', 'seeds', 'dealSeeds.ts'], ['src', 'seeds', 'seedStorage.ts']]) {
    assert.deepEqual(await readFile(path.join(admin, ...parts)), await readFile(path.join(customer, ...parts)));
  }
  const [a, b] = await Promise.all([importFile(admin, 'src', 'seeds', 'dealSeeds.ts'), importFile(customer, 'src', 'seeds', 'dealSeeds.ts')]);
  assert.deepEqual(a.resolveDealSeeds(fixed), b.resolveDealSeeds(fixed));
  const refs = new Set([...seeds.airlines.map(deal => deal.image), ...seeds.hotels.flatMap(deal => deal.hotel.photos.map(photo => photo.src)), ...seeds.packages.flatMap(deal => deal.photos.map(photo => photo.src))]);
  for (const ref of refs) {
    assert.match(ref, /^\/images\/[^/]+$/);
    const hash = data => createHash('sha256').update(data).digest('hex');
    assert.equal(hash(await readFile(path.join(admin, 'public', ref.slice(1)))), hash(await readFile(path.join(customer, 'public', ref.slice(1)))));
  }
});

test('Lagos clock and offset recipes cross months and years', () => {
  assert.equal(lagosToday(new Date('2030-12-31T23:30:00Z')), '2031-01-01');
  assert.equal(offsetDate('2030-12-31', 1), '2031-01-01');
  assert.equal(offsetDate('2032-02-28', 1), '2032-02-29');
  assert.equal(offsetDate('2032-02-29', 1), '2032-03-01');
  assert.throws(() => offsetDate('2030-02-31', 1));
  assert.equal(seeds.airlines.length, 7);
  assert.equal(seeds.hotels.length, 10);
  assert.equal(seeds.packages.length, 8);
  assert.ok([...seeds.airlines, ...seeds.hotels, ...seeds.packages].every(deal => deal.isSeed));
  assert.equal(new Set([...seeds.airlines, ...seeds.hotels, ...seeds.packages].map(deal => deal.id)).size, 25);
});

test('saved IDs win without overwriting edits and deleted seeds stay deleted', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const original = seeds.hotels[0];
  const edit = { ...original, title: 'Edited title' };
  const user = { ...original, id: 'my-hotel', title: 'My hotel', isSeed: false };
  storage.setItem('test', JSON.stringify([edit, user]));
  const loaded = readSeededDeals(storage, 'test', seeds.hotels);
  assert.equal(loaded.find(deal => deal.id === original.id).title, 'Edited title');
  assert.equal(loaded.find(deal => deal.id === user.id).title, 'My hotel');
  assert.equal(loaded.filter(deal => deal.id === original.id).length, 1);
  writeSeededDeals(storage, 'test', seeds.hotels, loaded.filter(deal => deal.id !== seeds.hotels[1].id));
  const next = readSeededDeals(storage, 'test', resolveDealSeeds(offsetDate(fixed, 1)).hotels);
  assert.equal(next.find(deal => deal.id === original.id).title, 'Edited title');
  assert.ok(!next.some(deal => deal.id === seeds.hotels[1].id));
  assert.equal(next.find(deal => deal.id === seeds.hotels[2].id).salesStartDate, offsetDate(fixed, 1));
});

test('all hotel seeds validate and quote, with last-night schedule bounds', async () => {
  const { getMissingHotelDealDetails } = await importFile(admin, 'src', 'services', 'hotelDealsService.ts');
  for (const deal of seeds.hotels) {
    assert.deepEqual(getMissingHotelDealDetails(deal), [], deal.id);
    const quote = quoteHotelStay({ ...deal, status: 'Active' }, 'standard', offsetDate(fixed, 2), 3, 2, 0, 'room-only', 1, fixed);
    assert.ok(!('error' in quote), deal.id);
    const boundary = { ...deal, status: 'Active', stayRules: { ...deal.stayRules, validCheckInEndDate: offsetDate(fixed, 365) } };
    assert.ok(!('error' in quoteHotelStay(boundary, 'standard', offsetDate(fixed, 365), 1, 2, 0, 'room-only', 1, fixed)));
    assert.equal(quoteHotelStay(boundary, 'standard', offsetDate(fixed, 365), 2, 2, 0, 'room-only', 1, fixed).reason.code, 'no_rooms');
  }
});

test('package seeds validate, enforce Saturday, cutoff, blackout and early bird', async () => {
  const { packageDealIssues } = await importFile(admin, 'src', 'services', 'packageDealsService.ts');
  for (const deal of seeds.packages) {
    assert.deepEqual(packageDealIssues(deal), { missing: [], invalid: [] }, deal.id);
    const saturday = Array.from({ length: 7 }, (_, i) => offsetDate(deal.schedule.dateRangeStart, i)).find(date => new Date(`${date}T00:00:00Z`).getUTCDay() === 6);
    const group = [{ sharing: 'twin', adults: 2, childrenAges: [] }];
    const quote = bookingDate => quotePackageDeal({ ...deal, status: 'Active' }, { departureDate: saturday, bookingDate, rooms: group });
    const early = quote(fixed);
    const regular = quote(offsetDate(fixed, 31));
    assert.ok(!('error' in early), deal.id);
    assert.ok(!('error' in regular), deal.id);
    assert.ok(early.total < regular.total, deal.id);
    assert.equal(quote(offsetDate(saturday, -6)).reason.code, 'booking_cutoff');
    assert.equal(quotePackageDeal({ ...deal, status: 'Active' }, { departureDate: offsetDate(saturday, 1), bookingDate: fixed, rooms: group }).reason.code, 'departure_weekdays');
    assert.equal(quotePackageDeal({ ...deal, status: 'Active' }, { departureDate: deal.schedule.exceptions[0].date, bookingDate: fixed, rooms: group }).reason.code, 'closed');
  }
});

test('airline seeds satisfy activation and return journeys over the rolling clock', async () => {
  const { getMissingDealDetails, calculateJourneyMetrics } = await importFile(admin, 'src', 'services', 'airlineDealsService.ts');
  // The customer suite exercises its adapter with its own dependencies.
  const adapter = root === customer ? await importFile(customer, 'src', 'utils', 'dealFlightAdapter.ts') : undefined;
  for (const offset of [0, 30, 90]) {
    const today = offsetDate(fixed, offset);
    const airlines = resolveDealSeeds(today).airlines;
    for (const deal of airlines.filter(item => item.status === 'Active')) assert.deepEqual(getMissingDealDetails(deal), [], deal.id);
    for (const id of ['deal-lagos-london', 'deal-abuja-dubai']) {
      const deal = airlines.find(item => item.id === id);
      const departureDate = offsetDate(today, 10);
      const returnDate = offsetDate(departureDate, 7);
      const segment = deal.outboundJourney.segments[0];
      const criteria = { origin: segment.origin, destination: segment.destination, departureDate, returnDate, tripType: 'Return', passengerCount: 1, today };
      if (adapter) assert.equal(adapter.adaptDealsToSearchResults([deal], criteria).length, 1, id);
      const outbound = calculateJourneyMetrics(deal.outboundJourney, departureDate);
      const inbound = calculateJourneyMetrics(deal.returnJourney, returnDate);
      const expected = id === 'deal-abuja-dubai' ? [445, 480] : offset === 90 ? [375, 420] : [435, 360];
      assert.deepEqual([outbound.totalMinutes, inbound.totalMinutes], expected, id);
    }
    const direct = airlines.find(deal => deal.id === 'deal-london-direct-1');
    const returned = airlines.find(deal => deal.id === 'deal-lagos-london');
    assert.ok(direct.schedule.defaultAdultPrice < returned.schedule.defaultAdultPrice);
    assert.ok(airlines.every(deal => !deal.id.includes('demo')));
    if (adapter) assert.equal(adapter.adaptDealsToSearchResults(airlines.filter(deal => deal.status !== 'Active'), { origin: 'LOS', destination: 'ACC', departureDate: offsetDate(today, 10), returnDate: '', tripType: 'One-way', passengerCount: 1, today }).length, 0);
  }
});

test('customer data exports never expose inactive seeds', async () => {
  for (const [file, name] of [['hotelDeals.ts', 'sampleHotelDeals'], ['packageDeals.ts', 'samplePackageDeals'], ['airlineDeals.ts', 'sampleAirlineDeals']]) {
    const data = await importFile(customer, 'src', 'data', file);
    assert.ok(data[name].length > 0);
    assert.ok(data[name].every(deal => deal.status === 'Active'));
  }
});

test('existing public fixture IDs still resolve, including legacy airline aliases', async () => {
  const { sampleHotelDeals } = await importFile(customer, 'src', 'data', 'hotelDeals.ts');
  const { samplePackageDeals } = await importFile(customer, 'src', 'data', 'packageDeals.ts');
  const { findAirlineDeal } = await importFile(customer, 'src', 'data', 'airlineDeals.ts');
  const { defaultTourPackages } = await importFile(customer, 'src', 'data', 'packages.ts');
  assert.ok(sampleHotelDeals.find(deal => deal.id === 'hotel-london'));
  assert.ok(samplePackageDeals.find(deal => deal.id === 'package-zanzibar'));
  for (const [legacy, current] of [['deal-demo-1', 'deal-london-direct-1'], ['deal-demo-2', 'deal-london-paris-2'], ['deal-demo-3', 'deal-london-return-3']]) {
    assert.equal(findAirlineDeal(legacy)?.id, current);
    assert.equal(findAirlineDeal(current)?.id, current);
  }
  const slugs = ['premium-umrah', 'zanzibar-white-sands', 'maldives-overwater-retreat', 'dubai-luxury-escape', 'paris-romantic-getaway', 'bali-tropics', 'footsteps-of-christ', 'holy-city-discovery', 'al-firdaus-royal', 'ramadan-laylatul-qadr', 'maqam-elite', 'al-aqsa-umrah', 'zamzam-family-harmony', 'al-safa-premium', 'noor-essential-path', 'mina-spiritual-explorer'];
  for (const slug of slugs) assert.ok(defaultTourPackages.find(tour => tour.slug === slug), slug);
});
