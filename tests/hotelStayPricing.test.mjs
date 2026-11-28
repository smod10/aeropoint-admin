// Copy these tests identically between the admin and customer apps until the backend replaces them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quoteHotelStay, quoteHotelStayForRooms } from '../src/utils/hotelStayPricing.ts';

function deal() {
  return {
    roomTypes: [
      { id: 'a', maxGuests: 4, defaultRoomsAvailablePerNight: 3 },
      { id: 'b', maxGuests: 4, defaultRoomsAvailablePerNight: 2 },
    ],
    dealType: 'free-nights', stayNights: 3, payNights: 2, repeatFreeNights: false,
    status: 'Active', salesStartDate: '2026-01-01', salesEndDate: '2027-01-31',
    stayRules: { validCheckInStartDate: '2027-01-01', validCheckInEndDate: '2027-01-31', allowedCheckInWeekdays: [0, 1, 2, 3, 4, 5, 6], minimumNights: 1 },
    schedule: {
      dateRangeStart: '2027-01-01', dateRangeEnd: '2027-01-31',
      defaultRates: [
        { roomTypeId: 'a', occupancy: 'double', mealPlan: 'room-only', price: 100 },
        { roomTypeId: 'a', occupancy: 'child', mealPlan: 'room-only', price: 20 },
        { roomTypeId: 'b', occupancy: 'double', mealPlan: 'room-only', price: 200 },
      ],
      exceptions: [{
        id: 'special', type: 'single-date', date: '2027-01-01', startDate: '', endDate: '', daysOfWeek: [],
        roomTypeIds: null, rates: [{ roomTypeId: 'a', occupancy: 'double', mealPlan: 'room-only', price: 60 }], closed: false,
      }],
    },
  };
}

test('free nights use cheapest nightly total, once or repeated', () => {
  const d = deal();
  const once = quoteHotelStay(d, 'a', '2027-01-01', 6, 2, 1, 'room-only');
  assert.equal(once.total, 600);
  assert.deepEqual(once.nightly.filter(day => day.free).map(day => day.date), ['2027-01-01']);
  d.repeatFreeNights = true;
  assert.equal(quoteHotelStay(d, 'a', '2027-01-01', 6, 2, 1, 'room-only').total, 480);
});

test('room-specific rates inherit defaults and room counts are checked per night', () => {
  const d = deal();
  assert.equal(quoteHotelStay(d, 'b', '2027-01-01', 1, 2, 0, 'room-only').total, 200);
  d.schedule.exceptions[0].roomsAvailablePerNight = 1;
  assert.match(quoteHotelStay(d, 'a', '2027-01-01', 1, 2, 0, 'room-only', 2).error, /Not enough/);
  d.schedule.exceptions[0].roomTypeIds = ['a'];
  assert.equal(quoteHotelStay(d, 'b', '2027-01-01', 1, 2, 0, 'room-only', 2).total, 200);
});

test('closed exceptions, capacity and missing guest rates reject a quote', () => {
  const d = deal();
  d.schedule.exceptions[0].closed = true;
  assert.match(quoteHotelStay(d, 'a', '2027-01-01', 1, 2, 0, 'room-only').error, /No rooms/);
  assert.match(quoteHotelStay(d, 'a', '2027-01-02', 1, 3, 2, 'room-only').error, /maximum/);
  assert.match(quoteHotelStay(d, 'a', '2027-01-02', 1, 3, 0, 'room-only').error, /not offered/);
});

test('reports specific check-in, minimum and maximum stay rules', () => {
  const d = deal();
  d.stayRules.allowedCheckInWeekdays = [5, 6];
  const weekday = quoteHotelStay(d, 'a', '2027-01-03', 1, 2, 0, 'room-only');
  assert.equal(weekday.reason.code, 'check_in_weekdays');
  assert.equal(weekday.error, 'This offer only allows check-in on Fridays and Saturdays.');
  assert.deepEqual(weekday.reason.allowedWeekdays, [5, 6]);
  d.stayRules.minimumNights = 3;
  assert.deepEqual(quoteHotelStay(d, 'a', '2027-01-01', 2, 2, 0, 'room-only').reason, { code: 'minimum_nights', message: 'This offer requires at least 3 nights.', limit: 3 });
  d.stayRules.maximumNights = 4;
  assert.deepEqual(quoteHotelStay(d, 'a', '2027-01-01', 5, 2, 0, 'room-only').reason, { code: 'maximum_nights', message: 'This offer allows at most 4 nights.', limit: 4 });
});

test('checks sales window and advance booking when a booking date is supplied', () => {
  const d = deal();
  d.stayRules.bookAtLeastDaysInAdvance = 3;
  const quote = (today) => quoteHotelStay(d, 'a', '2027-01-01', 1, 2, 0, 'room-only', 1, today);
  assert.equal(quote('2025-12-31').reason.code, 'sales_window');
  assert.equal(quote('2026-12-30').error, 'Book at least 3 days before check-in.');
  assert.equal(quote('2026-12-30').reason.code, 'book_ahead');
  assert.equal(quote('2026-12-29').total, 60);
  d.status = 'Paused';
  assert.equal(quote('2026-12-29').reason.code, 'offer_unavailable');
  assert.equal(quoteHotelStay(d, 'a', '2027-01-01', 1, 2, 0, 'room-only').total, 60);
});

test('identifies blackout, missing availability and insufficient rooms on the affected night', () => {
  const d = deal();
  d.schedule.exceptions[0].date = '2027-01-02';
  d.schedule.exceptions[0].closed = true;
  const blackout = quoteHotelStayForRooms(d, 'a', '2027-01-01', 3, 4, 0, 'room-only', 2, '2026-12-20');
  assert.equal(blackout.reason.code, 'blackout');
  assert.equal(blackout.reason.date, '2027-01-02');
  d.schedule.exceptions[0].closed = false;
  d.schedule.exceptions[0].roomsAvailablePerNight = 1;
  const soldOut = quoteHotelStayForRooms(d, 'a', '2027-01-01', 3, 4, 0, 'room-only', 2, '2026-12-20');
  assert.equal(soldOut.reason.code, 'no_rooms');
  assert.equal(soldOut.reason.date, '2027-01-02');
  delete d.roomTypes[0].defaultRoomsAvailablePerNight;
  assert.equal(quoteHotelStayForRooms(d, 'a', '2027-01-01', 3, 4, 0, 'room-only', 2, '2026-12-20').reason.code, 'availability_missing');
});

test('tries all guest allocations before reporting a failure', () => {
  const d = deal();
  const result = quoteHotelStayForRooms(d, 'a', '2027-01-01', 3, 4, 0, 'room-only', 2, '2026-12-20');
  assert.equal(result.total, 400);
  assert.deepEqual(result.rooms.map(room => room.adults), [2, 2]);
  assert.equal(result.reason, undefined);
  const unavailable = quoteHotelStayForRooms(d, 'a', '2027-01-01', 3, 3, 0, 'room-only', 2, '2026-12-20');
  assert.equal(unavailable.reason.code, 'rate_unavailable');
  const capacity = quoteHotelStayForRooms(d, 'a', '2027-01-01', 3, 4, 5, 'room-only', 2, '2026-12-20');
  assert.equal(capacity.reason.code, 'too_many_guests');
  assert.match(capacity.error, /9 guests/);
});
