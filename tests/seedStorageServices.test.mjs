import test from 'node:test';
import assert from 'node:assert/strict';
import { dealSeeds, offsetDate, resolveDealSeeds } from '../src/seeds/dealSeeds.ts';
import { readSeededDeals } from '../src/seeds/seedStorage.ts';
import { getAirlineDeals, updateAirlineDeal, duplicateAirlineDeal, deleteAirlineDeal } from '../src/services/airlineDealsService.ts';
import { getHotelDeals, updateHotelDeal, duplicateHotelDeal, deleteHotelDeal } from '../src/services/hotelDealsService.ts';
import { getPackageDeals, updatePackageDeal, duplicatePackageDeal, deletePackageDeal } from '../src/services/packageDealsService.ts';

test('deal services preserve edits, user IDs, seed deletions and rolling untouched records', () => {
  const previous = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  try {
    const cases = [
      { key: 'aeropoint-airline-deals-v1', seeds: dealSeeds.airlines, next: resolveDealSeeds(offsetDate(dealSeeds.today, 1)).airlines, get: getAirlineDeals, update: updateAirlineDeal, duplicate: duplicateAirlineDeal, remove: deleteAirlineDeal },
      { key: 'aeropoint-hotel-deals', seeds: dealSeeds.hotels, next: resolveDealSeeds(offsetDate(dealSeeds.today, 1)).hotels, get: getHotelDeals, update: updateHotelDeal, duplicate: duplicateHotelDeal, remove: deleteHotelDeal },
      { key: 'aeropoint-package-deals', seeds: dealSeeds.packages, next: resolveDealSeeds(offsetDate(dealSeeds.today, 1)).packages, get: getPackageDeals, update: updatePackageDeal, duplicate: duplicatePackageDeal, remove: deletePackageDeal },
    ];
    for (const { key, seeds, next, get, update, duplicate, remove } of cases) {
      const [edited, deleted, untouched, collision] = seeds;
      const owned = { ...collision, title: 'User-owned record' };
      delete owned.isSeed;
      values.set(key, JSON.stringify([owned]));
      assert.equal(get().find(record => record.id === collision.id).title, 'User-owned record');
      update(edited.id, { title: 'Edited seed' });
      duplicate(edited.id);
      remove(deleted.id);
      const saved = JSON.parse(values.get(key));
      assert.equal(saved.records.length, 3, key);
      assert.ok(!saved.records.some(record => record.id === untouched.id), key);
      assert.ok(saved.records.some(record => record.title.includes('(copy)') || record.title.includes('(Copy)')));
      assert.ok(saved.records.filter(record => record.id !== edited.id).every(record => !record.isSeed));
      const reloaded = readSeededDeals(globalThis.localStorage, key, next);
      assert.equal(reloaded.find(record => record.id === edited.id).title, 'Edited seed');
      assert.equal(reloaded.find(record => record.id === collision.id).title, 'User-owned record');
      assert.equal(reloaded.find(record => record.id === untouched.id).salesStartDate, offsetDate(dealSeeds.today, 1));
      assert.ok(!reloaded.some(record => record.id === deleted.id));
    }
    const before = values.get('aeropoint-hotel-deals');
    globalThis.localStorage.setItem = () => { throw new Error('Storage full'); };
    assert.throws(() => updateHotelDeal(dealSeeds.hotels[0].id, { title: 'Not saved' }), /Storage full/);
    assert.equal(values.get('aeropoint-hotel-deals'), before);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('every active return airline seed has a complete reversed return journey', () => {
  for (const deal of dealSeeds.airlines.filter(item => item.status === 'Active' && item.tripType === 'Return')) {
    const outbound = deal.outboundJourney.segments;
    const inbound = deal.returnJourney?.segments;
    assert.ok(inbound?.length, deal.id);
    assert.equal(inbound[0].origin, outbound[outbound.length - 1].destination, deal.id);
    assert.equal(inbound[inbound.length - 1].destination, outbound[0].origin, deal.id);
  }
});

test('British Airways Lagos-London one-way total is lower than its return fare', () => {
  const oneWay = dealSeeds.airlines.find(deal => deal.id === 'deal-london-direct-1');
  const returnTrip = dealSeeds.airlines.find(deal => deal.id === 'deal-lagos-london');
  assert.ok(oneWay.fares.adult.baseFare + oneWay.fares.adult.taxes < returnTrip.fares.adult.baseFare + returnTrip.fares.adult.taxes);
});
