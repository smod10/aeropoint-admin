import test from 'node:test';
import assert from 'node:assert/strict';
import { blankDraft, getHotelDeals, getMissingHotelDealDetails, saveHotelDeal, updateHotelDeal } from '../src/services/hotelDealsService.ts';
import { quoteHotelStay } from '../src/utils/hotelStayPricing.ts';

function example() {
  const deal = blankDraft();
  deal.hotel = { name: 'Hotel', location: 'Area', starRating: 4, description: 'Hotel description', amenities: [], photos: [{ id: 'photo', src: 'data:image/jpeg;base64,AA==', alt: 'Hotel' }], coverPhotoId: 'photo', checkInTime: '15:00', checkOutTime: '11:00', houseRules: '' };
  deal.title = 'Offer';
  deal.description = 'Deal description';
  deal.roomTypes = [{ id: 'room', name: 'Family room', maxGuests: 4, description: '', bedType: '', defaultRoomsAvailablePerNight: 2 }];
  deal.schedule = {
    dateRangeStart: '2027-01-01', dateRangeEnd: '2027-01-31',
    defaultRates: [
      { roomTypeId: 'room', occupancy: 'double', mealPlan: 'room-only', price: 100 },
      { roomTypeId: 'room', occupancy: 'child', mealPlan: 'room-only', price: 20 },
      { roomTypeId: 'room', occupancy: 'extra-adult', mealPlan: 'room-only', price: 30 },
    ],
    exceptions: [],
  };
  deal.stayRules = { validCheckInStartDate: '2027-01-01', validCheckInEndDate: '2027-01-31', allowedCheckInWeekdays: [0, 1, 2, 3, 4, 5, 6], minimumNights: 1, bookAtLeastDaysInAdvance: 0 };
  deal.salesStartDate = '2026-01-01';
  deal.salesEndDate = '2027-01-31';
  return deal;
}

function exception(date, price) {
  return { id: date, type: 'single-date', date, startDate: '', endDate: '', daysOfWeek: [], roomTypeIds: ['room'], rates: [{ roomTypeId: 'room', occupancy: 'double', mealPlan: 'room-only', price }], closed: false, note: '' };
}

test('free nights apply once or repeat, choosing the cheapest nights and inheriting blank rates', () => {
  const deal = example();
  deal.dealType = 'free-nights';
  deal.stayNights = 3;
  deal.payNights = 2;
  deal.schedule.exceptions = [exception('2027-01-01', 60), exception('2027-01-02', 80)];
  const once = quoteHotelStay(deal, 'room', '2027-01-01', 6, 2, 1, 'room-only');
  assert.equal(once.total, 580);
  assert.deepEqual(once.nightly.filter(day => day.free).map(day => day.date), ['2027-01-01']);
  deal.repeatFreeNights = true;
  const repeated = quoteHotelStay(deal, 'room', '2027-01-01', 6, 2, 1, 'room-only');
  assert.equal(repeated.total, 480);
  assert.deepEqual(repeated.nightly.filter(day => day.free).map(day => day.date), ['2027-01-01', '2027-01-02']);
});

test('guest configuration, room capacity and blackout exceptions are enforced', () => {
  const deal = example();
  assert.equal(quoteHotelStay(deal, 'room', '2027-01-01', 1, 3, 1, 'room-only').total, 150);
  assert.match(quoteHotelStay(deal, 'room', '2027-01-01', 1, 3, 2, 'room-only').error, /maximum/);
  assert.match(quoteHotelStay(deal, 'room', '2027-01-01', 1, 1, 0, 'room-only').error, /not offered/);
  deal.schedule.exceptions = [{ ...exception('2027-01-02', 80), rates: [], closed: true }];
  assert.match(quoteHotelStay(deal, 'room', '2027-01-01', 2, 2, 0, 'room-only').error, /2027-01-02/);
});

test('single-date exceptions take precedence and blank values inherit room defaults', () => {
  const deal = example();
  deal.schedule.exceptions = [
    { ...exception('', 50), id: 'season', type: 'date-range', startDate: '2027-01-01', endDate: '2027-01-31' },
    { ...exception('2027-01-02', 70), roomsAvailablePerNight: undefined },
  ];
  assert.equal(quoteHotelStay(deal, 'room', '2027-01-01', 2, 2, 1, 'room-only').total, 160);
  deal.schedule.exceptions[1].roomsAvailablePerNight = 0;
  assert.match(quoteHotelStay(deal, 'room', '2027-01-01', 2, 2, 1, 'room-only').error, /2027-01-02/);
});

test('all and selected room exceptions use each room’s rates and availability', () => {
  const deal = example();
  deal.roomTypes.push({ id: 'suite', name: 'Suite', maxGuests: 4, description: '', bedType: '', defaultRoomsAvailablePerNight: 3 });
  deal.roomTypes.push({ id: 'third', name: 'Third', maxGuests: 4, description: '', bedType: '', defaultRoomsAvailablePerNight: 1 });
  for (const id of ['suite', 'third']) {
    deal.schedule.defaultRates.push({ roomTypeId: id, occupancy: 'double', mealPlan: 'room-only', price: 200 });
  }
  const rule = { ...exception('2027-01-01', 80), roomTypeIds: null };
  deal.schedule.exceptions = [rule];
  assert.equal(quoteHotelStay(deal, 'room', '2027-01-01', 1, 2, 0, 'room-only').total, 80);
  assert.equal(quoteHotelStay(deal, 'suite', '2027-01-01', 1, 2, 0, 'room-only').total, 200);
  deal.roomTypes[1].defaultRoomsAvailablePerNight = undefined;
  assert.match(quoteHotelStay(deal, 'suite', '2027-01-01', 1, 2, 0, 'room-only').error, /availability is not set/);
  deal.roomTypes[1].defaultRoomsAvailablePerNight = 3;
  rule.closed = true;
  assert.match(quoteHotelStay(deal, 'suite', '2027-01-01', 1, 2, 0, 'room-only').error, /No rooms/);
  rule.roomTypeIds = ['room', 'suite'];
  assert.match(quoteHotelStay(deal, 'room', '2027-01-01', 1, 2, 0, 'room-only').error, /No rooms/);
  assert.match(quoteHotelStay(deal, 'suite', '2027-01-01', 1, 2, 0, 'room-only').error, /No rooms/);
  assert.equal(quoteHotelStay(deal, 'third', '2027-01-01', 1, 2, 0, 'room-only').total, 200);
  rule.roomTypeIds = [];
  assert.match(getMissingHotelDealDetails(deal).join(' '), /schedule exceptions/);
});

test('existing single-room exceptions are loaded without modifying stored data', () => {
  const deal = example();
  const oldRule = exception('2027-01-01', 60);
  delete oldRule.roomTypeIds;
  oldRule.roomTypeId = 'room';
  deal.schedule.exceptions = [oldRule];
  const stored = JSON.stringify([{ ...deal, id: 'saved', createdAt: '', updatedAt: '' }]);
  globalThis.localStorage = { getItem: () => stored, setItem: () => { throw new Error('must not write'); } };
  const loaded = getHotelDeals()[0];
  assert.deepEqual(loaded.schedule.exceptions[0].roomTypeIds, ['room']);
  assert.equal(quoteHotelStay(loaded, 'room', '2027-01-01', 1, 2, 0, 'room-only').total, 60);
});

test('activation validates missing rates, availability and free-night rules', () => {
  const deal = example();
  assert.deepEqual(getMissingHotelDealDetails(deal), []);
  deal.roomTypes[0].defaultRoomsAvailablePerNight = undefined;
  deal.dealType = 'free-nights';
  deal.stayNights = 3;
  deal.payNights = 3;
  assert.match(getMissingHotelDealDetails(deal).join(' '), /default rooms/);
  assert.match(getMissingHotelDealDetails(deal).join(' '), /stay X/);
});

test('storage quota failures preserve the saved deal and invalid activation is rejected', () => {
  let value = null;
  globalThis.localStorage = { getItem: () => value, setItem: (_key, next) => { value = next; } };
  const deal = example();
  const saved = saveHotelDeal(deal);
  const before = value;
  globalThis.localStorage.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  assert.throws(() => updateHotelDeal(saved.id, { title: 'Changed' }), { name: 'QuotaExceededError' });
  assert.equal(value, before);
  globalThis.localStorage.setItem = (_key, next) => { value = next; };
  assert.throws(() => updateHotelDeal(saved.id, { status: 'Active', title: '' }), /Cannot activate/);
  assert.equal(getHotelDeals()[0].title, 'Offer');
});

test('legacy data is not overwritten or silently interpreted as self-contained', () => {
  const legacy = JSON.stringify([{ id: 'old', hotelId: 'old-hotel', roomTypeIds: [] }]);
  globalThis.localStorage = { getItem: () => legacy, setItem: () => { throw new Error('must not write'); } };
  assert.throws(() => getHotelDeals(), /incompatible format/);
  assert.throws(() => saveHotelDeal(example()), /incompatible format/);
});
