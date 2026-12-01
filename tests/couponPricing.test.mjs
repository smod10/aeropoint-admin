// Copy, keep identical until the back end replaces it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateCoupon, couponIssues } from '../src/utils/couponPricing.ts';
import { resolveCouponSeeds } from '../src/seeds/couponSeeds.ts';
import { deleteCoupon, loadCoupons, quoteLocalCoupon, recordLocalBooking, saveCoupon, saveCouponFloor } from '../src/services/couponStore.ts';

const coupon = { id: 'one', code: 'SAVE', description: 'Offer', type: 'percentage', value: 10, minimumSpend: 0, appliesTo: 'all', dealIds: [], validFrom: '2026-01-01', validTo: '2026-12-31', firstBookingOnly: false, allowDeal: true, allowEarlyBird: true, includeTaxes: false, status: 'Active' };
const basket = { type: 'flight', dealId: 'deal', subtotal: 1005, total: 1205, date: '2026-06-01', email: 'a@example.com', isDeal: true, earlyBird: false, currency: 'NGN', floor: 0, totalUses: 0, customerUses: 0, customerBookings: 0 };
const result = (change = {}, input = {}) => calculateCoupon('save', { ...coupon, ...change }, { ...basket, ...input });
function storage() { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }; }

test('requires a matching valid active code, date, and booking scope', () => {
  assert.match(calculateCoupon('anythinglong', coupon, basket).error, /not found/);
  assert.match(result({ status: 'Draft' }).error, /not active/);
  assert.match(result({}, { date: '2027-01-01' }).error, /date/);
  assert.match(result({ appliesTo: 'hotel' }).error, /does not apply/);
  assert.match(result({ appliesTo: 'selected', dealIds: ['other'] }).error, /does not apply/);
  assert.equal(result({ appliesTo: 'selected', dealIds: ['deal'] }).discount, 101);
  assert.match(result({}, { currency: 'USD' }).error, /NGN/);
});
test('enforces spend, limits, customer identity, first booking and stacking', () => {
  assert.match(result({ minimumSpend: 1206 }).error, /minimum spend/);
  assert.match(result({ totalLimit: 2 }, { totalUses: 2 }).error, /usage limit/);
  assert.match(result({ customerLimit: 1 }, { email: '' }).error, /email/);
  assert.match(result({ customerLimit: 1 }, { customerUses: 1 }).error, /usage limit/);
  assert.match(result({ firstBookingOnly: true }, { customerBookings: 1 }).error, /first booking/);
  assert.match(result({ allowDeal: false }).error, /deal price/);
  assert.match(result({ allowEarlyBird: false }, { earlyBird: true }).error, /early-bird/);
});
test('rounds discounts, applies caps and floor, and handles tax choice', () => {
  assert.deepEqual(result(), { discount: 101, total: 1104 });
  assert.equal(result({ includeTaxes: true }).discount, 121);
  assert.equal(result({ maximumDiscount: 50 }).discount, 50);
  assert.equal(result({ type: 'fixed', value: 10000 }).discount, 1005);
  assert.equal(result({ type: 'fixed', value: 10000, includeTaxes: true }, { floor: 1200 }).discount, 5);
  assert.match(result({}, { floor: 1205 }).error, /No discount/);
  assert.ok(couponIssues({ ...coupon, validTo: '2026-02-30' }).length);
});
test('browser-local usage, case-insensitive uniqueness, seed preservation and deletion', () => {
  const s = storage();
  const seeds = resolveCouponSeeds('2026-06-01');
  assert.equal(seeds.length, 3);
  saveCoupon(s, coupon);
  assert.throws(() => saveCoupon(s, { ...coupon, id: 'two', code: 'save' }), /already exists/);
  const local = { ...basket }; delete local.floor; delete local.totalUses; delete local.customerUses; delete local.customerBookings;
  assert.equal(quoteLocalCoupon(s, 'save', local).result.discount, 101);
  recordLocalBooking(s, 'A@example.com', coupon.id);
  assert.match(quoteLocalCoupon(s, 'SAVE', { ...local, email: 'a@EXAMPLE.com' }).coupon.code, /SAVE/);
  saveCoupon(s, { ...coupon, customerLimit: 1 });
  assert.match(quoteLocalCoupon(s, 'save', local).result.error, /usage limit/);
  saveCouponFloor(s, 1200);
  assert.equal(quoteLocalCoupon(s, 'save', { ...local, email: 'b@example.com' }).result.discount, 5);
  const seed = loadCoupons(s).find(item => item.isSeed);
  saveCoupon(s, { ...seed, description: 'Edited' });
  assert.equal(loadCoupons(s).find(item => item.id === seed.id).description, 'Edited');
  deleteCoupon(s, seed.id);
  assert.equal(loadCoupons(s).some(item => item.id === seed.id), false);
});
test('shared coupon source, seeds and tests are identical', async () => {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const sibling = path.join(path.dirname(root), path.basename(root) === 'aeropoint-admin' ? 'aeropoint-express' : 'aeropoint-admin');
  for (const parts of [['src','utils','couponPricing.ts'], ['src','seeds','couponSeeds.ts'], ['src','services','couponStore.ts'], ['tests','couponPricing.test.mjs']]) {
    assert.deepEqual(await readFile(path.join(root, ...parts)), await readFile(path.join(sibling, ...parts)));
  }
});
