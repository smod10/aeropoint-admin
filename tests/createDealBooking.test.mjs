import test from 'node:test';
import assert from 'node:assert/strict';
import { lagosToday, offsetDate } from '../src/seeds/dealSeeds.ts';
import { quoteAdminDeal, createAdminDealBooking } from '../src/services/createDealBooking.ts';
import { getAirlineDeals, getSeatsSoldForDepartures } from '../src/services/airlineDealsService.ts';
import { getPackageDeals } from '../src/services/packageDealsService.ts';
import { getHotelDealBookings, updateHotelDealBooking } from '../src/services/hotelDealBookings.ts';
import { getPackageDealBookings, updatePackageDealBooking } from '../src/services/packageDealBookings.ts';
import { readManagedBookings } from '../src/utils/bookingStorage.ts';
import { readUnifiedBookings } from '../src/utils/unifiedBookings.ts';
import { adminDealBookingsKey } from '../src/services/adminDealBookingStorage.ts';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import BookingCreate from '../src/pages/Bookings/BookingCreate.tsx';

const now = new Date();
const today = lagosToday(now);
const customer = { name: 'Fictional Person', email: 'person@example.com', phone: '08000000000', specialRequests: 'Quiet room' };
const payment = { amount: 100, date: today, method: 'Demo transfer' };

async function withStorage(callback) {
  const previous = globalThis.localStorage;
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  try { await callback(data); } finally { if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous; }
}

function flightSelection() {
  const deal = getAirlineDeals().find(item => item.id === 'deal-london-direct-1');
  for (let day = 2; day < 40; day++) {
    const selection = { type: 'flight', dealId: deal.id, departure: offsetDate(today, day), passengers: [{ name: 'Fictional Person', dateOfBirth: '1990-01-01' }] };
    if (!('error' in quoteAdminDeal(selection, now))) return selection;
  }
  throw new Error('No eligible flight fixture departure');
}
const hotelSelection = () => ({ type: 'hotel', dealId: 'hotel-london', checkIn: offsetDate(today, 5), checkOut: offsetDate(today, 8), roomTypeId: 'standard', mealPlan: 'room-only', adults: 2, children: 0, rooms: 1 });
function packageSelection() {
  const deal = getPackageDeals().find(item => item.id === 'package-zanzibar');
  for (let day = 70; day < 100; day++) {
    const selection = { type: 'package', dealId: deal.id, departure: offsetDate(today, day), rooms: [{ sharing: 'twin', adults: 2, childrenAges: [] }], names: ['Fictional Person', 'Fictional Companion'] };
    if (!('error' in quoteAdminDeal(selection, now))) return selection;
  }
  throw new Error('No eligible package fixture departure');
}

test('each deal creates a typed snapshot and reaches its fulfilment source without decrementing seats', () => withStorage(() => {
  const flight = flightSelection(), hotel = hotelSelection(), pack = packageSelection();
  const soldBefore = getSeatsSoldForDepartures(flight.dealId, [flight.departure]);
  const created = [flight, hotel, pack].map(selection => {
    const quote = quoteAdminDeal(selection, now);
    assert.ok(!('error' in quote), quote.error);
    return createAdminDealBooking(selection, quote, customer, payment, now);
  });
  assert.equal(new Set(created.map(item => item.id)).size, 3);
  const records = [readManagedBookings().find(item => item.bookingId === created[0].id), getHotelDealBookings().find(item => item.id === created[1].id), getPackageDealBookings().find(item => item.id === created[2].id)];
  records.forEach((record, index) => {
    assert.equal(record.source, 'Admin');
    assert.equal(record.dealType, created[index].type);
    assert.equal(record.dealId, [flight, hotel, pack][index].dealId);
    assert.deepEqual(record.quoteSnapshot.selection, [flight, hotel, pack][index]);
    assert.deepEqual(record.payment, payment);
  });
  assert.match(records[0].ticketingActivity[0].actor, /created booking/);
  assert.match(records[1].activity[0].actor, /created booking/);
  assert.match(records[2].activity[0].action, /Created booking/);
  assert.deepEqual(getSeatsSoldForDepartures(flight.dealId, [flight.departure]), soldBefore);
  for (const result of created) assert.ok(readUnifiedBookings().find(row => row.source === result.source && row.sourceId === result.id)?.deal);
}));

test('invalid selections and changed prices are rejected with a reason before saving', () => withStorage(data => {
  const hotel = hotelSelection();
  assert.match(quoteAdminDeal({ ...hotel, adults: 20 }, now).error, /adults/i);
  assert.match(quoteAdminDeal({ ...hotel, dealId: 'seed-hotel-draft' }, now).error, /active hotel/);
  const pack = packageSelection();
  assert.match(quoteAdminDeal({ ...pack, rooms: [{ sharing: 'twin', adults: 1, childrenAges: [] }] }, now).error, /needs|room/i);
  assert.throws(() => createAdminDealBooking({ ...pack, names: [, 'Fictional Companion'] }, quoteAdminDeal(pack, now), customer, payment, now), /every traveller name/);
  const flight = flightSelection();
  assert.match(quoteAdminDeal({ ...flight, passengers: [{ name: 'Baby', dateOfBirth: offsetDate(flight.departure, -365) }] }, now).error, /adult/);
  const quote = quoteAdminDeal(hotel, now);
  assert.throws(() => createAdminDealBooking({ ...hotel, checkOut: offsetDate(today, 9) }, quote, customer, payment, now), /changed/);
  assert.equal(data.has(adminDealBookingsKey), false);
}));

test('admin hotel and package records and their actions survive a module reload', () => withStorage(async () => {
  const hotel = hotelSelection(), pack = packageSelection();
  const h = createAdminDealBooking(hotel, quoteAdminDeal(hotel, now), customer, payment, now);
  const p = createAdminDealBooking(pack, quoteAdminDeal(pack, now), customer, payment, now);
  updateHotelDealBooking(h.id, 'Cannot confirm', '', undefined, 'No rooms', 'admin');
  updatePackageDealBooking(p.id, { type: 'operator-refusal', reason: 'No seats' }, 'admin', now);
  const reloadedHotel = await import('../src/services/hotelDealBookings.ts?reload');
  const reloadedPackage = await import('../src/services/packageDealBookings.ts?reload');
  assert.equal(reloadedHotel.getHotelDealBookings().find(item => item.id === h.id).reason, 'No rooms');
  assert.equal(reloadedPackage.getPackageDealBookings().find(item => item.id === p.id).cancellation.reason, 'No seats');
  assert.ok(reloadedPackage.getPackageDealBookings().find(item => item.id === p.id).activity.length >= 2);
}));

test('storage quota failure leaves existing bookings unchanged', () => withStorage(data => {
  const selection = hotelSelection(), quote = quoteAdminDeal(selection, now);
  const old = data.get(adminDealBookingsKey);
  globalThis.localStorage.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  assert.throws(() => createAdminDealBooking(selection, quote, customer, payment, now), /Storage full/);
  assert.equal(data.get(adminDealBookingsKey), old);
}));

test('references stay unique across sources even when generated IDs collide', () => withStorage(() => {
  const originalNow = Date.now, originalRandom = Math.random;
  Date.now = () => 123456789;
  Math.random = () => 0.123456;
  try {
    const selections = [hotelSelection(), flightSelection(), packageSelection()];
    const created = selections.map(selection => createAdminDealBooking(selection, quoteAdminDeal(selection, now), customer, payment, now));
    assert.equal(new Set(created.map(item => item.id)).size, 3);
    assert.equal(readManagedBookings().length, 1);
    assert.ok(created.every(item => readUnifiedBookings().some(row => row.source === item.source && row.sourceId === item.id)));
  } finally { Date.now = originalNow; Math.random = originalRandom; }
}));

test('manual visa and hotel paths remain usable without reading the hotel catalog', () => withStorage(data => {
  data.set('aeropoint-hotel-listings', '{invalid json');
  const previous = globalThis.React;
  globalThis.React = React;
  try {
    const render = path => renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/bookings/create/:bookingType', element: React.createElement(BookingCreate) }))));
    assert.match(render('/bookings/create/visa'), /Visa details/);
    const hotel = render('/bookings/create/hotels');
    assert.match(hotel, /Hotel details/);
    assert.match(hotel, /Hotel/);
    assert.doesNotMatch(hotel, /airlineDealId/);
  } finally { if (previous === undefined) delete globalThis.React; else globalThis.React = previous; }
}));
