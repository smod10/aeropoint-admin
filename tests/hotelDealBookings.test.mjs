import test from 'node:test';
import assert from 'node:assert/strict';
import { hotelConfirmationDeadline, getHotelDealBookings, updateHotelDealBooking } from '../src/services/hotelDealBookings.ts';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import HotelDealBookings from '../src/pages/Hotels/HotelDealBookings.tsx';

test('deadline is the earlier of 24 hours and six hours before check-in, clamped to creation', () => {
  const arrival = Date.parse('2030-01-10T15:00:00');
  const far = new Date(arrival - 72 * 3600000).toISOString();
  const near = new Date(arrival - 10 * 3600000).toISOString();
  const late = new Date(arrival - 2 * 3600000).toISOString();
  assert.equal(Date.parse(hotelConfirmationDeadline(far, '2030-01-10', '15:00')), Date.parse(far) + 24 * 3600000);
  assert.equal(Date.parse(hotelConfirmationDeadline(near, '2030-01-10', '15:00')), arrival - 6 * 3600000);
  assert.equal(hotelConfirmationDeadline(late, '2030-01-10', '15:00'), late);
  assert.throws(() => hotelConfirmationDeadline('invalid', '2030-01-10', '15:00'), /Invalid/);
});

test('confirmation requires number and voucher; refusal requires a reason and is logged', () => {
  const booking = getHotelDealBookings()[0];
  assert.throws(() => updateHotelDealBooking(booking.id, 'Confirmed', '', undefined, '', 'admin'), /confirmation number and voucher/);
  assert.throws(() => updateHotelDealBooking(booking.id, 'Cannot confirm', '', undefined, ' ', 'admin'), /reason/);
  const updated = updateHotelDealBooking(booking.id, 'Cannot confirm', '', undefined, 'No availability', 'admin');
  assert.equal(updated.status, 'Cannot confirm');
  assert.equal(updated.activity[0].from, 'Pending confirmation');
  assert.equal(updated.activity[0].to, 'Cannot confirm');
});

test('hotel booking detail displays special requests as escaped plain text', () => {
  const previous = globalThis.localStorage;
  const previousReact = globalThis.React;
  globalThis.localStorage = { getItem: () => null };
  globalThis.React = React;
  const booking = getHotelDealBookings()[0];
  const original = booking.specialRequests;
  booking.specialRequests = '<img src=x onerror=alert(1)> Quiet room';
  try {
    const page = React.createElement(MemoryRouter, { initialEntries: [`/hotels/deal-bookings/${booking.id}`] },
      React.createElement(Routes, null, React.createElement(Route, { path: '/hotels/deal-bookings/:id', element: React.createElement(HotelDealBookings) })));
    const html = renderToStaticMarkup(page);
    assert.match(html, /Special requests/);
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt; Quiet room'));
    assert.ok(!html.includes('<img src=x'));
  } finally {
    booking.specialRequests = original;
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
    if (previousReact === undefined) delete globalThis.React;
    else globalThis.React = previousReact;
  }
});
