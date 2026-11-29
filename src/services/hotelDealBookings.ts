import { readAdminDealBookings, saveAdminDealBooking } from './adminDealBookingStorage';

export const hotelConfirmationSettings = { confirmationHours: 24, checkInBufferHours: 6 } as const;
export type HotelBookingStatus = 'Pending confirmation' | 'Confirmed' | 'Cannot confirm';
export type HotelVoucher = { name: string; mimeType: string; dataUrl: string };
export type HotelBooking = {
  id: string; hotel: string; dealTitle: string; guest: string; email: string; phone: string;
  dealId?: string; dealType?: 'hotel';
  roomType: string; checkIn: string; checkOut: string; checkInTime: string; rooms: number; adults: number; children: number;
  specialRequests?: string;
  currency: string; total: number; amountPaid: number; createdAt: string; deadline: string; status: HotelBookingStatus;
  nightly: { date: string; amount: number; free: boolean }[];
  confirmationNumber?: string; voucher?: HotelVoucher; reason?: string;
  activity: { at: string; actor: string; from: HotelBookingStatus; to: HotelBookingStatus }[];
  source?: 'Admin';
  payment?: { amount: number; method: string; date: string };
  quoteSnapshot?: unknown;
};

export function hotelConfirmationDeadline(createdAt: string, checkIn: string, checkInTime: string): string {
  const created = Date.parse(createdAt);
  const arrival = Date.parse(`${checkIn}T${checkInTime}:00`);
  if (!Number.isFinite(created) || !Number.isFinite(arrival)) throw new Error('Invalid booking or check-in date.');
  const due = Math.max(created, Math.min(created + hotelConfirmationSettings.confirmationHours * 3600000, arrival - hotelConfirmationSettings.checkInBufferHours * 3600000));
  return new Date(due).toISOString();
}

function localDateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const createdAt = new Date(Date.now() - 30 * 3600000).toISOString();
const checkIn = localDateOffset(5);
let bookings: HotelBooking[] = [{
  id: 'HD-001', dealId: 'hotel-london', dealType: 'hotel', hotel: 'Mayfair City Hotel', dealTitle: 'Stay 3 nights, pay 2', guest: 'Tola Adebayo', email: 'tola.adebayo@example.com', phone: 'Not provided',
  roomType: 'Standard room', checkIn, checkOut: localDateOffset(8), checkInTime: '15:00', rooms: 1, adults: 2, children: 0, specialRequests: 'Quiet room, if available.',
  currency: 'NGN', total: 190000, amountPaid: 0, createdAt, deadline: hotelConfirmationDeadline(createdAt, checkIn, '15:00'), status: 'Pending confirmation',
  nightly: [{ date: checkIn, amount: 95000, free: true }, { date: localDateOffset(6), amount: 95000, free: false }, { date: localDateOffset(7), amount: 95000, free: false }], activity: [],
}];

export function getHotelDealBookings(): HotelBooking[] { return [...bookings, ...readAdminDealBookings().hotels]; }

export function updateHotelDealBooking(id: string, status: HotelBookingStatus, confirmationNumber: string, voucher: HotelVoucher | undefined, reason: string, actor: string): HotelBooking {
  const booking = getHotelDealBookings().find(item => item.id === id);
  if (!booking) throw new Error('Hotel deal booking not found.');
  if (status === 'Confirmed' && (!confirmationNumber.trim() || !voucher)) throw new Error('A hotel confirmation number and voucher are required.');
  if (status === 'Cannot confirm' && !reason.trim()) throw new Error('Enter a reason why the hotel could not confirm.');
  const updated: HotelBooking = {
    ...booking, status, confirmationNumber: confirmationNumber.trim(), voucher, reason: reason.trim(),
    activity: status === booking.status ? booking.activity : [...booking.activity, { at: new Date().toISOString(), actor, from: booking.status, to: status }],
  };
  if (booking.source === 'Admin') saveAdminDealBooking('hotels', updated, false);
  else bookings = bookings.map(item => item.id === id ? updated : item);
  return updated;
}
