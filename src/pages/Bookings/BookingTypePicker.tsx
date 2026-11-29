import { Link } from 'react-router-dom';

const dealTypes = ['Flight', 'Hotel', 'Package'] as const;
const manualTypes = [
  { path: 'flights', label: 'Flight' }, { path: 'hotels', label: 'Hotel' },
  { path: 'tours', label: 'Tour / package' }, { path: 'umrah', label: 'Umrah' }, { path: 'visa', label: 'Visa' },
];

export default function BookingTypePicker() {
  return <div className="mx-auto max-w-3xl space-y-5">
    <Link to="/bookings" className="text-sm text-primary-700 underline">Back to Bookings</Link>
    <h1 className="text-2xl font-bold">Create booking</h1>
    <p className="text-sm text-gray-600">Bookings and changes here are stored in this browser only; they do not reach the customer site or other devices yet.</p>
    <section className="rounded-lg border bg-white p-6"><h2 className="font-semibold">Book a deal</h2><div className="mt-3 grid gap-2">{dealTypes.map(type => <Link className="rounded-lg border p-3" key={type} to={`/bookings/create/deal/${type.toLowerCase()}`}>{type} deal</Link>)}</div></section>
    <section className="rounded-lg border bg-white p-6"><h2 className="font-semibold">Manual booking (no deal)</h2><div className="mt-3 grid gap-2">{manualTypes.map(item => <Link className="rounded-lg border p-3" key={item.path} to={`/bookings/create/${item.path}`}>{item.label} manual booking</Link>)}</div></section>
  </div>;
}
