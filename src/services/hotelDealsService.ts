import { dealSeeds } from '../seeds/dealSeeds';
import { readSeededDeals, writeSeededDeals } from '../seeds/seedStorage';

export type HotelDealStatus = 'Draft' | 'Active' | 'Paused' | 'Expired';
export type HotelDealType = 'percentage-off' | 'fixed-nightly-rate' | 'free-nights' | 'bundle';
export type MealPlan = 'room-only' | 'breakfast' | 'half-board' | 'full-board';
export type Occupancy = 'single' | 'double' | 'extra-adult' | 'child';
export type DealExceptionType = 'single-date' | 'date-range' | 'weekday-range';

export const mealPlans: MealPlan[] = ['room-only', 'breakfast', 'half-board', 'full-board'];
export const occupancies: Occupancy[] = ['single', 'double', 'extra-adult', 'child'];
export const commonAmenities = ['Wi-Fi', 'Pool', 'Parking', 'Breakfast', 'Air conditioning', 'Gym', 'Spa', 'Airport shuttle', 'Restaurant'];

export interface HotelDealRate {
  roomTypeId: string;
  occupancy: Occupancy;
  mealPlan: MealPlan;
  price: number;
}

export interface HotelDealRoom {
  id: string;
  name: string;
  maxGuests?: number;
  description: string;
  bedType: string;
  defaultRoomsAvailablePerNight?: number;
}

export interface HotelDealException {
  id: string;
  type: DealExceptionType;
  date: string;
  startDate: string;
  endDate: string;
  daysOfWeek: number[];
  roomTypeIds: string[] | null;
  roomsAvailablePerNight?: number;
  rates: HotelDealRate[];
  closed: boolean;
  note: string;
}

export interface HotelDeal {
  id: string;
  isSeed?: boolean;
  hotel: {
    name: string;
    location: string;
    starRating?: number;
    description: string;
    amenities: string[];
    photos: { id: string; src: string; alt: string }[];
    coverPhotoId: string;
    checkInTime: string;
    checkOutTime: string;
    houseRules: string;
  };
  roomTypes: HotelDealRoom[];
  title: string;
  description: string;
  dealType: HotelDealType;
  discount?: number;
  stayNights?: number;
  payNights?: number;
  repeatFreeNights: boolean;
  currency: string;
  schedule: {
    dateRangeStart: string;
    dateRangeEnd: string;
    defaultRates: HotelDealRate[];
    exceptions: HotelDealException[];
  };
  stayRules: {
    validCheckInStartDate: string;
    validCheckInEndDate: string;
    allowedCheckInWeekdays: number[];
    minimumNights?: number;
    maximumNights?: number;
    bookAtLeastDaysInAdvance?: number;
  };
  inclusions: string[];
  cancellationPolicy: { type: 'free-until' | 'non-refundable'; daysBefore?: number };
  taxesAndFeesIncluded: boolean;
  salesStartDate: string;
  salesEndDate: string;
  featured: boolean;
  displayOrder: number;
  internalNotes: string;
  status: HotelDealStatus;
  createdAt: string;
  updatedAt: string;
}

export type HotelDealDraft = Omit<HotelDeal, 'id' | 'createdAt' | 'updatedAt' | 'isSeed'>;
const storageKey = 'aeropoint-hotel-deals';
export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

export function blankDraft(): HotelDealDraft {
  return {
    hotel: { name: '', location: '', description: '', amenities: [], photos: [], coverPhotoId: '', checkInTime: '', checkOutTime: '', houseRules: '' },
    roomTypes: [], title: '', description: '', dealType: 'fixed-nightly-rate',
    repeatFreeNights: false, currency: 'NGN',
    schedule: { dateRangeStart: '', dateRangeEnd: '', defaultRates: [], exceptions: [] },
    stayRules: { validCheckInStartDate: '', validCheckInEndDate: '', allowedCheckInWeekdays: [0, 1, 2, 3, 4, 5, 6], minimumNights: 1, bookAtLeastDaysInAdvance: 0 },
    inclusions: [], cancellationPolicy: { type: 'non-refundable' }, taxesAndFeesIncluded: false,
    salesStartDate: '', salesEndDate: '', featured: false, displayOrder: 0, internalNotes: '', status: 'Draft',
  };
}

export function getHotelDeals(): HotelDeal[] {
  const parsed = readSeededDeals<HotelDeal>(localStorage, storageKey, dealSeeds.hotels);
  if (parsed.some(item => !item || typeof item !== 'object' || !('hotel' in item) || !('roomTypes' in item))) {
    throw new Error('Earlier hotel deals use an incompatible format. Their data has not been changed; export or migrate it before using this page.');
  }
  return parsed.map(deal => ({
    ...deal,
    schedule: {
      ...deal.schedule,
      exceptions: deal.schedule.exceptions.map(exception => {
        const stored = exception as HotelDealException & { roomTypeId?: string };
        const { roomTypeId, ...rest } = stored;
        if (rest.roomTypeIds === null || Array.isArray(rest.roomTypeIds)) return rest;
        if (typeof roomTypeId === 'string') return { ...rest, roomTypeIds: roomTypeId ? [roomTypeId] : [] };
        throw new Error('A hotel deal exception has an invalid room selection. Its stored data has not been changed.');
      }),
    },
  }));
}

function assertActive(deal: HotelDealDraft) {
  if (deal.status === 'Active') {
    const errors = getMissingHotelDealDetails(deal);
    if (errors.length) throw new Error(`Cannot activate: ${errors.join('; ')}`);
  }
}

export function saveHotelDeal(deal: HotelDealDraft): HotelDeal {
  assertActive(deal);
  const now = new Date().toISOString();
  const full = { ...deal, id: `hotel-deal-${newId()}`, createdAt: now, updatedAt: now };
  writeSeededDeals(localStorage, storageKey, dealSeeds.hotels, [...getHotelDeals(), full]);
  return full;
}

export function updateHotelDeal(id: string, updates: Partial<HotelDeal>): HotelDeal {
  const deals = getHotelDeals();
  const index = deals.findIndex(deal => deal.id === id);
  if (index < 0) throw new Error('Hotel deal not found.');
  const updated = { ...deals[index], ...updates, updatedAt: new Date().toISOString() };
  assertActive(updated);
  deals[index] = updated;
  writeSeededDeals(localStorage, storageKey, dealSeeds.hotels, deals);
  return updated;
}

export function deleteHotelDeal(id: string): void {
  writeSeededDeals(localStorage, storageKey, dealSeeds.hotels, getHotelDeals().filter(deal => deal.id !== id));
}

export function duplicateHotelDeal(id: string): HotelDeal {
  const original = getHotelDeals().find(deal => deal.id === id);
  if (!original) throw new Error('Hotel deal not found.');
  const draft = { ...original };
  delete draft.isSeed;
  return saveHotelDeal({ ...draft, title: `${draft.title} (copy)`, status: 'Draft' });
}

const whole = (value: number | undefined, min: number) => value !== undefined && Number.isInteger(value) && value >= min;
const validRange = (start: string, end: string) => !!start && !!end && start <= end;

export function getMissingHotelDealDetails(deal: HotelDealDraft): string[] {
  const errors: string[] = [];
  if (!deal.hotel.name.trim()) errors.push('Hotel name');
  if (!deal.hotel.location.trim()) errors.push('Hotel address or area');
  if (!whole(deal.hotel.starRating, 1) || (deal.hotel.starRating ?? 0) > 5) errors.push('Star rating (1–5)');
  if (!deal.hotel.description.trim()) errors.push('Hotel description');
  if (!deal.hotel.checkInTime || !deal.hotel.checkOutTime) errors.push('Check-in and check-out times');
  if (!deal.hotel.photos.some(photo => photo.id === deal.hotel.coverPhotoId)) errors.push('Cover photo');
  if (!deal.roomTypes.length || deal.roomTypes.some(room => !room.name.trim() || !whole(room.maxGuests, 1))) errors.push('Room type names and maximum guests');
  if (deal.roomTypes.some(room => !whole(room.defaultRoomsAvailablePerNight, 1))) errors.push('Positive default rooms per night for each room type');
  if (!deal.title.trim() || !deal.description.trim()) errors.push('Deal title and description');
  if (deal.dealType === 'percentage-off' && (deal.discount === undefined || !Number.isFinite(deal.discount) || deal.discount <= 0 || deal.discount > 100)) errors.push('Discount percentage (greater than 0 and at most 100)');
  if (deal.dealType === 'free-nights' && (!whole(deal.stayNights, 2) || !whole(deal.payNights, 1) || (deal.payNights ?? 0) >= (deal.stayNights ?? 0))) errors.push('Valid stay X / pay Y offer');
  if (deal.roomTypes.some(room => !deal.schedule.defaultRates.some(rate => rate.roomTypeId === room.id && (rate.occupancy === 'single' || rate.occupancy === 'double')))) errors.push('At least one single or double rate for each room type');
  if (deal.schedule.defaultRates.some(rate => !Number.isFinite(rate.price) || rate.price < 0)) errors.push('Valid non-negative nightly rates');
  if (!validRange(deal.schedule.dateRangeStart, deal.schedule.dateRangeEnd)) errors.push('Valid availability date range');
  if (!validRange(deal.stayRules.validCheckInStartDate, deal.stayRules.validCheckInEndDate)) errors.push('Valid check-in date range');
  if (!deal.stayRules.allowedCheckInWeekdays.length) errors.push('At least one allowed check-in weekday');
  if (!whole(deal.stayRules.minimumNights, 1) || (deal.stayRules.maximumNights !== undefined && (!whole(deal.stayRules.maximumNights, 1) || deal.stayRules.maximumNights < (deal.stayRules.minimumNights ?? 1)))) errors.push('Valid minimum and maximum nights');
  if (!whole(deal.stayRules.bookAtLeastDaysInAdvance, 0)) errors.push('Advance booking days');
  if (!validRange(deal.salesStartDate, deal.salesEndDate)) errors.push('Valid sales window');
  if (deal.cancellationPolicy.type === 'free-until' && !whole(deal.cancellationPolicy.daysBefore, 0)) errors.push('Free cancellation deadline');
  for (const exception of deal.schedule.exceptions) {
    if ((exception.roomTypeIds !== null && (!exception.roomTypeIds.length || exception.roomTypeIds.some(id => !deal.roomTypes.some(room => room.id === id)))) ||
      (exception.type === 'single-date' ? !exception.date : !validRange(exception.startDate, exception.endDate)) ||
      (exception.type === 'weekday-range' && !exception.daysOfWeek.length) ||
      (exception.roomsAvailablePerNight !== undefined && !whole(exception.roomsAvailablePerNight, 0)) ||
      exception.rates.some(rate => !Number.isFinite(rate.price) || rate.price < 0)) {
      errors.push('Complete and valid schedule exceptions');
      break;
    }
  }
  return errors;
}
