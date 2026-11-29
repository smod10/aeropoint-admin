import type { HotelBooking } from './hotelDealBookings';
import type { PackageDealBooking } from './packageDealBookings';

export const adminDealBookingsKey = 'aeropoint-admin-created-deal-bookings';
type Store = { hotels: HotelBooking[]; packages: PackageDealBooking[] };
export function readAdminDealBookings(): Store {
  if (typeof localStorage === 'undefined') return { hotels: [], packages: [] };
  const raw = localStorage.getItem(adminDealBookingsKey);
  if (!raw) return { hotels: [], packages: [] };
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || !('hotels' in parsed) || !('packages' in parsed) || !Array.isArray(parsed.hotels) || !Array.isArray(parsed.packages)) throw new Error('Admin deal booking storage is invalid; existing data was not changed.');
  return { hotels: parsed.hotels, packages: parsed.packages };
}
export function saveAdminDealBooking(kind: 'hotels', booking: HotelBooking, create: boolean): void;
export function saveAdminDealBooking(kind: 'packages', booking: PackageDealBooking, create: boolean): void;
export function saveAdminDealBooking(kind: 'hotels' | 'packages', booking: HotelBooking | PackageDealBooking, create: boolean): void {
  const store = readAdminDealBookings();
  const items = store[kind];
  const index = items.findIndex(item => item.id === booking.id);
  if (create && index !== -1) throw new Error('Booking reference already exists.');
  if (!create && index === -1) throw new Error('Admin booking not found.');
  if (kind === 'hotels') {
    const updated = booking as HotelBooking;
    store.hotels = create ? [updated, ...store.hotels] : store.hotels.map(item => item.id === updated.id ? updated : item);
  } else {
    const updated = booking as PackageDealBooking;
    store.packages = create ? [updated, ...store.packages] : store.packages.map(item => item.id === updated.id ? updated : item);
  }
  localStorage.setItem(adminDealBookingsKey, JSON.stringify(store));
}
