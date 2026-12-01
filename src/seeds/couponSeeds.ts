import { lagosToday, offsetDate } from './dealSeeds';
import type { Coupon } from '../utils/couponPricing';

export function resolveCouponSeeds(today: string): Coupon[] {
  const base = { isSeed: true, description: 'Demo offer, subject to local-only checks.', minimumSpend: 100000, dealIds: [], validFrom: offsetDate(today, -30), validTo: offsetDate(today, 365), firstBookingOnly: false, allowDeal: true, allowEarlyBird: true, includeTaxes: false, status: 'Active' as const };
  return [
    { ...base, id: 'coupon-seed-welcome', code: 'WELCOME5', type: 'percentage', value: 5, maximumDiscount: 25000, appliesTo: 'all', firstBookingOnly: true },
    { ...base, id: 'coupon-seed-hotel', code: 'STAY10000', type: 'fixed', value: 10000, appliesTo: 'hotel' },
    { ...base, id: 'coupon-seed-package', code: 'TOUR5', type: 'percentage', value: 5, maximumDiscount: 50000, appliesTo: 'package', allowEarlyBird: false },
  ];
}
export const couponSeeds = resolveCouponSeeds(lagosToday());
