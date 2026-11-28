import { packageSharingTypes } from '../types/packageDeal';
import type { PackageDeal, PackageDealDraft } from '../types/packageDeal';
import { packageDateOffset } from '../utils/packageDealPricing';
import { dealSeeds } from '../seeds/dealSeeds';
import { readSeededDeals, writeSeededDeals } from '../seeds/seedStorage';

const storageKey = 'aeropoint-package-deals';
export const packageDealId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
export const commonPackageInclusions = ['Flights', 'Accommodation', 'Breakfast', 'Transfers', 'Guided tours', 'Airport shuttle'];
export const commonPackageExclusions = ['Visa fees', 'Travel insurance', 'Meals', 'Personal expenses', 'Tips'];

export function blankPackageDeal(): PackageDealDraft {
  return {
    title: '', description: '', destination: '', departureCity: '', meetingPoint: '', photos: [], coverPhotoId: '',
    itinerary: [], inclusions: [], exclusions: [], cancellationScale: [], visaNotes: '', passportNotes: '',
    salesStartDate: '', salesEndDate: '', featured: false, displayOrder: 0, status: 'Draft', currency: 'NGN',
    schedule: { dateRangeStart: '', dateRangeEnd: '', daysOfWeek: [], exceptions: [] },
    pricing: {
      sharing: { single: { enabled: false }, twin: { enabled: false }, triple: { enabled: false }, quad: { enabled: false } },
      childBands: [], earlyBirdBookBy: '', deposit: { type: 'fixed' }, balanceDueDaysBefore: 45,
    },
    minimumTravellers: 1, minimumDecisionDaysBefore: 30, bookingCutoffDays: 0,
  };
}

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const whole = (value: number | undefined, min: number): value is number => value !== undefined && Number.isSafeInteger(value) && value >= min;
const amount = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value >= 0;

export function packageDealIssues(deal: PackageDealDraft): { missing: string[]; invalid: string[] } {
  const missing: string[] = [];
  const invalid: string[] = [];
  if (!deal.title.trim()) missing.push('Title');
  if (!deal.description.trim()) missing.push('Description');
  if (!deal.photos.some(photo => photo.id === deal.coverPhotoId)) missing.push('Cover image');
  if (deal.photos.length > 10) invalid.push('Gallery must contain at most 10 images');
  if (!deal.itinerary.length || deal.itinerary.some(item => !whole(item.day, 1) || !item.title.trim() || !item.description.trim())) missing.push('Complete day-by-day itinerary');
  if (new Set(deal.itinerary.map(item => item.day).filter(day => day !== undefined)).size !== deal.itinerary.filter(item => item.day !== undefined).length) invalid.push('Itinerary day numbers must be unique');
  if ((deal.durationDays !== undefined && !whole(deal.durationDays, 1)) || (deal.durationNights !== undefined && !whole(deal.durationNights, 0))) invalid.push('Duration must use valid days and nights');
  if (deal.durationDays !== undefined && deal.durationNights !== undefined && deal.durationNights > deal.durationDays) invalid.push('Nights cannot exceed days');
  const enabled = packageSharingTypes.filter(type => deal.pricing.sharing[type].enabled && amount(deal.pricing.sharing[type].standard));
  if (!enabled.length) missing.push('At least one enabled room-sharing price');
  for (const type of packageSharingTypes) {
    const option = deal.pricing.sharing[type];
    if ((option.standard !== undefined && !amount(option.standard)) || (option.earlyBird !== undefined && !amount(option.earlyBird))) invalid.push(`Valid ${type} prices`);
    if (option.earlyBird !== undefined && (option.standard === undefined || option.earlyBird > option.standard)) invalid.push(`${type} early-bird price must not exceed its standard price`);
  }
  if (packageSharingTypes.some(type => deal.pricing.sharing[type].earlyBird !== undefined) && !deal.pricing.earlyBirdBookBy) missing.push('Early-bird book-by date');
  if (deal.pricing.earlyBirdBookBy && !validDate(deal.pricing.earlyBirdBookBy)) invalid.push('Valid early-bird book-by date');
  for (const band of deal.pricing.childBands) {
    if (band.minAge === undefined || band.price === undefined) missing.push('Complete child age bands and prices');
    if ((band.minAge !== undefined && !whole(band.minAge, 0)) || (band.maxAge !== undefined && (!whole(band.maxAge, 0) || (band.minAge !== undefined && band.maxAge < band.minAge))) || (band.price !== undefined && !amount(band.price))) invalid.push('Valid child age ranges and prices');
  }
  for (let i = 0; i < deal.pricing.childBands.length; i++) for (let j = i + 1; j < deal.pricing.childBands.length; j++) {
    const a = deal.pricing.childBands[i], b = deal.pricing.childBands[j];
    if (a.minAge !== undefined && b.minAge !== undefined && a.minAge <= (b.maxAge ?? Infinity) && b.minAge <= (a.maxAge ?? Infinity)) invalid.push('Child age bands must not overlap');
  }
  if (deal.pricing.childBands.length && deal.pricing.maxChildrenPerAdult === undefined) missing.push('Maximum children per adult');
  if (deal.pricing.maxChildrenPerAdult !== undefined && !whole(deal.pricing.maxChildrenPerAdult, 0)) invalid.push('Valid maximum children per adult');
  const deposit = deal.pricing.deposit;
  if (deposit.amount === undefined) missing.push('Deposit amount');
  else if (!amount(deposit.amount) || (deposit.type === 'percentage' && deposit.amount > 100)) invalid.push('Valid deposit amount or percentage');
  if (deposit.type === 'fixed' && amount(deposit.amount)) {
    const prices = [...enabled.flatMap(type => [deal.pricing.sharing[type].standard, deal.pricing.sharing[type].earlyBird]),
      ...deal.pricing.childBands.map(band => band.price),
      ...deal.schedule.exceptions.flatMap(exception => [...Object.values(exception.standardPrices), ...Object.values(exception.earlyBirdPrices)])];
    if (prices.some(price => amount(price) && price < deposit.amount!)) invalid.push('Fixed deposit cannot exceed any offered per-person price');
  }
  if (deal.pricing.balanceDueDaysBefore === undefined) missing.push('Balance due days');
  else if (!whole(deal.pricing.balanceDueDaysBefore, 0)) invalid.push('Valid balance due days');
  if (deal.minimumTravellers === undefined || deal.minimumDecisionDaysBefore === undefined) missing.push('Departure minimum and decision days');
  if ((deal.minimumTravellers !== undefined && !whole(deal.minimumTravellers, 1)) || (deal.minimumDecisionDaysBefore !== undefined && !whole(deal.minimumDecisionDaysBefore, 0))) invalid.push('Valid departure minimum and decision days');
  if (deal.maximumGroupSize === undefined) missing.push('Maximum group size');
  else if (!whole(deal.maximumGroupSize, 1)) invalid.push('Valid maximum group size');
  if (whole(deal.minimumTravellers, 1) && whole(deal.maximumGroupSize, 1) && deal.minimumTravellers > deal.maximumGroupSize) invalid.push('Minimum travellers cannot exceed maximum group size');
  if (deal.bookingCutoffDays === undefined) missing.push('Booking cut-off days');
  else if (!whole(deal.bookingCutoffDays, 0)) invalid.push('Valid booking cut-off days');
  if (!deal.cancellationScale.length || deal.cancellationScale.some(tier => tier.daysBefore === undefined || tier.chargePercent === undefined)) missing.push('Complete cancellation scale');
  if (deal.cancellationScale.some(tier => (tier.daysBefore !== undefined && !whole(tier.daysBefore, 0)) || (tier.chargePercent !== undefined && (!amount(tier.chargePercent) || tier.chargePercent > 100)))) invalid.push('Valid cancellation days and percentage (0–100)');
  if (new Set(deal.cancellationScale.map(tier => tier.daysBefore).filter(value => value !== undefined)).size !== deal.cancellationScale.filter(tier => tier.daysBefore !== undefined).length) invalid.push('Cancellation thresholds must be unique');
  const start = deal.schedule.dateRangeStart, end = deal.schedule.dateRangeEnd;
  if (!start || !end || !deal.schedule.daysOfWeek.length) missing.push('Departure date range and weekdays');
  if ((start && !validDate(start)) || (end && !validDate(end)) || (start && end && start > end)) invalid.push('Valid departure date range');
  if (deal.schedule.defaultSeats === undefined) missing.push('Seats per departure');
  else if (!whole(deal.schedule.defaultSeats, 0)) invalid.push('Valid non-negative seats per departure');
  if (!deal.salesStartDate || !deal.salesEndDate) missing.push('Sales window');
  if ((deal.salesStartDate && !validDate(deal.salesStartDate)) || (deal.salesEndDate && !validDate(deal.salesEndDate)) || (deal.salesStartDate && deal.salesEndDate && deal.salesStartDate > deal.salesEndDate)) invalid.push('Valid sales window');
  if (validDate(start) && validDate(end) && start <= end && validDate(deal.salesStartDate) && whole(deal.bookingCutoffDays, 0) && deal.schedule.daysOfWeek.length) {
    const earliestBooking = packageDateOffset(deal.salesStartDate, deal.bookingCutoffDays);
    const first = earliestBooking > start ? earliestBooking : start;
    let possible = false;
    for (let offset = 0; earliestBooking && offset < 7; offset++) {
      const date = packageDateOffset(first, offset);
      if (date && date <= end && deal.schedule.daysOfWeek.includes(new Date(`${date}T00:00:00Z`).getUTCDay())) possible = true;
    }
    if (!possible) invalid.push('Sales window and booking cut-off must allow a scheduled departure');
  }
  for (const exception of deal.schedule.exceptions) {
    const from = exception.type === 'single-date' ? exception.date : exception.startDate;
    const to = exception.type === 'single-date' ? exception.date : exception.endDate;
    if (!from || !to || (exception.type === 'weekday-range' && !exception.daysOfWeek.length)) missing.push('Complete schedule exceptions');
    if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to) || (validDate(start) && validDate(end) && from && to && (from < start || to > end)) ||
        (exception.seats !== undefined && !whole(exception.seats, 0)) || (exception.balanceDueDaysBefore !== undefined && !whole(exception.balanceDueDaysBefore, 0)) ||
        (exception.earlyBirdBookBy && !validDate(exception.earlyBirdBookBy))) invalid.push('Valid schedule exception dates and overrides');
    for (const type of packageSharingTypes) {
      const standard = exception.standardPrices[type] ?? deal.pricing.sharing[type].standard;
      const early = exception.earlyBirdPrices[type] ?? deal.pricing.sharing[type].earlyBird;
      if ((exception.standardPrices[type] !== undefined && !amount(exception.standardPrices[type])) ||
          (exception.earlyBirdPrices[type] !== undefined && !amount(exception.earlyBirdPrices[type])) ||
          (early !== undefined && (standard === undefined || early > standard))) invalid.push('Exception early-bird prices must not exceed their standard prices');
      if (early !== undefined && !exception.earlyBirdBookBy && !deal.pricing.earlyBirdBookBy) missing.push('Early-bird book-by date for exceptions');
    }
  }
  return { missing: [...new Set(missing)], invalid: [...new Set(invalid)] };
}

export function getPackageDeals(): PackageDeal[] {
  const parsed = readSeededDeals<PackageDeal>(localStorage, storageKey, dealSeeds.packages);
  if (parsed.some(item => !item || typeof item !== 'object' || !('schedule' in item) || !('pricing' in item))) throw new Error('Package deals storage is invalid. The saved data has not been changed.');
  return parsed;
}

function assertValid(deal: PackageDealDraft): void {
  const issues = packageDealIssues(deal);
  if (issues.invalid.length) throw new Error(`Correct: ${issues.invalid.join('; ')}.`);
  if (deal.status === 'Active' && issues.missing.length) throw new Error(`Cannot activate. Complete: ${issues.missing.join('; ')}.`);
}

export function savePackageDeal(deal: PackageDealDraft): PackageDeal {
  assertValid(deal);
  const now = new Date().toISOString();
  const full = { ...deal, id: `package-deal-${packageDealId()}`, createdAt: now, updatedAt: now };
  writeSeededDeals(localStorage, storageKey, dealSeeds.packages, [...getPackageDeals(), full]);
  return full;
}

export function updatePackageDeal(id: string, updates: Partial<PackageDeal>): PackageDeal {
  const deals = getPackageDeals();
  const index = deals.findIndex(deal => deal.id === id);
  if (index < 0) throw new Error('Package deal not found.');
  const updated = { ...deals[index], ...updates, updatedAt: new Date().toISOString() };
  assertValid(updated);
  deals[index] = updated;
  writeSeededDeals(localStorage, storageKey, dealSeeds.packages, deals);
  return updated;
}

export function duplicatePackageDeal(id: string): PackageDeal {
  const deal = getPackageDeals().find(item => item.id === id);
  if (!deal) throw new Error('Package deal not found.');
  const draft = { ...deal };
  delete draft.isSeed;
  return savePackageDeal({ ...draft, title: `${deal.title} (copy)`, status: 'Draft', featured: false });
}

export function deletePackageDeal(id: string): void {
  writeSeededDeals(localStorage, storageKey, dealSeeds.packages, getPackageDeals().filter(deal => deal.id !== id));
}
