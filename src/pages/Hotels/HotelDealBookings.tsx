import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock3, FileText } from 'lucide-react';
import PaginationControls from '../../components/Shared/PaginationControls';
import { paginate } from '../../utils/pagination';
import { canManageTeam, getCurrentActorRole } from '../../utils/accountAccess';
import { getHotelDealBookings, updateHotelDealBooking, type HotelBooking, type HotelBookingStatus, type HotelVoucher } from '../../services/hotelDealBookings';

const input = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800';
const statuses: HotelBookingStatus[] = ['Pending confirmation', 'Confirmed', 'Cannot confirm'];
const money = (currency: string, value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);

function deadlineText(deadline: string, now: number) {
  const diff = Date.parse(deadline) - now;
  const mins = Math.floor(Math.abs(diff) / 60000);
  const text = `${Math.floor(mins / 1440)}d ${Math.floor((mins % 1440) / 60)}h ${mins % 60}m`;
  return diff < 0 ? `Overdue by ${text}` : `Due in ${text}`;
}

async function readVoucher(file: File): Promise<HotelVoucher> {
  if (!(file.type === 'application/pdf' || file.type.startsWith('image/'))) throw new Error('Upload a PDF or image voucher.');
  if (file.size > 2 * 1024 * 1024) throw new Error('Voucher must be 2 MB or smaller.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve({ name: file.name, mimeType: file.type, dataUrl: reader.result }) : reject(new Error('Could not read voucher.'));
    reader.onerror = () => reject(new Error('Could not read voucher.'));
    reader.readAsDataURL(file);
  });
}

function Details({ booking, now, onSaved }: { booking: HotelBooking; now: number; onSaved: (booking: HotelBooking) => void }) {
  const [reference, setReference] = useState(booking.confirmationNumber ?? '');
  const [voucher, setVoucher] = useState(booking.voucher);
  const [reason, setReason] = useState(booking.reason ?? '');
  const [notice, setNotice] = useState('');
  const role = getCurrentActorRole();
  const update = (status: HotelBookingStatus) => {
    try { onSaved(updateHotelDealBooking(booking.id, status, reference, voucher, reason, role)); setNotice(`Status: ${status}`); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Unable to update booking.'); }
  };
  return <div className="mx-auto max-w-5xl space-y-6"><header><Link className="inline-flex items-center gap-2 text-sm text-gray-600" to="/bookings?type=hotel"><ArrowLeft size={16} /> Bookings</Link>
    <h1 className="mt-3 text-2xl font-bold">Booking {booking.id}</h1><p>{booking.status}{booking.status === 'Pending confirmation' && <> · <span className={Date.parse(booking.deadline) < now ? 'font-semibold text-red-700' : ''}>{deadlineText(booking.deadline, now)}</span></>}</p><p className="text-sm text-gray-600">Bookings and changes here are stored in this browser only; they do not reach the customer site or other devices yet.</p></header>
    {notice && <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm">{notice}</p>}
    <div className="grid gap-4 sm:grid-cols-3">{[
      ['Guest', `${booking.guest} · ${booking.email} · ${booking.phone}`],
      ['Stay', `${booking.hotel} · ${booking.roomType} · ${booking.checkIn} to ${booking.checkOut} · ${booking.rooms} rooms, ${booking.adults} adults, ${booking.children} children`],
      ['Confirmation deadline', new Date(booking.deadline).toLocaleString()],
    ].map(([title, value]) => <section key={title} className="rounded-lg border bg-white p-4"><h2 className="font-semibold">{title}</h2><p className="mt-2 text-sm">{value}</p></section>)}</div>
    <section className="rounded-xl border bg-white p-6"><h2 className="font-semibold">Special requests</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm">{booking.specialRequests || 'None'}</p></section>
    <section className="rounded-xl border bg-white p-6"><h2 className="font-semibold">Price breakdown</h2>{booking.nightly.map(night => <p className="mt-2 text-sm" key={night.date}>{night.date}: {money(booking.currency, night.amount)}{night.free ? ' — free' : ''}</p>)}<p className="mt-3 font-semibold">Total: {money(booking.currency, booking.total)}</p><p className="text-sm">Amount paid: {money(booking.currency, booking.amountPaid)} (no payment collected)</p></section>
    <section className="space-y-4 rounded-xl border bg-white p-6"><h2 className="font-semibold">Hotel confirmation</h2>
      {canManageTeam(role) ? <><label className="block text-sm font-medium">Hotel confirmation number<input className={input} value={reference} onChange={event => setReference(event.target.value)} /></label>
        <label className="block text-sm font-medium">Voucher (PDF or image, up to 2 MB)<input className={input} type="file" accept="application/pdf,image/*" onChange={event => { const file = event.target.files?.[0]; if (file) void readVoucher(file).then(setVoucher).catch(error => setNotice(error instanceof Error ? error.message : 'Could not read voucher.')); event.target.value = ''; }} /></label>
        {voucher && <a className="inline-flex items-center gap-2 text-sm text-primary-700 underline" href={voucher.dataUrl} download={voucher.name}><FileText size={16} />{voucher.name}</a>}
        <label className="block text-sm font-medium">Reason if unable to confirm<textarea className={input} value={reason} onChange={event => setReason(event.target.value)} /></label>
        <div className="flex flex-wrap gap-2"><button className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white" onClick={() => update('Confirmed')}>Mark Confirmed</button><button className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white" onClick={() => update('Cannot confirm')}>Cannot confirm</button></div>
      </> : <p className="text-sm">You do not have permission to change this booking.</p>}
    </section>
    <section className="rounded-xl border bg-white p-6"><h2 className="font-semibold">Confirmation activity</h2>{booking.activity.length ? <ol className="mt-4 space-y-3">{[...booking.activity].reverse().map((entry, index) => <li className="border-l-2 border-primary-200 pl-4 text-sm" key={`${entry.at}-${index}`}>{entry.actor}: {entry.from} → {entry.to}<p className="text-xs text-gray-500">{new Date(entry.at).toLocaleString()}</p></li>)}</ol> : <p className="mt-3 text-sm text-gray-500">No confirmation changes recorded.</p>}</section>
  </div>;
}

export default function HotelDealBookings() {
  const { id } = useParams();
  const [bookings, setBookings] = useState(() => getHotelDealBookings());
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<HotelBookingStatus | 'All'>('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
  const filtered = useMemo(() => bookings.filter(item => (status === 'All' || item.status === status) && `${item.guest} ${item.hotel} ${item.id}`.toLowerCase().includes(search.toLowerCase())), [bookings, status, search]);
  const result = paginate(filtered, page, pageSize);
  const booking = bookings.find(item => item.id === id);
  if (id && !booking) return <p role="alert">Hotel deal booking not found.</p>;
  if (booking) return <Details key={booking.id} booking={booking} now={now} onSaved={updated => setBookings(items => items.map(item => item.id === updated.id ? updated : item))} />;
  return <div className="space-y-5"><header><h1 className="text-2xl font-bold">Hotel Deal Bookings</h1><p className="mt-1 text-sm text-gray-500">Bookings and changes here are stored in this browser only; they do not reach the customer site or other devices yet.</p></header>
    <div className="flex flex-wrap gap-3"><label className="text-sm">Search<input className={input} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label><label className="text-sm">Status<select className={input} value={status} onChange={event => { setStatus(event.target.value as HotelBookingStatus | 'All'); setPage(1); }}><option>All</option>{statuses.map(item => <option key={item}>{item}</option>)}</select></label></div>
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr>{['Booking', 'Guest', 'Hotel', 'Check-in', 'Status', 'Deadline'].map(item => <th className="p-3" key={item}>{item}</th>)}</tr></thead><tbody>{result.items.map(item => <tr className="border-t" key={item.id}><td className="p-3"><Link className="text-primary-700 underline" to={`/hotels/deal-bookings/${item.id}`}>{item.id}</Link></td><td className="p-3">{item.guest}</td><td className="p-3">{item.hotel}</td><td className="p-3">{item.checkIn}</td><td className="p-3">{item.status}</td><td className={`p-3 ${item.status === 'Pending confirmation' && Date.parse(item.deadline) < now ? 'font-semibold text-red-700' : ''}`}>{item.status === 'Pending confirmation' ? <><Clock3 size={14} className="mr-1 inline" />{deadlineText(item.deadline, now)}</> : '—'}</td></tr>)}</tbody></table>{!result.items.length && <p className="p-4 text-sm text-gray-500">No bookings found.</p>}</div>
    <PaginationControls currentPage={result.currentPage} pageCount={result.pageCount} totalCount={result.totalCount} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
  </div>;
}
