import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getAirlineDeals } from '../../services/airlineDealsService';
import { getHotelDeals, mealPlans, type MealPlan } from '../../services/hotelDealsService';
import { getPackageDeals } from '../../services/packageDealsService';
import { createAdminDealBooking, quoteAdminDeal, type AdminQuote, type DealSelection } from '../../services/createDealBooking';
import { lagosToday } from '../../seeds/dealSeeds';
import { canManageTeam, getCurrentActorRole } from '../../utils/accountAccess';
import { packageSharingTypes, type PackageSharing } from '../../utils/packageDealPricing';

const input = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold';
const label = 'block text-sm font-medium';
type RoomInput = { sharing: PackageSharing; adults: number; ages: string };
const fieldError = (error: unknown) => error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  ? 'Browser storage is full. Your form is still open; free space and try again.'
  : error instanceof Error ? error.message : 'Unable to process this booking.';

export default function CreateDealBooking() {
  const { dealType } = useParams();
  const navigate = useNavigate();
  const locked = useRef(false);
  const [dealId, setDealId] = useState('');
  const [departure, setDeparture] = useState('');
  const [flightPeople, setFlightPeople] = useState([{ name: '', dateOfBirth: '' }]);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [rooms, setRooms] = useState(1);
  const [roomTypeId, setRoomTypeId] = useState('');
  const [mealPlan, setMealPlan] = useState<MealPlan>('room-only');
  const [packageRooms, setPackageRooms] = useState<RoomInput[]>([{ sharing: 'twin', adults: 2, ages: '' }]);
  const [names, setNames] = useState<string[]>([]);
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '', specialRequests: '' });
  const [payment, setPayment] = useState({ amount: '', date: lagosToday(), method: '' });
  const [preview, setPreview] = useState<{ quote: AdminQuote; selection: string }>();
  const [error, setError] = useState('');
  const data = useMemo(() => {
    try {
      if (dealType === 'flight') return { flights: getAirlineDeals().filter(deal => deal.status === 'Active'), hotels: [], packages: [], error: '' };
      if (dealType === 'hotel') return { flights: [], hotels: getHotelDeals().filter(deal => deal.status === 'Active'), packages: [], error: '' };
      if (dealType === 'package') return { flights: [], hotels: [], packages: getPackageDeals().filter(deal => deal.status === 'Active'), error: '' };
      return { flights: [], hotels: [], packages: [], error: 'Choose a supported deal type.' };
    } catch (reason) { return { flights: [], hotels: [], packages: [], error: fieldError(reason) }; }
  }, [dealType]);
  const selectedHotel = data.hotels.find(deal => deal.id === dealId);
  const dealOptions = [...data.flights, ...data.hotels, ...data.packages];
  const parsedRooms = packageRooms.map(room => ({ sharing: room.sharing, adults: room.adults, childrenAges: room.ages.trim() ? room.ages.split(',').map(value => value.trim() === '' ? NaN : Number(value.trim())) : [] }));
  const travellerCount = parsedRooms.reduce((sum, room) => sum + (Number.isSafeInteger(room.adults) && room.adults > 0 ? room.adults : 0) + room.childrenAges.length, 0);
  let selection: DealSelection | undefined;
  if (dealType === 'flight') selection = { type: 'flight', dealId, departure, passengers: flightPeople };
  if (dealType === 'hotel') selection = { type: 'hotel', dealId, checkIn, checkOut, adults, children, rooms, roomTypeId, mealPlan };
  if (dealType === 'package') selection = { type: 'package', dealId, departure, rooms: parsedRooms, names: names.slice(0, travellerCount) };
  const selectionKey = JSON.stringify(selection);
  const review = () => {
    if (!selection) return;
    try {
      const quote = quoteAdminDeal(selection);
      if ('error' in quote) { setPreview(undefined); setError(quote.error); return; }
      setPreview({ quote, selection: selectionKey }); setError('');
    } catch (reason) { setPreview(undefined); setError(fieldError(reason)); }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (locked.current || !selection) return;
    if (!preview || preview.selection !== selectionKey) { setError('Review the current selection and price before booking.'); return; }
    locked.current = true;
    try {
      const result = createAdminDealBooking(selection, preview.quote, customer, { amount: Number(payment.amount), date: payment.date, method: payment.method });
      navigate(`/bookings/record/${result.source}/${encodeURIComponent(result.id)}?type=${result.type}`);
    } catch (reason) { setError(fieldError(reason)); locked.current = false; }
  };
  if (!canManageTeam(getCurrentActorRole())) return <p role="alert">You do not have permission to create bookings.</p>;
  if (data.error || !selection) return <p role="alert">{data.error}</p>;
  return <form className="mx-auto max-w-5xl space-y-6" onSubmit={submit}>
    <header><Link className="text-sm text-primary-700 underline" to="/bookings/create">Back to booking types</Link><h1 className="mt-2 text-2xl font-bold">Create {dealType} deal booking</h1>
      <p className="text-sm text-gray-600">Bookings and changes here are stored in this browser only; they do not reach the customer site or other devices yet.</p><p className="text-sm text-gray-600">No payment is processed. Availability is not reserved.</p></header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
    <section className="space-y-4 rounded-lg border bg-white p-6"><h2 className="font-semibold">Deal and selection</h2>
      <label className={label}>Active deal<select required className={input} value={dealId} onChange={event => { setDealId(event.target.value); setRoomTypeId(''); }}><option value="">Choose a deal</option>{dealOptions.map(deal => <option key={deal.id} value={deal.id}>{deal.title}</option>)}</select></label>
      {(dealType === 'flight' || dealType === 'package') && <label className={label}>Departure date<input required type="date" className={input} value={departure} onChange={event => setDeparture(event.target.value)} /></label>}
      {dealType === 'flight' && <><p className="text-sm">Age at departure: infant 0-1, child 2-11, adult 12+. One infant per adult; infants do not take seats. Confirm with the airline.</p>
        {flightPeople.map((person, index) => <div className="grid gap-3 sm:grid-cols-2" key={index}><label className={label}>Passenger {index + 1} name<input required className={input} value={person.name} onChange={event => setFlightPeople(current => current.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} /></label><label className={label}>Passenger {index + 1} date of birth<input required type="date" className={input} value={person.dateOfBirth} onChange={event => setFlightPeople(current => current.map((item, i) => i === index ? { ...item, dateOfBirth: event.target.value } : item))} /></label>{index > 0 && <button type="button" className={button} onClick={() => setFlightPeople(current => current.filter((_, i) => i !== index))}>Remove passenger {index + 1}</button>}</div>)}
        <button type="button" className={button} onClick={() => setFlightPeople(current => [...current, { name: '', dateOfBirth: '' }])}>Add passenger</button></>}
      {dealType === 'hotel' && <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Check-in<input required type="date" className={input} value={checkIn} onChange={event => setCheckIn(event.target.value)} /></label><label className={label}>Check-out<input required type="date" className={input} value={checkOut} onChange={event => setCheckOut(event.target.value)} /></label>
        <label className={label}>Adults<input required type="number" min="1" className={input} value={adults} onChange={event => setAdults(Number(event.target.value))} /></label><label className={label}>Children<input required type="number" min="0" className={input} value={children} onChange={event => setChildren(Number(event.target.value))} /></label>
        <label className={label}>Rooms<input required type="number" min="1" max="5" className={input} value={rooms} onChange={event => setRooms(Number(event.target.value))} /></label><label className={label}>Room type<select required className={input} value={roomTypeId} onChange={event => setRoomTypeId(event.target.value)}><option value="">Choose room</option>{selectedHotel?.roomTypes.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
        <label className={label}>Meal plan<select className={input} value={mealPlan} onChange={event => setMealPlan(event.target.value as MealPlan)}>{mealPlans.map(plan => <option key={plan} value={plan}>{plan.replaceAll('-', ' ')}</option>)}</select></label>
      </div>}
      {dealType === 'package' && <><p className="text-sm">Assign at least one adult to each room and enter each child's age.</p>{packageRooms.map((room, index) => <div key={index} className="grid gap-3 rounded border p-3 sm:grid-cols-3">
        <label className={label}>Room {index + 1} sharing<select className={input} value={room.sharing} onChange={event => setPackageRooms(current => current.map((item, i) => i === index ? { ...item, sharing: event.target.value as PackageSharing } : item))}>{packageSharingTypes.map(type => <option key={type}>{type}</option>)}</select></label>
        <label className={label}>Adults<input type="number" min="1" className={input} value={room.adults} onChange={event => setPackageRooms(current => current.map((item, i) => i === index ? { ...item, adults: Number(event.target.value) } : item))} /></label>
        <label className={label}>Child ages (comma-separated)<input className={input} value={room.ages} onChange={event => setPackageRooms(current => current.map((item, i) => i === index ? { ...item, ages: event.target.value } : item))} /></label>
        {index > 0 && <button type="button" className={button} onClick={() => setPackageRooms(current => current.filter((_, i) => i !== index))}>Remove room {index + 1}</button>}
      </div>)}
        <button type="button" className={button} onClick={() => setPackageRooms(current => [...current, { sharing: 'twin', adults: 2, ages: '' }])}>Add room</button>
        {Array.from({ length: Math.min(travellerCount, 50) }, (_, index) => <label key={index} className={label}>Traveller {index + 1} name (room order)<input required className={input} value={names[index] ?? ''} onChange={event => setNames(current => { const next = [...current]; next[index] = event.target.value; return next; })} /></label>)}
      </>}
      <button type="button" className={button} onClick={review}>Review price and availability</button>
      {preview && preview.selection === selectionKey && <p role="status">Total: {preview.quote.currency} {preview.quote.total.toLocaleString()} {preview.quote.type === 'package' && `· Deposit ${preview.quote.price.deposit.toLocaleString()} · Balance due ${preview.quote.price.balanceDueDate}`}</p>}
    </section>
    <section className="grid gap-3 rounded-lg border bg-white p-6 sm:grid-cols-2"><h2 className="font-semibold sm:col-span-2">Customer and manual payment</h2>
      <label className={label}>Customer name<input required className={input} value={customer.name} onChange={event => setCustomer({ ...customer, name: event.target.value })} /></label>
      <label className={label}>Email<input required type="email" className={input} value={customer.email} onChange={event => setCustomer({ ...customer, email: event.target.value })} /></label>
      <label className={label}>Phone<input required type="tel" className={input} value={customer.phone} onChange={event => setCustomer({ ...customer, phone: event.target.value })} /></label>
      <label className={label}>Special requests (optional)<textarea maxLength={500} className={input} value={customer.specialRequests} onChange={event => setCustomer({ ...customer, specialRequests: event.target.value })} /></label>
      <label className={label}>Payment received (0 if unpaid)<input required type="number" min="0" step="0.01" className={input} value={payment.amount} onChange={event => setPayment({ ...payment, amount: event.target.value })} /></label>
      <label className={label}>Payment date<input required type="date" className={input} value={payment.date} onChange={event => setPayment({ ...payment, date: event.target.value })} /></label>
      <label className={label}>Payment method note (or none)<input required className={input} value={payment.method} onChange={event => setPayment({ ...payment, method: event.target.value })} /></label>
    </section>
    <button className="rounded-lg bg-primary-600 px-4 py-3 font-semibold text-white" type="submit">Create booking</button>
  </form>;
}
