import { couponSeeds } from '../seeds/couponSeeds';
import { readSeededDeals, writeSeededDeals } from '../seeds/seedStorage';
import { calculateCoupon, couponIssues, type Coupon, type CouponBasket } from '../utils/couponPricing';

export const couponKey = 'aeropoint-coupons';
export const couponFloorKey = 'aeropoint-coupon-floor';
const ledgerKey = 'aeropoint-coupon-bookings';
type LedgerEntry = { email: string; couponId?: string };
export const loadCoupons = (storage: Storage) => readSeededDeals(storage, couponKey, couponSeeds);
export function saveCoupon(storage: Storage, coupon: Coupon) {
  const issues = couponIssues(coupon);
  if (issues.length) throw new Error(issues.join(' '));
  const all = loadCoupons(storage);
  if (all.some(item => item.id !== coupon.id && item.code.trim().toUpperCase() === coupon.code.trim().toUpperCase())) throw new Error('Coupon code already exists.');
  const exists = all.some(item => item.id === coupon.id);
  writeSeededDeals(storage, couponKey, couponSeeds, exists ? all.map(item => item.id === coupon.id ? coupon : item) : [coupon, ...all]);
}
export function deleteCoupon(storage: Storage, id: string) {
  const all = loadCoupons(storage);
  if (!all.some(item => item.id === id)) throw new Error('Coupon not found.');
  writeSeededDeals(storage, couponKey, couponSeeds, all.filter(item => item.id !== id));
}
export function loadCouponFloor(storage: Storage): number {
  const raw = storage.getItem(couponFloorKey);
  if (raw === null) return 0;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || raw.trim() === '') throw new Error('Coupon floor storage is invalid.');
  return value;
}
export function saveCouponFloor(storage: Storage, floor: number) {
  if (!Number.isFinite(floor) || floor < 0) throw new Error('Enter a valid non-negative floor.');
  storage.setItem(couponFloorKey, String(floor));
}
function readLedger(storage: Storage): LedgerEntry[] {
  const raw = storage.getItem(ledgerKey);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(item => item && typeof item.email === 'string' && (item.couponId === undefined || typeof item.couponId === 'string'))) throw new Error('Coupon usage storage is invalid.');
  return parsed;
}
export type LocalBasket = Omit<CouponBasket, 'floor' | 'totalUses' | 'customerUses' | 'customerBookings'>;
export function quoteLocalCoupon(storage: Storage, code: string, basket: LocalBasket) {
  const coupon = loadCoupons(storage).find(item => item.code.trim().toUpperCase() === code.trim().toUpperCase());
  const ledger = readLedger(storage);
  const email = basket.email?.trim().toLowerCase() ?? '';
  const result = calculateCoupon(code, coupon, { ...basket, floor: loadCouponFloor(storage), totalUses: ledger.filter(item => item.couponId === coupon?.id).length, customerUses: email ? ledger.filter(item => item.email === email && item.couponId === coupon?.id).length : 0, customerBookings: email ? ledger.filter(item => item.email === email).length : 0 });
  return { result, coupon };
}
export function recordLocalBooking(storage: Storage, email: string, couponId?: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) throw new Error('Enter an email to record this booking.');
  storage.setItem(ledgerKey, JSON.stringify([...readLedger(storage), { email: normalized, ...(couponId ? { couponId } : {}) }]));
}
