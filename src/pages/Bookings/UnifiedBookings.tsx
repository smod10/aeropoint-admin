import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import PaginationControls from '../../components/Shared/PaginationControls';
import { useCurrency } from '../../context/CurrencyContext';
import { canManageTeam, getCurrentActorRole } from '../../utils/accountAccess';
import { paginate } from '../../utils/pagination';
import { filterUnifiedBookings, readUnifiedBookings } from '../../utils/unifiedBookings';

const types = ['flight', 'hotel', 'package', 'other'] as const;
const labels = { flight: 'Flight', hotel: 'Hotel', package: 'Package', other: 'Other' };
const input = 'rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800';
const creationTypes = [
  { type: 'flights', label: 'Flight' }, { type: 'hotels', label: 'Hotel' },
  { type: 'tours', label: 'Tour / Package' }, { type: 'umrah', label: 'Tours: Umrah package' }, { type: 'visa', label: 'Visa' },
];

export default function UnifiedBookings() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [picker, setPicker] = useState(false);
  const { convertToNGNAndFormat } = useCurrency();
  const canManage = canManageTeam(getCurrentActorRole());
  const requestedType = params.get('type') ?? '';
  const type = types.find(item => item === requestedType) ?? '';
  let bookings;
  try { bookings = readUnifiedBookings(); }
  catch (error) {
    console.error('Unable to read bookings:', error);
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error instanceof Error ? error.message : 'Unable to load bookings.'}</p>;
  }
  const statuses = [...new Set(bookings.map(booking => booking.status))].sort();
  const filtered = filterUnifiedBookings(bookings, type, status, search);
  const result = paginate(filtered, page, pageSize);

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-6">
      <div><h1 className="text-2xl font-bold">Bookings</h1><p className="text-sm text-gray-500">{filtered.length} records</p></div>
      {canManage && <button className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 font-medium text-white" onClick={() => setPicker(true)}><Plus size={16} /> Create New Booking</button>}
    </header>
    <p className="text-sm text-gray-600">Booking sources are separate in this browser; customer deal bookings are not connected.</p>
    <div className="flex flex-wrap gap-3 rounded-xl border bg-white p-4">
      <label className="flex flex-col gap-1 text-sm">Type<select className={input} value={type} onChange={event => {
        const next = new URLSearchParams(params);
        if (event.target.value) next.set('type', event.target.value); else next.delete('type');
        setParams(next); setPage(1);
      }}><option value="">All types</option>{types.map(item => <option key={item} value={item}>{labels[item]}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm">Status<select className={input} value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{statuses.map(item => <option key={item}>{item}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm">Search<input className={input} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Reference or customer" /></label>
    </div>
    {picker && <div role="presentation" className="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/40 p-4" onMouseDown={event => { if (event.target === event.currentTarget) setPicker(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="booking-type-title" className="w-full max-w-md rounded-lg bg-white p-6"><div className="flex justify-between"><h2 id="booking-type-title" className="font-semibold">Choose booking type</h2><button aria-label="Close" onClick={() => setPicker(false)}><X size={18} /></button></div>
        <div className="mt-4 grid gap-2">{creationTypes.map(item => <button key={item.type} className="rounded-lg border p-3 text-left" onClick={() => navigate(`/bookings/create/${item.type}`)}>{item.label}</button>)}</div>
      </section>
    </div>}
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr>{['Reference', 'Customer', 'Type', 'Amount', 'Payment', 'Status'].map(title => <th className="p-3" key={title}>{title}</th>)}</tr></thead>
      <tbody>{result.items.map(booking => <tr key={booking.key} className="border-t"><td className="p-3"><Link className="font-semibold text-primary-700 underline" to={`/bookings/record/${booking.source}/${encodeURIComponent(booking.sourceId)}?type=${booking.type}`}>{booking.key}</Link></td>
        <td className="p-3"><div>{booking.customer}</div><div className="text-xs text-gray-500">{booking.email}</div></td><td className="p-3">{labels[booking.type]} {booking.deal && <span className="rounded bg-amber-100 px-2 py-1 text-xs font-semibold">Deal</span>}</td>
        <td className="p-3">{convertToNGNAndFormat(booking.amount, booking.currency)}</td><td className="p-3">{booking.payment}</td><td className="p-3">{booking.status}{booking.bookingStatus && <div className="text-xs text-gray-500">Booking: {booking.bookingStatus}</div>}{booking.statusDetail && <div className="text-xs text-gray-500">{booking.statusDetail}</div>}</td></tr>)}</tbody>
    </table>{!result.totalCount && <p role="status" className="p-4 text-sm text-gray-500">No bookings match these filters.</p>}</div>
    {result.totalCount > 0 && <PaginationControls currentPage={result.currentPage} pageCount={result.pageCount} totalCount={result.totalCount} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }} />}
  </div>;
}
