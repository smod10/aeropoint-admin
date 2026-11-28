export type HotelDealStatus = 'Draft' | 'Active' | 'Paused' | 'Expired';
export type HotelDealType = 'percentage-off' | 'fixed-nightly-rate' | 'free-nights' | 'bundle';
export type MealPlan = 'room-only' | 'breakfast' | 'half-board' | 'full-board';
export type Occupancy = 'single' | 'double' | 'extra-adult' | 'child';

export type DealExceptionType = 'single-date' | 'date-range' | 'weekday-range';

export interface HotelDealRate {
  occupancy: Occupancy;
  mealPlan: MealPlan;
  pricePerNightNGN?: number; // Blank means occupancy/meal plan not offered
}

export interface HotelDealInclusion {
  name: string;
  included: boolean;
}

export interface HotelDealCancellationPolicy {
  freeUntilDaysBeforeArrival: number;
  nonRefundableAfter: boolean;
}

export interface HotelDealStayRules {
  validCheckInStartDate: string;
  validCheckInEndDate: string;
  allowedCheckInWeekdays?: number[];
  minimumNights: number;
  maximumNights?: number;
  blackoutDates?: string[];
  bookAtLeastDaysInAdvance: number;
}

export interface HotelDealException {
  id: string;
  type: DealExceptionType;
  date?: string;
  startDate?: string;
  endDate?: string;
  daysOfWeek?: number[];
  roomsAvailablePerNight?: number; // Blank inherits default
  rateOverride?: Partial<HotelDealRate>[]; // Blank inherits defaults
  closed: boolean; // "No sales on these dates" (blackout)
  note: string;
}

export interface HotelDealSchedule {
  dateRangeStart: string;
  dateRangeEnd: string;
  defaultRoomsAvailablePerNight: number;
  defaultRates: HotelDealRate[];
  exceptions: HotelDealException[];
}

export interface HotelDeal {
  id: string;
  hotelId: string;
  roomTypeIds: string[];
  title: string;
  description: string;
  dealType: HotelDealType;
  discount?: number;
  image: string;
  imageAlt?: string;
  currency: string;
  schedule: HotelDealSchedule;
  stayRules: HotelDealStayRules;
  inclusions: HotelDealInclusion[];
  cancellationPolicy: HotelDealCancellationPolicy;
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

export type HotelDealDraft = Omit<HotelDeal, 'id' | 'createdAt' | 'updatedAt'>;

export function getHotelDeals(): HotelDeal[] {
  const stored = localStorage.getItem('aeropoint-hotel-deals');
  return stored ? JSON.parse(stored) : [];
}

export function saveHotelDeal(deal: HotelDealDraft): HotelDeal {
  const id = `hotel-deal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  const full: HotelDeal = {
    ...deal,
    id,
    createdAt: now,
    updatedAt: now,
  };
  const deals = getHotelDeals();
  deals.push(full);
  localStorage.setItem('aeropoint-hotel-deals', JSON.stringify(deals));
  return full;
}

export function updateHotelDeal(id: string, updates: Partial<HotelDeal>): HotelDeal {
  const deals = getHotelDeals();
  const index = deals.findIndex(d => d.id === id);
  if (index === -1) throw new Error(`Hotel deal ${id} not found`);
  const updated = {
    ...deals[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  deals[index] = updated;
  localStorage.setItem('aeropoint-hotel-deals', JSON.stringify(deals));
  return updated;
}

export function deleteHotelDeal(id: string): void {
  const deals = getHotelDeals();
  const filtered = deals.filter(d => d.id !== id);
  localStorage.setItem('aeropoint-hotel-deals', JSON.stringify(filtered));
}

export function duplicateHotelDeal(id: string): HotelDeal {
  const deals = getHotelDeals();
  const original = deals.find(d => d.id === id);
  if (!original) throw new Error(`Hotel deal ${id} not found`);
  const { id: _, createdAt: __, updatedAt: ___, ...rest } = original;
  return saveHotelDeal(rest);
}

export interface HotelDealBooking {
  id: string;
  dealId: string;
  hotelId: string;
  roomType: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  roomCount: number;
  adults: number;
  children: number;
  mealPlan: MealPlan;
  occupancy: Occupancy;
  currency: string;
  nightlyRateNGN: number;
  totalNGN: number;
  confirmationStatus: 'Pending confirmation' | 'Confirmed' | 'Cannot confirm' | 'Completed' | 'Cancelled';
  hotelConfirmationNumber?: string;
  voucherFile?: { name: string; mimeType: string; dataUrl: string };
  cannotConfirmReason?: string;
  createdAt: string;
  confirmedAt?: string;
  confirmedBy?: string;
}

export function getHotelDealBookings(): HotelDealBooking[] {
  const stored = localStorage.getItem('aeropoint-hotel-deal-bookings');
  return stored ? JSON.parse(stored) : [];
}

export function saveHotelDealBooking(booking: Omit<HotelDealBooking, 'id' | 'createdAt'>): HotelDealBooking {
  const id = `hotel-booking-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const full: HotelDealBooking = {
    ...booking,
    id,
    createdAt: new Date().toISOString(),
  };
  const bookings = getHotelDealBookings();
  bookings.push(full);
  localStorage.setItem('aeropoint-hotel-deal-bookings', JSON.stringify(bookings));
  return full;
}

export function updateHotelDealBooking(id: string, updates: Partial<HotelDealBooking>): HotelDealBooking {
  const bookings = getHotelDealBookings();
  const index = bookings.findIndex(b => b.id === id);
  if (index === -1) throw new Error(`Hotel deal booking ${id} not found`);
  const updated = { ...bookings[index], ...updates };
  bookings[index] = updated;
  localStorage.setItem('aeropoint-hotel-deal-bookings', JSON.stringify(bookings));
  return updated;
}

export function blankDraft(): HotelDealDraft {
  return {
    hotelId: '',
    roomTypeIds: [],
    title: '',
    description: '',
    dealType: 'percentage-off',
    image: '',
    imageAlt: '',
    currency: 'NGN',
    schedule: {
      dateRangeStart: '',
      dateRangeEnd: '',
      defaultRoomsAvailablePerNight: 10,
      defaultRates: [],
      exceptions: [],
    },
    stayRules: {
      validCheckInStartDate: '',
      validCheckInEndDate: '',
      allowedCheckInWeekdays: [0, 1, 2, 3, 4, 5, 6],
      minimumNights: 1,
      maximumNights: 30,
      bookAtLeastDaysInAdvance: 0,
    },
    inclusions: [
      { name: 'Breakfast', included: false },
      { name: 'Transfer', included: false },
      { name: 'Late Checkout', included: false },
    ],
    cancellationPolicy: {
      freeUntilDaysBeforeArrival: 7,
      nonRefundableAfter: false,
    },
    taxesAndFeesIncluded: false,
    salesStartDate: '',
    salesEndDate: '',
    featured: false,
    displayOrder: 0,
    internalNotes: '',
    status: 'Draft',
  };
}

export interface MissingDetail {
  field: string;
  message: string;
}

export function getMissingHotelDealDetails(deal: HotelDealDraft): MissingDetail[] {
  const missing: MissingDetail[] = [];

  if (!deal.hotelId) missing.push({ field: 'hotelId', message: 'Hotel is required' });
  if (!deal.roomTypeIds || deal.roomTypeIds.length === 0) {
    missing.push({ field: 'roomTypeIds', message: 'At least one room type is required' });
  }
  if (!deal.title || deal.title.trim() === '') {
    missing.push({ field: 'title', message: 'Title is required' });
  }
  if (!deal.description || deal.description.trim() === '') {
    missing.push({ field: 'description', message: 'Description is required' });
  }
  if (!deal.image) {
    missing.push({ field: 'image', message: 'Image is required' });
  }

  const { schedule, stayRules } = deal;
  if (!schedule.dateRangeStart || !schedule.dateRangeEnd) {
    missing.push({ field: 'schedule.dateRange', message: 'Schedule date range is required' });
  }
  if (schedule.defaultRates.length === 0) {
    missing.push({ field: 'schedule.defaultRates', message: 'At least one default rate is required' });
  }
  if (schedule.defaultRoomsAvailablePerNight === undefined || schedule.defaultRoomsAvailablePerNight === null) {
    missing.push({ field: 'schedule.defaultRoomsAvailablePerNight', message: 'Default rooms available per night is required' });
  }

  if (!stayRules.validCheckInStartDate || !stayRules.validCheckInEndDate) {
    missing.push({ field: 'stayRules.validCheckInDates', message: 'Valid check-in date range is required' });
  }
  if (stayRules.minimumNights === undefined || stayRules.minimumNights < 1) {
    missing.push({ field: 'stayRules.minimumNights', message: 'Minimum nights must be at least 1' });
  }

  if (!deal.salesStartDate || !deal.salesEndDate) {
    missing.push({ field: 'salesWindow', message: 'Sales window (start and end date) is required' });
  }

  return missing;
}
