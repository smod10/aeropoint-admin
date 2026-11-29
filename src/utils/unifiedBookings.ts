import { mockBookings } from '../data/mockBookings';
import { getHotelDealBookings } from '../services/hotelDealBookings';
import { getPackageDealBookings, packagePaymentState } from '../services/packageDealBookings';
import { readManagedBookings } from './bookingStorage';
import type { ManagedBooking } from '../types/booking';

export type UnifiedBookingType = 'flight' | 'hotel' | 'package' | 'other';
export type BookingSource = 'managed' | 'legacy' | 'hotel' | 'package';
export type UnifiedBooking = {
  key: string; source: BookingSource; sourceId: string; type: UnifiedBookingType;
  deal?: { id: string; type: 'flight' | 'hotel' | 'package' };
  customer: string; email: string; amount: number; currency: string;
  payment: string; status: string; statusDetail?: string; bookingStatus?: string; createdAt: string;
};
type Override = { bookingStatus?: string; paymentStatus?: string; price?: string; customerName?: string; customerEmail?: string };

const typeFor = (type: string): UnifiedBookingType => type === 'flights' ? 'flight' : type === 'hotels' ? 'hotel' : type === 'tours' ? 'package' : 'other';
const legacyStatus = (value: string) => {
  const first = value.split('\n')[0].trim();
  const known: Record<string, string> = { PENDING: 'Pending', CONFIRMED: 'Confirmed', COMPLETED: 'Completed', CANCELLED: 'Cancelled', UNPAID: 'Unpaid', PAID: 'Paid', REFUNDED: 'Refunded' };
  const label = known[first.toUpperCase()] ?? first;
  return value.toUpperCase().includes('CANCELLATION REQUESTED') ? `${label} · cancellation requested` : label;
};
function managedDeal(booking: ManagedBooking): UnifiedBooking['deal'] {
  const id = booking.dealId?.trim() || (booking.bookingType === 'flights' ? booking.details.airlineDealId?.trim() : '');
  const type = booking.dealType ?? (booking.bookingType === 'flights' && id ? 'flight' : undefined);
  if (id && type && typeFor(booking.bookingType) !== type) {
    throw new Error(`Booking ${booking.bookingId} has a deal type that conflicts with its booking type.`);
  }
  return id && type ? { id, type } : undefined;
}

export function readUnifiedBookings(): UnifiedBooking[] {
  const overrides = JSON.parse(localStorage.getItem('aeropoint-booking-overrides') || '{}') as Record<string, Override>;
  const legacy: UnifiedBooking[] = mockBookings.map(booking => {
    const override = overrides[booking.invoice];
    return {
      key: `legacy:${booking.invoice}`, source: 'legacy', sourceId: booking.invoice, type: typeFor(booking.moduleType),
      customer: override?.customerName ?? booking.user.split('\n')[0], email: override?.customerEmail ?? booking.user.split('\n')[1] ?? '',
      amount: Number(override?.price ?? booking.price), currency: 'USD',
      payment: legacyStatus(override?.paymentStatus ?? booking.payment), status: legacyStatus(override?.bookingStatus ?? booking.booking), createdAt: booking.createdAt,
    };
  });
  const managed: UnifiedBooking[] = readManagedBookings().map(booking => {
    const deal = managedDeal(booking);
    return {
      key: `managed:${booking.bookingId}`, source: 'managed', sourceId: booking.bookingId, type: typeFor(booking.bookingType), deal,
      customer: booking.customerName, email: booking.customerEmail, amount: booking.amount, currency: booking.currency,
      payment: booking.paymentStatus, status: deal?.type === 'flight' ? booking.ticketingStatus ?? 'Pending ticketing' : booking.bookingStatus,
      bookingStatus: deal?.type === 'flight' ? booking.bookingStatus : undefined, createdAt: booking.createdAt,
    };
  });
  const hotels: UnifiedBooking[] = getHotelDealBookings().map(booking => ({
    key: `hotel:${booking.id}`, source: 'hotel', sourceId: booking.id, type: 'hotel',
    deal: booking.dealId?.trim() && booking.dealType === 'hotel' ? { id: booking.dealId.trim(), type: booking.dealType } : undefined,
    customer: booking.guest, email: booking.email, amount: booking.total, currency: booking.currency,
    payment: booking.amountPaid <= 0 ? 'Unpaid' : booking.amountPaid < booking.total ? 'Part paid' : 'Paid',
    status: booking.status, createdAt: booking.createdAt,
  }));
  const packages: UnifiedBooking[] = getPackageDealBookings().map(booking => ({
    key: `package:${booking.id}`, source: 'package', sourceId: booking.id, type: 'package',
    deal: booking.dealId.trim() && booking.dealType === 'package' ? { id: booking.dealId.trim(), type: booking.dealType } : undefined, customer: booking.customerName, email: booking.email,
    amount: booking.total, currency: booking.currency, payment: packagePaymentState(booking), status: booking.status,
    statusDetail: booking.cancellation ? `${booking.cancellation.type}: ${booking.cancellation.reason}` : undefined, createdAt: booking.createdAt,
  }));
  const rows = [...legacy, ...managed, ...hotels, ...packages];
  if (new Set(rows.map(row => row.key)).size !== rows.length) throw new Error('Duplicate booking references exist within a booking source. No booking data was changed.');
  return rows;
}

export function filterUnifiedBookings(bookings: UnifiedBooking[], type: string, status: string, search: string): UnifiedBooking[] {
  const term = search.trim().toLowerCase();
  return bookings.filter(booking => (!type || booking.type === type) && (!status || booking.status === status) &&
    `${booking.key} ${booking.sourceId} ${booking.customer} ${booking.email} ${booking.deal?.id ?? ''}`.toLowerCase().includes(term));
}

export function legacyBookingDestination(source: 'flight' | 'hotel', id?: string): string {
  return id
    ? `/bookings/record/${source === 'flight' ? 'managed' : 'hotel'}/${encodeURIComponent(id)}?type=${source}`
    : `/bookings?type=${source}`;
}
