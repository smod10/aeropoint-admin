import { Navigate, useParams } from 'react-router-dom';
import { legacyBookingDestination, readUnifiedBookings } from '../../utils/unifiedBookings';
import BookingDetails from './BookingDetails';
import DealBookings from './DealBookings';
import HotelDealBookings from '../Hotels/HotelDealBookings';
import PackageBookingDetail from './PackageBookingDetail';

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
  return <PackageBookingDetail key={row.sourceId} id={row.sourceId} />;
}
