// Copy, keep identical until the back end replaces it.
export type CouponStatus = 'Draft' | 'Active' | 'Paused' | 'Expired';
export type Coupon = {
  id: string; code: string; description: string; type: 'percentage' | 'fixed'; value: number;
  maximumDiscount?: number; minimumSpend: number; appliesTo: 'all' | 'flight' | 'hotel' | 'package' | 'selected';
  dealIds: string[]; validFrom: string; validTo: string; totalLimit?: number; customerLimit?: number;
  firstBookingOnly: boolean; allowDeal: boolean; allowEarlyBird: boolean; includeTaxes: boolean;
  status: CouponStatus; isSeed?: boolean;
};
export type CouponBasket = {
  type: 'flight' | 'hotel' | 'package'; dealId: string; subtotal: number; total: number; date: string;
  email?: string; isDeal: boolean; earlyBird: boolean; currency: string; floor: number;
  totalUses: number; customerUses: number; customerBookings: number;
};
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const nonnegative = (value: number) => Number.isFinite(value) && value >= 0;
const limit = (value: number | undefined) => value === undefined || (Number.isSafeInteger(value) && value > 0);

export function couponIssues(coupon: Coupon): string[] {
  const issues: string[] = [];
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,39}$/.test(coupon.code)) issues.push('Code must contain 3–40 letters, numbers, hyphens or underscores.');
  if (!coupon.description.trim()) issues.push('Enter a description.');
  if (!['percentage', 'fixed'].includes(coupon.type) || !Number.isFinite(coupon.value) || coupon.value <= 0 || (coupon.type === 'percentage' && coupon.value > 100)) issues.push('Enter a valid discount.');
  if (!nonnegative(coupon.minimumSpend) || (coupon.maximumDiscount !== undefined && !nonnegative(coupon.maximumDiscount))) issues.push('Enter valid minimum and maximum amounts.');
  if (!validDate(coupon.validFrom) || !validDate(coupon.validTo) || coupon.validFrom > coupon.validTo) issues.push('Enter an ordered valid date range.');
  if (!limit(coupon.totalLimit) || !limit(coupon.customerLimit)) issues.push('Usage limits must be positive whole numbers.');
  if (!['all', 'flight', 'hotel', 'package', 'selected'].includes(coupon.appliesTo) || (coupon.appliesTo === 'selected' && !coupon.dealIds.some(id => id.trim()))) issues.push('Choose the applicable deals.');
  if (!['Draft', 'Active', 'Paused', 'Expired'].includes(coupon.status)) issues.push('Choose a valid status.');
  return issues;
}

export function calculateCoupon(code: string, coupon: Coupon | undefined, basket: CouponBasket): { discount: number; total: number } | { error: string } {
  const reject = (error: string) => ({ error });
  if (!coupon || code.trim().toUpperCase() !== coupon.code.trim().toUpperCase()) return reject('Coupon code not found.');
  if (couponIssues(coupon).length) return reject('This coupon is not configured correctly.');
  if (!validDate(basket.date) || ![basket.subtotal, basket.total, basket.floor].every(nonnegative) || basket.subtotal > basket.total ||
      ![basket.totalUses, basket.customerUses, basket.customerBookings].every(value => Number.isSafeInteger(value) && value >= 0)) return reject('The basket is invalid.');
  if (basket.currency !== 'NGN') return reject('This coupon is available for NGN bookings only.');
  if (coupon.status !== 'Active') return reject('This coupon is not active.');
  if (basket.date < coupon.validFrom || basket.date > coupon.validTo) return reject('This coupon is not valid on this date.');
  if (coupon.appliesTo !== 'all' && coupon.appliesTo !== basket.type && !(coupon.appliesTo === 'selected' && coupon.dealIds.includes(basket.dealId))) return reject('This coupon does not apply to this booking.');
  if (basket.isDeal && !coupon.allowDeal) return reject('This coupon cannot be combined with a deal price.');
  if (basket.earlyBird && !coupon.allowEarlyBird) return reject('This coupon cannot be combined with an early-bird price.');
  if (basket.total < coupon.minimumSpend) return reject('The booking does not meet the minimum spend.');
  if (coupon.totalLimit !== undefined && basket.totalUses >= coupon.totalLimit) return reject('This coupon has reached its usage limit.');
  if ((coupon.customerLimit !== undefined || coupon.firstBookingOnly) && !basket.email?.trim()) return reject('Enter your email to check this coupon.');
  if (coupon.customerLimit !== undefined && basket.customerUses >= coupon.customerLimit) return reject('You have reached the usage limit for this coupon.');
  if (coupon.firstBookingOnly && basket.customerBookings > 0) return reject('This coupon is for a first booking only.');
  const base = coupon.includeTaxes ? basket.total : basket.subtotal;
  const raw = coupon.type === 'percentage' ? base * coupon.value / 100 : coupon.value;
  const discount = Math.max(0, Math.min(Math.round(raw), Math.floor(base), Math.floor(Math.max(0, basket.total - basket.floor)), coupon.maximumDiscount === undefined ? Infinity : Math.floor(coupon.maximumDiscount)));
  if (!discount) return reject('No discount is available for this booking.');
  return { discount, total: basket.total - discount };
}
