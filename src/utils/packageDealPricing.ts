// Shared pricing file. Keep identical in aeropoint-admin and aeropoint-express until the back end replaces it.
export type PackageDealStatus = 'Draft' | 'Active' | 'Paused' | 'Expired';
export type PackageSharing = 'single' | 'twin' | 'triple' | 'quad';
export type PackageExceptionType = 'single-date' | 'date-range' | 'weekday-range';
export const packageSharingTypes: PackageSharing[] = ['single', 'twin', 'triple', 'quad'];
export const packageSharingPlaces: Record<PackageSharing, number> = { single: 1, twin: 2, triple: 3, quad: 4 };

export interface PackageChildBand {
  id: string;
  minAge?: number;
  maxAge?: number;
  price?: number;
  occupiesPlace: boolean;
}

export interface PackageDealException {
  id: string;
  type: PackageExceptionType;
  date: string;
  startDate: string;
  endDate: string;
  daysOfWeek: number[];
  seats?: number;
  standardPrices: Partial<Record<PackageSharing, number>>;
  earlyBirdPrices: Partial<Record<PackageSharing, number>>;
  earlyBirdBookBy: string;
  balanceDueDaysBefore?: number;
  closed: boolean;
  note: string;
}

export interface PackageDealDraft {
  title: string;
  description: string;
  destination: string;
  departureCity: string;
  meetingPoint: string;
  durationDays?: number;
  durationNights?: number;
  photos: { id: string; src: string; alt: string }[];
  coverPhotoId: string;
  itinerary: { id: string; day?: number; title: string; description: string }[];
  inclusions: string[];
  exclusions: string[];
  cancellationScale: { id: string; daysBefore?: number; chargePercent?: number }[];
  visaNotes: string;
  passportNotes: string;
  salesStartDate: string;
  salesEndDate: string;
  featured: boolean;
  displayOrder: number;
  status: PackageDealStatus;
  currency: 'NGN';
  schedule: {
    dateRangeStart: string;
    dateRangeEnd: string;
    daysOfWeek: number[];
    defaultSeats?: number;
    exceptions: PackageDealException[];
  };
  pricing: {
    sharing: Record<PackageSharing, { enabled: boolean; standard?: number; earlyBird?: number }>;
    childBands: PackageChildBand[];
    maxChildrenPerAdult?: number;
    earlyBirdBookBy: string;
    deposit: { type: 'fixed' | 'percentage'; amount?: number };
    balanceDueDaysBefore?: number;
  };
  minimumTravellers?: number;
  minimumDecisionDaysBefore?: number;
  maximumGroupSize?: number;
  bookingCutoffDays?: number;
}

export interface PackageDeal extends PackageDealDraft {
  id: string;
  isSeed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PackageQuoteRoom = { sharing: PackageSharing; adults: number; childrenAges: number[] };
export type PackageQuoteRequest = { departureDate: string; bookingDate: string; rooms: PackageQuoteRoom[] };
export type PackageFailureCode = 'invalid_input' | 'offer_unavailable' | 'sales_window' | 'departure_dates' | 'departure_weekdays' | 'closed' | 'no_seats' | 'group_size' | 'booking_cutoff' | 'room_unavailable' | 'room_mix' | 'child_age' | 'children_per_adult' | 'configuration';
export type PackageFailure = { error: string; reason: { code: PackageFailureCode; message: string; date?: string; limit?: number; detail?: string } };

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const whole = (value: number | undefined, min: number): value is number => value !== undefined && Number.isSafeInteger(value) && value >= min;
const money = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value >= 0;
const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const failure = (code: PackageFailureCode, message: string, context: { date?: string; limit?: number; detail?: string } = {}): PackageFailure => ({ error: message, reason: { code, message, ...context } });
const configuration = (detail: string) => failure('configuration', 'This offer is not available for your selection.', { detail });

export function packageDateOffset(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  if (!Number.isFinite(value.getTime()) || value.getUTCFullYear() < 0 || value.getUTCFullYear() > 9999) return '';
  return value.toISOString().slice(0, 10);
}

function exceptionMatches(exception: PackageDealException, date: string): boolean {
  if (exception.type === 'single-date') return exception.date === date;
  if (date < exception.startDate || date > exception.endDate) return false;
  return exception.type === 'date-range' || exception.daysOfWeek.includes(new Date(`${date}T00:00:00Z`).getUTCDay());
}

export function packageDepartureException(deal: PackageDealDraft, date: string): PackageDealException | undefined {
  return [...deal.schedule.exceptions].reverse().filter(exception => exceptionMatches(exception, date))
    .sort((a, b) => ['single-date', 'date-range', 'weekday-range'].indexOf(a.type) - ['single-date', 'date-range', 'weekday-range'].indexOf(b.type))[0];
}

export function quotePackageDeal(deal: PackageDealDraft, request: PackageQuoteRequest, options: { preview?: boolean } = {}) {
  const { departureDate, bookingDate, rooms } = request;
  if (!validDate(departureDate) || !validDate(bookingDate) || !Array.isArray(rooms) || !rooms.length ||
      rooms.some(room => !room || !Object.hasOwn(packageSharingPlaces, room.sharing) || !whole(room.adults, 0) || !Array.isArray(room.childrenAges) || room.childrenAges.some(age => !whole(age, 0)))) {
    return failure('invalid_input', 'Choose valid dates, rooms and traveller ages.');
  }
  if (rooms.some(room => room.adults < 1)) return failure('room_mix', 'Every room must include at least one adult.');
  if (!options.preview && deal.status !== 'Active') return failure('offer_unavailable', 'This offer is not currently available.');
  if (!validDate(deal.salesStartDate) || !validDate(deal.salesEndDate) || deal.salesStartDate > deal.salesEndDate) return configuration('Set a valid sales window.');
  if (bookingDate < deal.salesStartDate || bookingDate > deal.salesEndDate) return failure('sales_window', 'This offer is not available to book on this date.');
  if (!validDate(deal.schedule.dateRangeStart) || !validDate(deal.schedule.dateRangeEnd) || deal.schedule.dateRangeStart > deal.schedule.dateRangeEnd || !deal.schedule.daysOfWeek.length) return configuration('Set a valid departure schedule and weekdays.');
  if (departureDate < deal.schedule.dateRangeStart || departureDate > deal.schedule.dateRangeEnd) return failure('departure_dates', 'This tour does not depart on the selected date.', { date: departureDate });
  const weekday = new Date(`${departureDate}T00:00:00Z`).getUTCDay();
  if (!deal.schedule.daysOfWeek.includes(weekday)) {
    const names = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
    const days = names.filter((_, index) => deal.schedule.daysOfWeek.includes(index));
    const list = days.length > 1 ? `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}` : days[0];
    return failure('departure_weekdays', `This tour departs only on ${list}.`, { date: departureDate });
  }
  if (!whole(deal.bookingCutoffDays, 0)) return configuration('Set a valid booking cut-off.');
  const bookingDeadline = packageDateOffset(departureDate, -deal.bookingCutoffDays);
  if (!bookingDeadline) return configuration('Set a valid booking cut-off.');
  if (bookingDate > bookingDeadline) return failure('booking_cutoff', 'Booking closed for this departure.', { date: departureDate });
  const exception = packageDepartureException(deal, departureDate);
  if (exception?.closed) return failure('closed', 'This departure is not available.', { date: departureDate });
  const seats = exception?.seats ?? deal.schedule.defaultSeats;
  if (!whole(seats, 0)) return configuration('Set seats per departure.');
  const adults = rooms.reduce((sum, room) => sum + room.adults, 0);
  const children = rooms.reduce((sum, room) => sum + room.childrenAges.length, 0);
  const travellers = adults + children;
  if (travellers > seats) return failure('no_seats', `Not enough seats on ${departureDate}.`, { date: departureDate, limit: seats });
  if (!whole(deal.maximumGroupSize, 1)) return configuration('Set the maximum group size.');
  if (travellers > deal.maximumGroupSize) return failure('group_size', `The maximum group size is ${deal.maximumGroupSize} travellers.`, { limit: deal.maximumGroupSize });
  if (!whole(deal.minimumTravellers, 1) || !whole(deal.minimumDecisionDaysBefore, 0)) return configuration('Set the departure minimum and decision deadline.');
  if (children && !whole(deal.pricing.maxChildrenPerAdult, 0)) return configuration('Set the maximum children per adult.');
  if (children > adults * (deal.pricing.maxChildrenPerAdult ?? 0)) return failure('children_per_adult', `A maximum of ${deal.pricing.maxChildrenPerAdult} children per adult applies.`, { limit: deal.pricing.maxChildrenPerAdult });
  const balanceDays = exception?.balanceDueDaysBefore ?? deal.pricing.balanceDueDaysBefore;
  if (!whole(balanceDays, 0)) return configuration('Set the balance due days.');
  const balanceDueDate = packageDateOffset(departureDate, -balanceDays);
  const minimumDecisionDate = packageDateOffset(departureDate, -deal.minimumDecisionDaysBefore);
  if (!balanceDueDate || !minimumDecisionDate) return configuration('Set valid departure deadlines.');
  const deposit = deal.pricing.deposit;
  if (!money(deposit.amount) || (deposit.type === 'percentage' && deposit.amount > 100)) return configuration('Set a valid deposit.');
  const earlyBookBy = exception?.earlyBirdBookBy || deal.pricing.earlyBirdBookBy;
  if (earlyBookBy && !validDate(earlyBookBy)) return configuration('Set a valid early-bird book-by date.');

  const processed: { sharing: PackageSharing; adults: number; children: { age: number; price: number; occupiesPlace: boolean }[]; places: number; adultPrice: number; earlyBird: boolean; total: number; deposit: number }[] = [];
  for (const room of rooms) {
    const sharing = deal.pricing.sharing[room.sharing];
    if (!sharing?.enabled) return failure('room_unavailable', 'This room type is not offered.');
    const standard = exception?.standardPrices[room.sharing] ?? sharing.standard;
    const early = exception?.earlyBirdPrices[room.sharing] ?? sharing.earlyBird;
    if (standard === undefined) return failure('room_unavailable', 'This room type is not offered.');
    if (!money(standard) || (early !== undefined && (!money(early) || early > standard))) return configuration(`Set valid standard and early-bird prices for ${room.sharing}.`);
    if (early !== undefined && !earlyBookBy) return configuration('Set an early-bird book-by date.');
    const earlyBird = early !== undefined && !!earlyBookBy && bookingDate <= earlyBookBy;
    const adultPrice = earlyBird ? early : standard;
    const childPrices: { age: number; price: number; occupiesPlace: boolean }[] = [];
    for (const age of room.childrenAges) {
      const bands = deal.pricing.childBands.filter(band => whole(band.minAge, 0) && age >= band.minAge && (band.maxAge === undefined || age <= band.maxAge));
      if (!bands.length) return failure('child_age', `No child price is available for age ${age}.`);
      if (bands.length > 1 || !money(bands[0].price)) return configuration(`Set one valid child price band for age ${age}.`);
      childPrices.push({ age, price: bands[0].price, occupiesPlace: bands[0].occupiesPlace });
    }
    const places = room.adults + childPrices.filter(child => child.occupiesPlace).length;
    const total = round(room.adults * adultPrice + childPrices.reduce((sum, child) => sum + child.price, 0));
    const perPersonDeposit = (price: number) => deposit.type === 'percentage' ? round(price * deposit.amount! / 100) : deposit.amount!;
    if (perPersonDeposit(adultPrice) > adultPrice || childPrices.some(child => perPersonDeposit(child.price) > child.price)) return configuration('The deposit cannot exceed any traveller’s price.');
    const roomDeposit = round(room.adults * perPersonDeposit(adultPrice) + childPrices.reduce((sum, child) => sum + perPersonDeposit(child.price), 0));
    processed.push({ sharing: room.sharing, adults: room.adults, children: childPrices, places, adultPrice, earlyBird, total, deposit: roomDeposit });
  }
  const needed = processed.reduce((sum, room) => sum + packageSharingPlaces[room.sharing], 0);
  const assigned = processed.reduce((sum, room) => sum + room.places, 0);
  if (needed !== assigned && rooms.length > 1) return failure('room_mix', 'Choose rooms with places for everyone in your group.');
  const incomplete = processed.find(room => room.places !== packageSharingPlaces[room.sharing]);
  if (incomplete) {
    const size = packageSharingPlaces[incomplete.sharing];
    return failure('room_mix', `Every ${incomplete.sharing} room needs ${size === 1 ? 'one person' : `${size} people`}. Choose a different room mix.`);
  }
  const total = round(processed.reduce((sum, room) => sum + room.total, 0));
  const depositTotal = round(processed.reduce((sum, room) => sum + room.deposit, 0));
  return {
    rooms: processed, adults, children, travellers, total, deposit: depositTotal, balance: round(total - depositTotal),
    balanceDueDate, minimumTravellers: deal.minimumTravellers, minimumDecisionDate,
  };
}
