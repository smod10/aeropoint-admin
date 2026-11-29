import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { mockBookings } from '../src/data/mockBookings.ts';
import { getHotelDealBookings } from '../src/services/hotelDealBookings.ts';
import { getPackageDealBookings, updatePackageDealBooking } from '../src/services/packageDealBookings.ts';
import { filterUnifiedBookings, legacyBookingDestination, readUnifiedBookings } from '../src/utils/unifiedBookings.ts';
import { makeManagedBookingId } from '../src/utils/bookingStorage.ts';
import UnifiedBookingDetail from '../src/pages/Bookings/UnifiedBookingDetail.tsx';
import UnifiedBookings from '../src/pages/Bookings/UnifiedBookings.tsx';

const flight = {
  id: 'F-1', bookingId: 'F-1', bookingType: 'flights', customerId: null, customerName: 'Ada Fields',
  customerEmail: 'ada@example.com', customerPhone: '', guestBooking: true, amount: 1200, currency: 'NGN',
  bookingStatus: 'Confirmed', paymentStatus: 'Pending', ticketingStatus: 'Pending ticketing',
  dealId: 'flight-1', createdAt: '2030-01-01', details: { dealTitle: 'Airline deal' }, ticketingActivity: [],
};
const nonDeal = {
  ...flight, id: 'HD-001', bookingId: 'HD-001', bookingType: 'hotels',
  dealId: undefined, ticketingStatus: undefined, details: { dealTitle: 'A deal in the name only' },
};

function withStorage(callback) {
  const previous = globalThis.localStorage;
  const previousReact = globalThis.React;
  const values = new Map([
    ['aeropoint-managed-bookings', JSON.stringify([flight, nonDeal])],
    ['aeropoint-booking-overrides', JSON.stringify({ [mockBookings[0].invoice]: { bookingStatus: 'Cancelled' } })],
  ]);
  globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  globalThis.React = React;
  try { callback(values); }
  finally {
    if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous;
    if (previousReact === undefined) delete globalThis.React; else globalThis.React = previousReact;
  }
}

function render(path, pattern, element) {
  return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(Routes, null, React.createElement(Route, { path: pattern, element }))));
}

test('one read preserves all sources, status and history with source-qualified unique references', () => withStorage(values => {
  const managedBefore = values.get('aeropoint-managed-bookings');
  const hotelBefore = structuredClone(getHotelDealBookings());
  const rows = readUnifiedBookings();
  assert.equal(rows.length, mockBookings.length + 2 + hotelBefore.length + getPackageDealBookings().length);
  assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
  assert.ok(rows.some(row => row.key === 'managed:HD-001' && !row.deal));
  assert.ok(rows.some(row => row.key === 'hotel:HD-001' && row.deal?.id === 'hotel-london'));
  assert.equal(rows.find(row => row.key === 'managed:F-1').status, 'Pending ticketing');
  assert.equal(rows.find(row => row.key === 'managed:F-1').bookingStatus, 'Confirmed');
  assert.equal(rows.find(row => row.key === `legacy:${mockBookings[0].invoice}`).status, 'Cancelled');
  assert.deepEqual(new Set(rows.filter(row => row.source === 'package').map(row => row.status)), new Set(['Pending confirmation', 'Confirmed', 'Balance due', 'Completed', 'Cancelled']));
  assert.equal(values.get('aeropoint-managed-bookings'), managedBefore);
  assert.deepEqual(getHotelDealBookings(), hotelBefore);
}));

test('deal labels require explicit typed references and filters use the combined rows', () => withStorage(() => {
  const rows = readUnifiedBookings();
  assert.equal(rows.find(row => row.key === 'managed:F-1').deal?.type, 'flight');
  assert.equal(rows.find(row => row.key === 'managed:HD-001').deal, undefined);
  assert.deepEqual(filterUnifiedBookings(rows, 'package', 'Balance due', 'sola@example.com'), []);
  assert.equal(filterUnifiedBookings(rows, 'package', 'Balance due', 'sola.bello@example.com')[0].sourceId, 'PDB-003');
  assert.equal(filterUnifiedBookings(rows, 'flight', 'Pending ticketing', 'ADA')[0].sourceId, 'F-1');
  const html = render('/bookings?type=hotel', '/bookings', React.createElement(UnifiedBookings));
  assert.match(html, /hotel:HD-001/);
  assert.match(html, /managed:HD-001/);
  assert.match(html, />Deal<\/span>/);
}));

test('legacy deal routes map to filtered bookings and preserve detail identity', () => {
  assert.equal(legacyBookingDestination('flight'), '/bookings?type=flight');
  assert.equal(legacyBookingDestination('hotel'), '/bookings?type=hotel');
  assert.equal(legacyBookingDestination('flight', 'F/1'), '/bookings/record/managed/F%2F1?type=flight');
  assert.equal(legacyBookingDestination('hotel', 'HD-001'), '/bookings/record/hotel/HD-001?type=hotel');
});

test('unified detail dispatches to existing fulfilment panels and package details', () => withStorage(() => {
  const detail = path => render(path, '/bookings/record/:source/:id', React.createElement(UnifiedBookingDetail));
  assert.match(detail('/bookings/record/managed/F-1'), /Ticketing details/);
  assert.match(detail('/bookings/record/hotel/HD-001'), /Hotel confirmation/);
  assert.match(detail('/bookings/record/package/PDB-003'), /Operator confirmation/);
  assert.match(detail('/bookings/record/legacy/27122462'), /Booking details/);
}));

test('package detail escapes requests and displays child ages; cancelled list shows refusal reason', () => withStorage(() => {
  const booking = getPackageDealBookings().find(item => item.id === 'PDB-001');
  const oldTravellers = booking.travellers, oldRequests = booking.specialRequests;
  booking.travellers = [{ name: 'Fictional Child', childAge: 8 }];
  booking.specialRequests = '<script>alert(1)</script>';
  try {
    const html = render('/bookings/record/package/PDB-001', '/bookings/record/:source/:id', React.createElement(UnifiedBookingDetail));
    assert.match(html, /child age 8/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>/);
  } finally { booking.travellers = oldTravellers; booking.specialRequests = oldRequests; }
  updatePackageDealBooking('PDB-001', { type: 'operator-refusal', reason: 'No space' }, 'admin', new Date('2026-12-01T10:00:00Z'));
  const row = readUnifiedBookings().find(item => item.key === 'package:PDB-001');
  assert.equal(row.status, 'Cancelled');
  assert.equal(row.statusDetail, 'Operator could not confirm: No space');
  const html = render('/bookings?type=package', '/bookings', React.createElement(UnifiedBookings));
  assert.match(html, /Operator could not confirm: No space/);
}));

test('duplicate references within a source are reported rather than silently dropping data', () => withStorage(values => {
  values.set('aeropoint-managed-bookings', JSON.stringify([flight, flight]));
  assert.throws(() => readUnifiedBookings(), /Duplicate booking references/);
}));

test('conflicting explicit deal and booking types are reported instead of misrouting', () => withStorage(values => {
  values.set('aeropoint-managed-bookings', JSON.stringify([{ ...flight, bookingType: 'hotels', dealType: 'flight' }]));
  assert.throws(() => readUnifiedBookings(), /deal type that conflicts/);
}));

test('new managed references avoid collisions without overwriting existing bookings', () => withStorage(values => {
  const now = Date.now, random = Math.random;
  Date.now = () => 123456;
  Math.random = () => 0.1;
  try {
    const id = makeManagedBookingId();
    values.set('aeropoint-managed-bookings', JSON.stringify([{ ...flight, bookingId: id }, { ...flight, bookingId: `${id}-1` }]));
    assert.equal(makeManagedBookingId(), `${id}-2`);
  } finally { Date.now = now; Math.random = random; }
}));
