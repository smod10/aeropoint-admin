// Copy this file identically between the admin and customer apps until the backend replaces it.
import type { HotelDealDraft, HotelDealException, MealPlan, Occupancy } from '../services/hotelDealsService';

export type HotelStayFailureCode =
  | 'invalid_input' | 'room_unavailable' | 'offer_unavailable' | 'sales_window' | 'book_ahead'
  | 'check_in_dates' | 'check_in_weekdays' | 'minimum_nights' | 'maximum_nights'
  | 'blackout' | 'no_rooms' | 'availability_missing' | 'capacity_missing' | 'too_many_guests' | 'rate_unavailable';

export type HotelStayFailureReason = {
  code: HotelStayFailureCode;
  message: string;
  date?: string;
  limit?: number;
  allowedWeekdays?: number[];
};

type HotelStayFailure = { error: string; reason: HotelStayFailureReason };
type NightlyRate = { date: string; amount: number; free: boolean };
type RoomQuote = { adults: number; children: number; nightly: NightlyRate[]; total: number };

const whole = (value: number | undefined, min: number) => value !== undefined && Number.isInteger(value) && value >= min;
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const failure = (reason: HotelStayFailureReason): HotelStayFailure => ({ error: reason.message, reason });

function matches(exception: HotelDealException, date: string, roomTypeId: string): boolean {
  if (exception.roomTypeIds !== null && !exception.roomTypeIds.includes(roomTypeId)) return false;
  if (exception.type === 'single-date') return exception.date === date;
  if (date < exception.startDate || date > exception.endDate) return false;
  return exception.type === 'date-range' || exception.daysOfWeek.includes(new Date(`${date}T00:00:00Z`).getUTCDay());
}

function weekdayList(days: number[]): string {
  const names = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  const selected = names.filter((_, index) => days.includes(index));
  if (selected.length < 2) return selected[0] ?? 'no days';
  return `${selected.slice(0, -1).join(', ')} and ${selected[selected.length - 1]}`;
}

function validateStay(deal: HotelDealDraft, roomTypeId: string, checkIn: string, nights: number, roomsRequired: number, today?: string): HotelStayFailure | undefined {
  if (!deal.roomTypes.some(room => room.id === roomTypeId)) return failure({ code: 'room_unavailable', message: 'This room type is not available.' });
  if (!validDate(checkIn) || !whole(nights, 1) || nights > 365 || !whole(roomsRequired, 1) || (today !== undefined && !validDate(today))) {
    return failure({ code: 'invalid_input', message: 'Choose a valid check-in date, 1–365 nights and number of rooms.' });
  }
  if (today !== undefined) {
    if (deal.status !== 'Active') return failure({ code: 'offer_unavailable', message: 'This offer is not currently available.' });
    if (!deal.salesStartDate || !deal.salesEndDate || today < deal.salesStartDate || today > deal.salesEndDate) return failure({ code: 'sales_window', message: 'This offer is not available to book on this date.' });
    const advance = (Date.parse(`${checkIn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000;
    const minimumAdvance = deal.stayRules.bookAtLeastDaysInAdvance ?? 0;
    if (advance < 0) return failure({ code: 'invalid_input', message: 'Check-in cannot be in the past.' });
    if (advance < minimumAdvance) return failure({ code: 'book_ahead', message: `Book at least ${minimumAdvance} ${minimumAdvance === 1 ? 'day' : 'days'} before check-in.`, limit: minimumAdvance });
  }
  const rules = deal.stayRules;
  if (checkIn < rules.validCheckInStartDate || checkIn > rules.validCheckInEndDate) return failure({ code: 'check_in_dates', message: `Check-in must be between ${rules.validCheckInStartDate} and ${rules.validCheckInEndDate}.` });
  if (!rules.allowedCheckInWeekdays.includes(new Date(`${checkIn}T00:00:00Z`).getUTCDay())) return failure({ code: 'check_in_weekdays', message: rules.allowedCheckInWeekdays.length ? `This offer only allows check-in on ${weekdayList(rules.allowedCheckInWeekdays)}.` : 'No check-in days are available for this offer.', allowedWeekdays: [...rules.allowedCheckInWeekdays] });
  if (nights < (rules.minimumNights ?? 1)) return failure({ code: 'minimum_nights', message: `This offer requires at least ${rules.minimumNights} ${rules.minimumNights === 1 ? 'night' : 'nights'}.`, limit: rules.minimumNights });
  if (rules.maximumNights !== undefined && nights > rules.maximumNights) return failure({ code: 'maximum_nights', message: `This offer allows at most ${rules.maximumNights} ${rules.maximumNights === 1 ? 'night' : 'nights'}.`, limit: rules.maximumNights });
  const room = deal.roomTypes.find(item => item.id === roomTypeId)!;
  for (let index = 0; index < nights; index++) {
    const day = new Date(`${checkIn}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + index);
    const date = day.toISOString().slice(0, 10);
    if (date < deal.schedule.dateRangeStart || date > deal.schedule.dateRangeEnd) return failure({ code: 'no_rooms', message: `No rooms available on ${date}.`, date });
    const exception = [...deal.schedule.exceptions].reverse().filter(item => matches(item, date, roomTypeId)).sort((a, b) => ['single-date', 'date-range', 'weekday-range'].indexOf(a.type) - ['single-date', 'date-range', 'weekday-range'].indexOf(b.type))[0];
    if (exception?.closed) return failure({ code: 'blackout', message: `No rooms available on ${date}; this date is closed to bookings.`, date });
    const availableRooms = exception?.roomsAvailablePerNight ?? room.defaultRoomsAvailablePerNight;
    if (availableRooms === undefined) return failure({ code: 'availability_missing', message: `Room availability is not set for ${date}.`, date });
    if (availableRooms < roomsRequired) return failure({ code: 'no_rooms', message: `${roomsRequired === 1 ? 'No' : 'Not enough'} rooms available on ${date}.`, date });
  }
  return undefined;
}

export function quoteHotelStay(deal: HotelDealDraft, roomTypeId: string, checkIn: string, nights: number, adults: number, children: number, mealPlan: MealPlan, roomsRequired = 1, today?: string) {
  if (!whole(adults, 1) || !whole(children, 0)) return failure({ code: 'invalid_input', message: 'Choose a valid number of adults and children.' });
  const invalidStay = validateStay(deal, roomTypeId, checkIn, nights, roomsRequired, today);
  if (invalidStay) return invalidStay;
  const room = deal.roomTypes.find(item => item.id === roomTypeId)!;
  if (!room.maxGuests) return failure({ code: 'capacity_missing', message: 'The maximum number of guests for this room has not been set.' });
  if (adults + children > room.maxGuests) return failure({ code: 'too_many_guests', message: 'Guests exceed this room’s maximum.', limit: room.maxGuests });
  const types: { occupancy: Occupancy; count: number }[] = [{ occupancy: adults === 1 ? 'single' : 'double', count: 1 }];
  if (adults > 2) types.push({ occupancy: 'extra-adult', count: adults - 2 });
  if (children) types.push({ occupancy: 'child', count: children });
  const nightly: NightlyRate[] = [];
  for (let index = 0; index < nights; index++) {
    const day = new Date(`${checkIn}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + index);
    const date = day.toISOString().slice(0, 10);
    const exception = [...deal.schedule.exceptions].reverse().filter(item => matches(item, date, roomTypeId)).sort((a, b) => ['single-date', 'date-range', 'weekday-range'].indexOf(a.type) - ['single-date', 'date-range', 'weekday-range'].indexOf(b.type))[0];
    let amount = 0;
    for (const part of types) {
      const rate = exception?.rates.find(item => item.roomTypeId === roomTypeId && item.occupancy === part.occupancy && item.mealPlan === mealPlan) ?? deal.schedule.defaultRates.find(item => item.roomTypeId === roomTypeId && item.occupancy === part.occupancy && item.mealPlan === mealPlan);
      if (!rate) return failure({ code: 'rate_unavailable', message: `The ${part.occupancy.replaceAll('-', ' ')} rate is not offered with ${mealPlan.replaceAll('-', ' ')} on ${date}.`, date });
      amount += rate.price * part.count;
    }
    if (deal.dealType === 'percentage-off') amount *= 1 - (deal.discount ?? 0) / 100;
    nightly.push({ date, amount, free: false });
  }
  if (deal.dealType === 'free-nights' && whole(deal.stayNights, 2) && whole(deal.payNights, 1) && deal.payNights! < deal.stayNights! && nights >= deal.stayNights!) {
    const count = (deal.stayNights! - deal.payNights!) * (deal.repeatFreeNights ? Math.floor(nights / deal.stayNights!) : 1);
    [...nightly].sort((a, b) => a.amount - b.amount).slice(0, count).forEach(item => { item.free = true; });
  }
  return { nightly, total: nightly.reduce((sum, item) => sum + (item.free ? 0 : item.amount), 0) };
}

export function quoteHotelStayForRooms(deal: HotelDealDraft, roomTypeId: string, checkIn: string, nights: number, adults: number, children: number, mealPlan: MealPlan, roomsRequired: number, today: string) {
  if (!whole(roomsRequired, 1) || roomsRequired > 8 || !whole(adults, 1) || adults > 32 || !whole(children, 0) || children > 32 || adults < roomsRequired) {
    return failure({ code: 'invalid_input', message: 'Choose 1–8 rooms, at most 32 adults and 32 children, and at least one adult per room.' });
  }
  const invalidStay = validateStay(deal, roomTypeId, checkIn, nights, roomsRequired, today);
  if (invalidStay) return invalidStay;
  const room = deal.roomTypes.find(item => item.id === roomTypeId)!;
  if (!room.maxGuests) return failure({ code: 'capacity_missing', message: 'The maximum number of guests for this room has not been set.' });
  if (adults + children > roomsRequired * room.maxGuests) {
    return failure({ code: 'too_many_guests', message: `The selected rooms cannot accommodate ${adults + children} guests.`, limit: room.maxGuests });
  }
  const maxGuests = room.maxGuests;
  const cache = new Map<string, RoomQuote[] | null>();
  const quoteCache = new Map<string, ReturnType<typeof quoteHotelStay>>();
  function allocate(left: number, remainingAdults: number, remainingChildren: number): RoomQuote[] | null {
    if (!left) return remainingAdults === 0 && remainingChildren === 0 ? [] : null;
    if (remainingAdults < left || remainingAdults + remainingChildren > left * maxGuests) return null;
    const key = `${left}:${remainingAdults}:${remainingChildren}`;
    if (cache.has(key)) return cache.get(key) ?? null;
    let best: RoomQuote[] | null = null;
    for (let a = 1; a <= Math.min(remainingAdults - left + 1, maxGuests); a++) {
      for (let c = 0; c <= Math.min(remainingChildren, maxGuests - a); c++) {
        const quoteKey = `${a}:${c}`;
        let quote = quoteCache.get(quoteKey);
        if (!quote) {
          quote = quoteHotelStay(deal, roomTypeId, checkIn, nights, a, c, mealPlan, roomsRequired, today);
          quoteCache.set(quoteKey, quote);
        }
        if ('error' in quote) continue;
        const rest = allocate(left - 1, remainingAdults - a, remainingChildren - c);
        if (!rest) continue;
        const candidate = [{ adults: a, children: c, nightly: quote.nightly, total: quote.total }, ...rest];
        if (!best || candidate.reduce((sum, item) => sum + item.total, 0) < best.reduce((sum, item) => sum + item.total, 0)) best = candidate;
      }
    }
    cache.set(key, best);
    return best;
  }
  const rooms = allocate(roomsRequired, adults, children);
  if (!rooms) return failure({ code: 'rate_unavailable', message: 'The selected guests cannot be accommodated with the available rates for this room and meal plan.' });
  return { rooms, total: rooms.reduce((sum, roomQuote) => sum + roomQuote.total, 0) };
}
