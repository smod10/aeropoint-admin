import { Link, Navigate, useParams } from 'react-router-dom';
import { getPackageDealBookings } from '../../services/packageDealBookings';
import { legacyBookingDestination, readUnifiedBookings } from '../../utils/unifiedBookings';
import BookingDetails from './BookingDetails';
import DealBookings from './DealBookings';
import HotelDealBookings from '../Hotels/HotelDealBookings';

export function LegacyDealBookingRedirect({ type }: { type: 'flight' | 'hotel' }) {
  const { id } = useParams();
  return <Navigate replace to={legacyBookingDestination(type, id)} />;
}

export function LegacyBookingTypeRedirect() {
  const { moduleType } = useParams();
  const type = moduleType === 'flights' ? 'flight' : moduleType === 'hotels' || moduleType === 'stays' ? 'hotel' : moduleType === 'tours' ? 'package' : 'other';
  return <Navigate replace to={`/bookings?type=${type}`} />;
}

export default function UnifiedBookingDetail() {
  const { source, id } = useParams();
  let row;
  try { row = readUnifiedBookings().find(item => item.source === source && item.sourceId === id); }
  catch (error) {
    console.error('Unable to read bookings:', error);
    return <p role="alert">{error instanceof Error ? error.message : 'Unable to load booking.'}</p>;
  }
  if (!row) return <p role="alert">Booking not found.</p>;
  if (row.source === 'hotel') return <HotelDealBookings />;
  if (row.source === 'managed' && row.deal?.type === 'flight') return <DealBookings />;
  if (row.source === 'managed') return <BookingDetails />;
  if (row.source === 'legacy') return <BookingDetails source="legacy" />;
  const booking = getPackageDealBookings().find(item => item.id === row.sourceId);
  if (!booking) return <p role="alert">Booking not found.</p>;
  return <div className="mx-auto max-w-5xl space-y-5"><header><Link className="text-primary-700 underline" to="/bookings?type=package">Bookings</Link><h1 className="mt-3 text-2xl font-bold">Booking {booking.id}</h1><p>{booking.status} · Deal</p></header>
    <section className="space-y-2 rounded-xl border bg-white p-5"><h2 className="font-semibold">{booking.dealTitle}</h2><p>{booking.customerName} · {booking.email} · {booking.phone}</p><p>Departure: {booking.departure}</p><p>Travellers: {booking.travellers.join(', ')}</p><p>Room allocation: {booking.allocation}</p><p>Total: {booking.currency} {booking.total.toLocaleString()}</p><p>Deposit: {booking.currency} {booking.deposit.toLocaleString()} · Balance due: {booking.balanceDueDate}</p><p>Payment: {booking.paymentStatus}</p></section>
    <p className="text-sm text-gray-500">This booking is read-only. Package fulfilment will be added later.</p>
  </div>;
}
