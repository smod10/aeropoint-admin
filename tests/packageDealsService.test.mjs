import test from 'node:test';
import assert from 'node:assert/strict';
import { blankPackageDeal, deletePackageDeal, duplicatePackageDeal, getPackageDeals, packageDealIssues, savePackageDeal, updatePackageDeal } from '../src/services/packageDealsService.ts';

function complete() {
  const deal = blankPackageDeal();
  deal.title = 'Tour'; deal.description = 'Tour description';
  deal.photos = [{ id: 'p', src: 'data:image/jpeg;base64,AA==', alt: 'Photo' }]; deal.coverPhotoId = 'p';
  deal.itinerary = [{ id: 'd', day: 1, title: 'Arrival', description: 'Arrive' }];
  deal.cancellationScale = [{ id: 'c', daysBefore: 0, chargePercent: 100 }];
  deal.schedule = { dateRangeStart: '2030-01-01', dateRangeEnd: '2030-12-31', daysOfWeek: [6], defaultSeats: 10, exceptions: [] };
  deal.salesStartDate = '2029-01-01'; deal.salesEndDate = '2030-12-31';
  deal.pricing.sharing.twin = { enabled: true, standard: 100, earlyBird: 80 };
  deal.pricing.earlyBirdBookBy = '2029-12-31';
  deal.pricing.deposit = { type: 'percentage', amount: 20 };
  deal.maximumGroupSize = 10;
  return deal;
}

test('allows incomplete drafts but requires complete details for activation', () => {
  let value = null;
  globalThis.localStorage = { getItem: () => value, setItem: (_key, next) => { value = next; } };
  const draft = savePackageDeal(blankPackageDeal());
  assert.throws(() => updatePackageDeal(draft.id, { status: 'Active' }), /Cannot activate/);
  assert.equal(getPackageDeals()[0].status, 'Draft');
  assert.deepEqual(packageDealIssues(complete()), { missing: [], invalid: [] });
  assert.equal(savePackageDeal({ ...complete(), status: 'Active' }).status, 'Active');
});

test('rejects invalid prices, deposits, age bands and sales/departure combinations', () => {
  const deal = complete();
  deal.pricing.sharing.twin.earlyBird = 101;
  deal.pricing.deposit = { type: 'fixed', amount: 120 };
  deal.pricing.childBands = [{ id: 'a', minAge: 0, maxAge: 5, price: 20, occupiesPlace: false }, { id: 'b', minAge: 5, maxAge: 11, price: 30, occupiesPlace: true }];
  deal.salesStartDate = '2031-01-01'; deal.salesEndDate = '2031-02-01';
  const invalid = packageDealIssues(deal).invalid.join('; ');
  assert.match(invalid, /early-bird/);
  assert.match(invalid, /deposit/);
  assert.match(invalid, /overlap/);
  assert.match(invalid, /scheduled departure/);
});

test('quota failures leave saved data unchanged', () => {
  let value = null;
  globalThis.localStorage = { getItem: () => value, setItem: (_key, next) => { value = next; } };
  const deal = savePackageDeal(complete());
  const before = value;
  globalThis.localStorage.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  assert.throws(() => updatePackageDeal(deal.id, { title: 'Changed' }), { name: 'QuotaExceededError' });
  assert.equal(value, before);
});

test('duplicates, pauses, resumes and deletes without changing the original deal', () => {
  let value = null;
  globalThis.localStorage = { getItem: () => value, setItem: (_key, next) => { value = next; } };
  const original = savePackageDeal({ ...complete(), status: 'Active' });
  const duplicate = duplicatePackageDeal(original.id);
  assert.notEqual(duplicate.id, original.id);
  assert.equal(duplicate.status, 'Draft');
  assert.equal(updatePackageDeal(original.id, { status: 'Paused' }).status, 'Paused');
  assert.equal(updatePackageDeal(original.id, { status: 'Active' }).status, 'Active');
  deletePackageDeal(duplicate.id);
  assert.deepEqual(getPackageDeals().filter(deal => !deal.isSeed).map(deal => deal.id), [original.id]);
});

test('accepts a sale before the departure range even with a long booking cut-off', () => {
  const deal = complete();
  deal.schedule.dateRangeStart = '2030-02-01';
  deal.schedule.dateRangeEnd = '2030-02-03';
  deal.salesStartDate = '2030-01-01';
  deal.bookingCutoffDays = 30;
  assert.equal(packageDealIssues(deal).invalid.length, 0);
});

test('rejects invalid supplied deadlines even for drafts', () => {
  const deal = blankPackageDeal();
  deal.bookingCutoffDays = -1;
  deal.minimumDecisionDaysBefore = -1;
  assert.match(packageDealIssues(deal).invalid.join('; '), /cut-off/);
  assert.match(packageDealIssues(deal).invalid.join('; '), /decision days/);
});
