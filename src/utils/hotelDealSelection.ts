import type { HotelDeal, MealPlan } from '../services/hotelDealsService';
import { quoteHotelStayForRooms, type HotelStayFailureReason } from './hotelStayPricing';
import type { HotelSearch } from './hotelDealSearch';

export const hotelSelectionLimits = { nights: 30, rooms: 5, adults: 10, children: 6 } as const;
export const hotelSelectionMessages = {
  invalidDates: 'Choose valid dates, with check-in today or later and check-out after check-in.',
  nights: `Choose a stay of 1–${hotelSelectionLimits.nights} nights.`,
  counts: `Choose 1–${hotelSelectionLimits.rooms} rooms, 1–${hotelSelectionLimits.adults} adults and 0–${hotelSelectionLimits.children} children, with at least one adult per room.`,
  invalidSelection: `Choose valid dates (1–${hotelSelectionLimits.nights} nights), 1–${hotelSelectionLimits.rooms} rooms, 1–${hotelSelectionLimits.adults} adults and 0–${hotelSelectionLimits.children} children, with at least one adult per room.`,
  reset: 'Some selection details were invalid or missing and have been reset.',
  noOptions: 'No room and meal plan is available for this selection.',
  unavailable: "This offer isn't available for your dates.",
} as const;

export type HotelSelection = {
  checkIn: string; checkOut: string; adults: number; children: number; rooms: number;
  roomType: string; mealPlan: MealPlan;
};

const mealPlans: MealPlan[] = ['room-only', 'breakfast', 'half-board', 'full-board'];
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
export const hotelNightsBetween = (start: string, end: string) => (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000;
export function customerHotelFailureMessage(reason: HotelStayFailureReason): string {
  if (reason.code === 'capacity_missing' || reason.code === 'availability_missing') return hotelSelectionMessages.unavailable;
  if (reason.code === 'invalid_input') return hotelSelectionMessages.invalidSelection;
  return reason.message;
}
export function logHotelConfigurationFailure(dealId: string, roomTypeId: string, reason: HotelStayFailureReason): void {
  if (reason.code === 'capacity_missing' || reason.code === 'availability_missing') {
    console.error('Hotel deal configuration:', { dealId, roomTypeId, reason });
  }
}

const selectionKeys = ['checkIn', 'checkOut', 'adults', 'children', 'rooms', 'roomType', 'mealPlan'] as const;
export function completeHotelSelectionParams(params: URLSearchParams): boolean {
  return selectionKeys.every(key => params.getAll(key).length === 1);
}
export function hotelSelectionUrlParams(params: URLSearchParams): URLSearchParams {
  const safe = new URLSearchParams();
  for (const key of selectionKeys) for (const value of params.getAll(key)) safe.append(key, value);
  return safe;
}
export function parseHotelSelectionParams(params: URLSearchParams): HotelSelection | undefined {
  if (!completeHotelSelectionParams(params)) return;
  const adults = params.get('adults') ?? '';
  const children = params.get('children') ?? '';
  const rooms = params.get('rooms') ?? '';
  const mealPlan = mealPlans.find(item => item === params.get('mealPlan'));
  if (![adults, children, rooms].every(value => /^\d+$/.test(value)) || !mealPlan) return;
  return {
    checkIn: params.get('checkIn') ?? '', checkOut: params.get('checkOut') ?? '',
    adults: Number(adults), children: Number(children), rooms: Number(rooms),
    roomType: params.get('roomType') ?? '', mealPlan,
  };
}
export function addHotelDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function selectionParams(selection: HotelSelection): URLSearchParams {
  return new URLSearchParams({
    checkIn: selection.checkIn, checkOut: selection.checkOut, adults: String(selection.adults),
    children: String(selection.children), rooms: String(selection.rooms), roomType: selection.roomType, mealPlan: selection.mealPlan,
  });
}

export function selectionInputError(selection: HotelSelection, today: string): string | undefined {
  if (!validDate(selection.checkIn) || !validDate(selection.checkOut) || selection.checkIn < today || selection.checkOut <= selection.checkIn) return hotelSelectionMessages.invalidDates;
  const nights = hotelNightsBetween(selection.checkIn, selection.checkOut);
  if (nights < 1 || nights > hotelSelectionLimits.nights) return hotelSelectionMessages.nights;
  if (![selection.rooms, selection.adults, selection.children].every(Number.isInteger) ||
      selection.rooms < 1 || selection.rooms > hotelSelectionLimits.rooms || selection.adults < 1 || selection.adults > hotelSelectionLimits.adults ||
      selection.children < 0 || selection.children > hotelSelectionLimits.children || selection.adults < selection.rooms) return hotelSelectionMessages.counts;
}

export function hotelSelectionOptions(deal: HotelDeal, selection: HotelSelection, today: string) {
  const inputError = selectionInputError(selection, today);
  return deal.roomTypes.flatMap(room => mealPlans.filter(mealPlan =>
    deal.schedule.defaultRates.some(rate => rate.roomTypeId === room.id && rate.mealPlan === mealPlan) ||
    deal.schedule.exceptions.some(exception => (exception.roomTypeIds === null || exception.roomTypeIds.includes(room.id)) && exception.rates.some(rate => rate.roomTypeId === room.id && rate.mealPlan === mealPlan)),
  ).map(mealPlan => ({
    room, mealPlan,
    result: inputError ? undefined : quoteHotelStayForRooms(deal, room.id, selection.checkIn, hotelNightsBetween(selection.checkIn, selection.checkOut), selection.adults, selection.children, mealPlan, selection.rooms, today),
  })));
}

const reasonPriority: HotelStayFailureReason['code'][] = [
  'invalid_input', 'offer_unavailable', 'sales_window', 'book_ahead', 'check_in_dates', 'check_in_weekdays',
  'minimum_nights', 'maximum_nights', 'blackout', 'no_rooms', 'availability_missing', 'capacity_missing', 'too_many_guests', 'rate_unavailable', 'room_unavailable',
];

export function selectionFailures(deal: HotelDeal, selection: HotelSelection, today: string, options: ReturnType<typeof hotelSelectionOptions>): (HotelStayFailureReason & { roomName?: string })[] {
  const failures: (HotelStayFailureReason & { roomName?: string })[] = [];
  for (const option of options) {
    let result = option.result;
    if (!result || !('reason' in result)) continue;
    // Reveal independent rules without changing the quote or treating a failed allocation as decisive.
    const relaxed = structuredClone(deal);
    for (let attempt = 0; attempt < 8 && result && 'reason' in result; attempt++) {
      const reason = result.reason;
      const roomSpecific = ['room_unavailable', 'blackout', 'no_rooms', 'availability_missing', 'capacity_missing', 'too_many_guests', 'rate_unavailable'].includes(reason.code);
      failures.push({ ...reason, ...(roomSpecific ? { roomName: option.room.name } : {}) });
      switch (reason.code) {
        case 'offer_unavailable': relaxed.status = 'Active'; break;
        case 'sales_window': relaxed.salesStartDate = today; relaxed.salesEndDate = today; break;
        case 'book_ahead': relaxed.stayRules.bookAtLeastDaysInAdvance = 0; break;
        case 'check_in_dates': relaxed.stayRules.validCheckInStartDate = selection.checkIn; relaxed.stayRules.validCheckInEndDate = selection.checkIn; break;
        case 'check_in_weekdays': relaxed.stayRules.allowedCheckInWeekdays = [0, 1, 2, 3, 4, 5, 6]; break;
        case 'minimum_nights': relaxed.stayRules.minimumNights = 1; break;
        case 'maximum_nights': relaxed.stayRules.maximumNights = hotelSelectionLimits.nights; break;
        default: result = undefined; continue;
      }
      result = quoteHotelStayForRooms(relaxed, option.room.id, selection.checkIn, hotelNightsBetween(selection.checkIn, selection.checkOut), selection.adults, selection.children, option.mealPlan, selection.rooms, today);
    }
  }
  return failures.filter((reason, index) => failures.findIndex(item => item.code === reason.code && item.message === reason.message && item.roomName === reason.roomName) === index)
    .sort((a, b) => reasonPriority.indexOf(a.code) - reasonPriority.indexOf(b.code));
}

export function readHotelSelection(deal: HotelDeal, params: URLSearchParams, search: HotelSearch | undefined, today: string) {
  const defaultNights = Math.max(1, Math.min(hotelSelectionLimits.nights, deal.stayRules.minimumNights ?? 1));
  const earliest = addHotelDays(today, Math.max(0, deal.stayRules.bookAtLeastDaysInAdvance ?? 0));
  const defaultCheckIn = deal.stayRules.validCheckInStartDate > earliest ? deal.stayRules.validCheckInStartDate : earliest;
  const hasParams = selectionKeys.some(key => params.has(key));
  let reset = false;
  const get = (key: string, fallback: string | number | undefined) => params.has(key) ? params.get(key) ?? '' : hasParams ? undefined : fallback;
  const date = (key: string, fallback: string | undefined, defaultValue: string) => {
    const raw = get(key, fallback);
    if (typeof raw === 'string' && validDate(raw) && raw >= today) return raw;
    if (raw !== undefined || hasParams) reset = true;
    return defaultValue;
  };
  const count = (key: string, fallback: number | undefined, defaultValue: number, min: number, max: number) => {
    const raw = get(key, fallback);
    const value = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (Number.isInteger(value) && value >= min && value <= max) return value;
    if (raw !== undefined || hasParams) reset = true;
    return defaultValue;
  };
  let checkIn = date('checkIn', search?.checkInDate, defaultCheckIn);
  if (!validDate(addHotelDays(checkIn, defaultNights))) {
    checkIn = defaultCheckIn;
    reset = true;
  }
  let checkOut = date('checkOut', search?.checkOutDate, addHotelDays(checkIn, defaultNights));
  const length = hotelNightsBetween(checkIn, checkOut);
  if (length < 1 || length > hotelSelectionLimits.nights || length < (deal.stayRules.minimumNights ?? 1) || (deal.stayRules.maximumNights !== undefined && length > deal.stayRules.maximumNights)) {
    checkOut = addHotelDays(checkIn, defaultNights);
    reset = true;
  }
  const rooms = count('rooms', search?.rooms, 1, 1, hotelSelectionLimits.rooms);
  let adults = count('adults', search?.adults, 2, 1, hotelSelectionLimits.adults);
  const children = count('children', search?.children, 0, 0, hotelSelectionLimits.children);
  if (adults < rooms) { adults = rooms; reset = true; }
  const roomValue = get('roomType', undefined);
  const mealValue = get('mealPlan', undefined);
  const roomType = typeof roomValue === 'string' ? roomValue : '';
  const mealPlan = mealPlans.find(item => item === mealValue) ?? 'room-only';
  let selection: HotelSelection = { checkIn, checkOut, rooms, adults, children, roomType, mealPlan };
  const options = hotelSelectionOptions(deal, selection, today);
  const specifiedOption = options.find(option => option.room.id === roomType && option.mealPlan === mealValue);
  const missingOrUnknown = !specifiedOption;
  if (missingOrUnknown) {
    const first = options.find(option => option.result && !('error' in option.result)) ?? options[0];
    if (first) selection = { ...selection, roomType: first.room.id, mealPlan: first.mealPlan };
    if (roomValue !== undefined || mealValue !== undefined || hasParams) reset = true;
  }
  return { selection, notice: reset ? hotelSelectionMessages.reset : '' };
}
