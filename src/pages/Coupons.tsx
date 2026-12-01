import { useState, type FormEvent } from 'react';
import PaginationControls from '../components/Shared/PaginationControls';
import { getAirlineDeals } from '../services/airlineDealsService';
import { getHotelDeals } from '../services/hotelDealsService';
import { getPackageDeals } from '../services/packageDealsService';
import { deleteCoupon, loadCouponFloor, loadCoupons, saveCoupon, saveCouponFloor } from '../services/couponStore';
import { lagosToday, offsetDate } from '../seeds/dealSeeds';
import { calculateCoupon, type Coupon, type CouponBasket, type CouponStatus } from '../utils/couponPricing';
import { paginate } from '../utils/pagination';

const field = 'mt-1 block w-full rounded border p-2';
const blank = (): Coupon => {
  const today = lagosToday();
  return { id: crypto.randomUUID(), code: '', description: '', type: 'percentage', value: 5, minimumSpend: 0, appliesTo: 'all', dealIds: [], validFrom: today, validTo: offsetDate(today, 30), firstBookingOnly: false, allowDeal: true, allowEarlyBird: true, includeTaxes: false, status: 'Draft' };
};
const defaultBasket = (): CouponBasket => ({ type: 'flight', dealId: '', subtotal: 100000, total: 120000, date: lagosToday(), email: '', isDeal: true, earlyBird: false, currency: 'NGN', floor: 0, totalUses: 0, customerUses: 0, customerBookings: 0 });

export default function Coupons() {
  const [initial] = useState(() => {
    try { return { coupons: loadCoupons(localStorage), floor: loadCouponFloor(localStorage), deals: [...getAirlineDeals(), ...getHotelDeals(), ...getPackageDeals()].map(deal => ({ id: deal.id, title: deal.title })), error: '' }; }
    catch (error) { return { coupons: [], floor: 0, deals: [], error: error instanceof Error ? error.message : 'Unable to load coupons.' }; }
  });
  const [coupons, setCoupons] = useState(initial.coupons);
  const [floor, setFloor] = useState(String(initial.floor));
  const [editing, setEditing] = useState<Coupon>();
  const [error, setError] = useState(initial.error);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CouponStatus | ''>('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [testCode, setTestCode] = useState('');
  const [basket, setBasket] = useState(defaultBasket);
  const [testResult, setTestResult] = useState('');
  const rows = paginate(coupons.filter(item => (!status || item.status === status) && `${item.code} ${item.description}`.toLowerCase().includes(search.toLowerCase())), page, size);
  const perform = (action: () => void) => {
    try { action(); setCoupons(loadCoupons(localStorage)); setError(''); return true; }
    catch (reason) { setError(reason instanceof DOMException && reason.name === 'QuotaExceededError' ? 'Browser storage is full; changes were not saved.' : reason instanceof Error ? reason.message : 'Unable to update coupons.'); return false; }
  };
  const update = (patch: Partial<Coupon>) => setEditing(previous => previous ? { ...previous, ...patch } : previous);
  const submit = (event: FormEvent) => { event.preventDefault(); if (editing && perform(() => saveCoupon(localStorage, { ...editing, code: editing.code.trim().toUpperCase() }))) setEditing(undefined); };
  const changeBasket = (patch: Partial<CouponBasket>) => { setBasket(current => ({ ...current, ...patch })); setTestResult(''); };
  return <div className="space-y-5">
    <header className="flex flex-wrap justify-between gap-4"><div><h1 className="text-2xl font-bold">Coupons</h1><p className="text-sm text-gray-600">Browser-local demo only; admin and customer data are not shared.</p></div><button className="rounded bg-primary-600 px-4 py-2 text-white" onClick={() => setEditing(blank())}>Create coupon</button></header>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{error}</p>}
    <div className="flex flex-wrap gap-3"><label>Search<input className={field} value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label><label>Status<select className={field} value={status} onChange={event => { setStatus(event.target.value as CouponStatus | ''); setPage(1); }}><option value="">All statuses</option>{['Draft', 'Active', 'Paused', 'Expired'].map(value => <option key={value}>{value}</option>)}</select></label></div>
    <div className="overflow-x-auto rounded border bg-white"><table className="w-full text-left text-sm"><thead><tr>{['Code', 'Description', 'Status', 'Valid dates', 'Actions'].map(label => <th className="p-3" key={label}>{label}</th>)}</tr></thead><tbody>{rows.items.map(item => <tr key={item.id} className="border-t"><td className="p-3 font-semibold">{item.code}</td><td className="p-3">{item.description}</td><td className="p-3">{item.status}</td><td className="p-3">{item.validFrom} – {item.validTo}</td><td className="space-x-3 p-3"><button className="underline" onClick={() => setEditing({ ...item })}>Edit</button><button className="underline" onClick={() => setEditing({ ...item, id: crypto.randomUUID(), code: `${item.code}-COPY`, status: 'Draft', isSeed: false })}>Duplicate</button>{(item.status === 'Active' || item.status === 'Paused') && <button className="underline" onClick={() => perform(() => saveCoupon(localStorage, { ...item, status: item.status === 'Active' ? 'Paused' : 'Active' }))}>{item.status === 'Active' ? 'Pause' : 'Resume'}</button>}<button className="text-red-700 underline" onClick={() => { if (window.confirm(`Delete ${item.code}?`)) perform(() => deleteCoupon(localStorage, item.id)); }}>Delete</button></td></tr>)}</tbody></table>{!rows.totalCount && <p className="p-4">No coupons found.</p>}</div>
    <PaginationControls currentPage={rows.currentPage} pageCount={rows.pageCount} totalCount={rows.totalCount} pageSize={size} onPageChange={setPage} onPageSizeChange={value => { setSize(value); setPage(1); }} />
    <section className="rounded border bg-white p-5"><h2 className="font-bold">Minimum payable total</h2><p className="text-sm">One NGN floor per booking, not a deal cost price. The customer app has its own browser-local setting.</p><label>Floor (NGN)<input type="number" min="0" step="1" className={field} value={floor} onChange={event => setFloor(event.target.value)} /></label><button className="mt-2 underline" onClick={() => perform(() => { if (!floor.trim()) throw new Error('Enter a floor amount.'); saveCouponFloor(localStorage, Number(floor)); })}>Save floor</button></section>
    {editing && <form onSubmit={submit} className="space-y-4 rounded border bg-white p-5"><h2 className="text-lg font-bold">Coupon editor</h2><div className="grid gap-3 sm:grid-cols-2">
      <label>Code<input className={field} value={editing.code} onChange={event => update({ code: event.target.value })} /></label>
      <label>Description<input className={field} value={editing.description} onChange={event => update({ description: event.target.value })} /></label>
      <label>Discount type<select className={field} value={editing.type} onChange={event => update({ type: event.target.value as Coupon['type'] })}><option value="percentage">Percentage</option><option value="fixed">Fixed NGN</option></select></label>
      <label>Discount value<input type="number" min="0" step="any" className={field} value={editing.value} onChange={event => update({ value: Number(event.target.value) })} /></label>
      <label>Maximum discount NGN (optional)<input type="number" min="0" className={field} value={editing.maximumDiscount ?? ''} onChange={event => update({ maximumDiscount: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>
      <label>Minimum spend NGN<input type="number" min="0" className={field} value={editing.minimumSpend} onChange={event => update({ minimumSpend: Number(event.target.value) })} /></label>
      <label>Applies to<select className={field} value={editing.appliesTo} onChange={event => update({ appliesTo: event.target.value as Coupon['appliesTo'] })}><option value="all">All</option><option value="flight">Flights</option><option value="hotel">Hotels</option><option value="package">Packages</option><option value="selected">Selected deals</option></select></label>
      <label>Status<select className={field} value={editing.status} onChange={event => update({ status: event.target.value as CouponStatus })}>{['Draft', 'Active', 'Paused', 'Expired'].map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Valid from<input type="date" className={field} value={editing.validFrom} onChange={event => update({ validFrom: event.target.value })} /></label>
      <label>Valid to<input type="date" className={field} value={editing.validTo} onChange={event => update({ validTo: event.target.value })} /></label>
      <label>Total usage limit (optional)<input type="number" min="1" className={field} value={editing.totalLimit ?? ''} onChange={event => update({ totalLimit: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>
      <label>Per-customer limit (optional)<input type="number" min="1" className={field} value={editing.customerLimit ?? ''} onChange={event => update({ customerLimit: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>
    </div>
    {editing.appliesTo === 'selected' && <fieldset><legend>Select deals</legend><div className="max-h-48 overflow-auto">{initial.deals.map(deal => <label key={deal.id} className="block"><input type="checkbox" checked={editing.dealIds.includes(deal.id)} onChange={event => update({ dealIds: event.target.checked ? [...editing.dealIds, deal.id] : editing.dealIds.filter(id => id !== deal.id) })} /> {deal.title} ({deal.id})</label>)}</div></fieldset>}
    <div className="space-y-2">{([['firstBookingOnly', 'First booking only'], ['allowDeal', 'Can combine with deal prices'], ['allowEarlyBird', 'Can combine with early-bird'], ['includeTaxes', 'Discount total including taxes (flights)']] as const).map(([key, label]) => <label key={key} className="block"><input type="checkbox" checked={editing[key]} onChange={event => update({ [key]: event.target.checked })} /> {label}</label>)}</div>
    <p className="text-sm">Flights default to pre-tax base. Hotel and package quoted totals are treated as the base because taxes are not separated.</p>
    <button className="rounded bg-primary-600 px-4 py-2 text-white">Save coupon</button> <button type="button" className="underline" onClick={() => setEditing(undefined)}>Cancel</button></form>}
    <section className="space-y-3 rounded border bg-white p-5"><h2 className="text-lg font-bold">Test a coupon</h2><p className="text-sm">Usage and booking counts below are examples; actual checks are browser-local.</p><div className="grid gap-3 sm:grid-cols-3">
      <label>Code<input className={field} value={testCode} onChange={event => { setTestCode(event.target.value); setTestResult(''); }} /></label>
      <label>Booking type<select className={field} value={basket.type} onChange={event => changeBasket({ type: event.target.value as CouponBasket['type'] })}><option value="flight">Flight</option><option value="hotel">Hotel</option><option value="package">Package</option></select></label>
      <label>Deal ID<input className={field} value={basket.dealId} onChange={event => changeBasket({ dealId: event.target.value })} /></label>
      {([['subtotal', 'Pre-tax base'], ['total', 'Total'], ['totalUses', 'Total uses'], ['customerUses', 'Customer uses'], ['customerBookings', 'Customer bookings']] as const).map(([key, label]) => <label key={key}>{label}<input type="number" min="0" className={field} value={basket[key]} onChange={event => changeBasket({ [key]: Number(event.target.value) })} /></label>)}
      <label>Date<input type="date" className={field} value={basket.date} onChange={event => changeBasket({ date: event.target.value })} /></label><label>Email (optional)<input type="email" className={field} value={basket.email} onChange={event => changeBasket({ email: event.target.value })} /></label>
    </div><label className="mr-4"><input type="checkbox" checked={basket.isDeal} onChange={event => changeBasket({ isDeal: event.target.checked })} /> Deal price</label><label><input type="checkbox" checked={basket.earlyBird} onChange={event => changeBasket({ earlyBird: event.target.checked })} /> Early-bird</label>
    <button type="button" className="block rounded bg-primary-600 px-4 py-2 text-white" onClick={() => { try { const result = calculateCoupon(testCode, coupons.find(item => item.code.toUpperCase() === testCode.trim().toUpperCase()), { ...basket, floor: loadCouponFloor(localStorage) }); setTestResult('error' in result ? result.error : `Discount: NGN ${result.discount}; total: NGN ${result.total}`); } catch (reason) { setTestResult(reason instanceof Error ? reason.message : 'Unable to test coupon.'); } }}>Test coupon</button>{testResult && <p role="status">{testResult}</p>}</section>
  </div>;
}
