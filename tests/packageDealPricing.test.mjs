// Shared pricing file. Keep identical in aeropoint-admin and aeropoint-express until the back end replaces it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quotePackageDeal } from '../src/utils/packageDealPricing.ts';

function fixture() {
  return {
    title: 'Tour', description: 'Tour', destination: '', departureCity: '', meetingPoint: '',
    photos: [], coverPhotoId: '', itinerary: [], inclusions: [], exclusions: [], cancellationScale: [], visaNotes: '', passportNotes: '',
    salesStartDate: '2030-01-01', salesEndDate: '2030-12-31', featured: false, displayOrder: 0, status: 'Active', currency: 'NGN',
    schedule: { dateRangeStart: '2030-01-01', dateRangeEnd: '2030-12-31', daysOfWeek: [6], defaultSeats: 20, exceptions: [] },
    pricing: {
      sharing: {
        single: { enabled: true, standard: 150, earlyBird: 120 },
        twin: { enabled: true, standard: 100, earlyBird: 80 },
        triple: { enabled: true, standard: 90, earlyBird: 70 },
        quad: { enabled: true, standard: 80 },
      },
      childBands: [
        { id: 'infant', minAge: 0, maxAge: 1, price: 10, occupiesPlace: false },
        { id: 'child', minAge: 2, maxAge: 11, price: 50, occupiesPlace: true },
      ],
      maxChildrenPerAdult: 2, earlyBirdBookBy: '2030-01-03',
      deposit: { type: 'percentage', amount: 20 }, balanceDueDaysBefore: 45,
    },
    maximumGroupSize: 20, minimumTravellers: 5, minimumDecisionDaysBefore: 30, bookingCutoffDays: 0,
  };
}
const request = rooms => ({ departureDate: '2030-01-12', bookingDate: '2030-01-01', rooms });
const room = (sharing, adults, childrenAges = []) => ({ sharing, adults, childrenAges });

test('full twin, triple and mixed rooms are priced by their explicitly assigned travellers', () => {
  const deal = fixture();
  const twin = quotePackageDeal(deal, request([room('twin', 2)]));
  assert.equal(twin.total, 160);
  assert.equal(twin.deposit, 32);
  assert.equal(twin.balance, 128);
  assert.equal(twin.rooms[0].earlyBird, true);
  assert.equal(twin.minimumTravellers, 5);
  assert.equal(quotePackageDeal(deal, request([room('triple', 2, [7])])).total, 190);
  assert.equal(quotePackageDeal(deal, request([room('triple', 3)])).total, 210);
  assert.equal(quotePackageDeal(deal, request([room('twin', 2), room('single', 1)])).total, 280);
});

test('rejects underfilled, overfilled and children-only rooms without assigning travellers automatically', () => {
  const deal = fixture();
  assert.match(quotePackageDeal(deal, request([room('twin', 1)])).error, /Every twin room needs 2 people/);
  assert.match(quotePackageDeal(deal, request([room('twin', 0, [4, 5])])).error, /at least one adult/);
  assert.match(quotePackageDeal(deal, request([room('twin', 2), room('single', 1, [5])])).error, /places for everyone/);
  assert.match(quotePackageDeal(deal, request([room('twin', 2), room('triple', 2)])).error, /places for everyone/);
  assert.match(quotePackageDeal(deal, request([room('twin', 3)])).error, /Every twin room needs 2 people/);
});

test('infants without a place retain their band price and count toward children limits and seats', () => {
  const deal = fixture();
  const result = quotePackageDeal(deal, request([room('twin', 2, [1])]));
  assert.equal(result.total, 170);
  assert.equal(result.travellers, 3);
  assert.equal(result.rooms[0].places, 2);
  deal.pricing.maxChildrenPerAdult = 0;
  assert.equal(quotePackageDeal(deal, request([room('twin', 2, [1])])).reason.code, 'children_per_adult');
  deal.pricing.maxChildrenPerAdult = 2;
  deal.schedule.defaultSeats = 2;
  assert.equal(quotePackageDeal(deal, request([room('twin', 2, [1])])).reason.code, 'no_seats');
});

test('early-bird cutoff, exception inheritance, rates and balance due date are applied per departure', () => {
  const deal = fixture();
  const exception = { id: 'one', type: 'single-date', date: '2030-01-12', startDate: '', endDate: '', daysOfWeek: [], seats: 4, standardPrices: { twin: 110 }, earlyBirdPrices: { twin: 90 }, earlyBirdBookBy: '2030-01-06', balanceDueDaysBefore: 5, closed: false, note: '' };
  deal.schedule.exceptions = [exception];
  const early = quotePackageDeal(deal, { ...request([room('twin', 2)]), bookingDate: '2030-01-06' });
  assert.equal(early.total, 180);
  assert.equal(early.balanceDueDate, '2030-01-07');
  assert.equal(quotePackageDeal(deal, { ...request([room('twin', 2)]), bookingDate: '2030-01-07' }).total, 220);
  delete exception.standardPrices.twin;
  delete exception.earlyBirdPrices.twin;
  assert.equal(quotePackageDeal(deal, request([room('twin', 2)])).total, 160);
  exception.closed = true;
  assert.equal(quotePackageDeal(deal, request([room('twin', 2)])).reason.code, 'closed');
});

test('enforces sales and departure rules and returns customer-safe configuration errors', () => {
  const deal = fixture();
  assert.equal(quotePackageDeal(deal, { ...request([room('twin', 2)]), departureDate: '2030-01-13' }).reason.code, 'departure_weekdays');
  deal.bookingCutoffDays = 3;
  assert.equal(quotePackageDeal(deal, { ...request([room('twin', 2)]), bookingDate: '2030-01-10' }).reason.code, 'booking_cutoff');
  deal.bookingCutoffDays = 0;
  deal.schedule.defaultSeats = undefined;
  const missing = quotePackageDeal(deal, request([room('twin', 2)]));
  assert.equal(missing.reason.code, 'configuration');
  assert.equal(missing.error, 'This offer is not available for your selection.');
  assert.match(missing.reason.detail, /seats/i);
});

test('fixed deposits apply to each traveller and cannot exceed an individual price', () => {
  const deal = fixture();
  deal.pricing.deposit = { type: 'fixed', amount: 10 };
  const result = quotePackageDeal(deal, request([room('twin', 2, [1])]));
  assert.equal(result.deposit, 30);
  assert.equal(result.balance, 140);
  deal.pricing.deposit.amount = 11;
  assert.equal(quotePackageDeal(deal, request([room('twin', 2, [1])])).reason.code, 'configuration');
});

test('specific exceptions win over ranges and last matching exception wins within one type', () => {
  const deal = fixture();
  const base = { date: '', startDate: '2030-01-01', endDate: '2030-01-31', daysOfWeek: [], standardPrices: {}, earlyBirdPrices: {}, earlyBirdBookBy: '', closed: false, note: '' };
  deal.schedule.exceptions = [
    { ...base, id: 'range', type: 'date-range', seats: 0 },
    { ...base, id: 'one', type: 'single-date', date: '2030-01-12', seats: 1 },
    { ...base, id: 'two', type: 'single-date', date: '2030-01-12', seats: 3 },
  ];
  assert.equal(quotePackageDeal(deal, request([room('twin', 2)])).total, 160);
  deal.schedule.exceptions[2].closed = true;
  assert.equal(quotePackageDeal(deal, request([room('twin', 2)])).reason.code, 'closed');
});
