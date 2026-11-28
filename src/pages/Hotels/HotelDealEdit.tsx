import { useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Save } from 'lucide-react';
import {
  blankDraft, commonAmenities, getHotelDeals, getMissingHotelDealDetails, mealPlans, newId, occupancies,
  saveHotelDeal, updateHotelDeal,
  type DealExceptionType, type HotelDealDraft, type HotelDealException, type HotelDealRate,
  type HotelDealStatus, type HotelDealType, type MealPlan,
} from '../../services/hotelDealsService';
import { quoteHotelStay } from '../../utils/hotelStayPricing';

const input = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100';
const label = 'block text-sm font-medium text-gray-700';
const button = 'rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50';
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const optionalNumber = (value: string) => value === '' ? undefined : Number(value);
const errorMessage = (error: unknown) => error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  ? 'Browser storage is full. Your edits are still open here; remove photos or free storage and try saving again.'
  : error instanceof Error ? error.message : 'An unexpected error occurred. Your edits are still open here.';

async function compressPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > 2 * 1024 * 1024) throw new Error(`${file.name}: image must be under 2 MB.`);
  const image = await createImageBitmap(file);
  try {
    let scale = Math.min(1, 1200 / image.width);
    let quality = 0.82;
    let blob: Blob | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is unavailable in this browser.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) throw new Error('Could not compress this image.');
      if (blob.size <= 1024 * 1024) break;
      scale *= 0.8;
      quality = Math.max(0.5, quality - 0.08);
    }
    if (!blob || blob.size > 1024 * 1024) throw new Error('Could not compress this image below 1 MB.');
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read image.'));
      reader.onerror = () => reject(new Error('Could not read image.'));
      reader.readAsDataURL(blob);
    });
  } finally { image.close(); }
}

function RateGrid({ roomId, rates, onChange, currency }: { roomId: string; rates: HotelDealRate[]; onChange: (rates: HotelDealRate[]) => void; currency: string }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Per night ({currency})</th>{mealPlans.map(plan => <th className="p-2 text-left capitalize" key={plan}>{plan.replaceAll('-', ' ')}</th>)}</tr></thead>
    <tbody>{occupancies.map(occupancy => <tr key={occupancy}><th className="p-2 text-left capitalize">{occupancy.replace('-', ' ')}</th>{mealPlans.map(mealPlan => {
      const rate = rates.find(item => item.roomTypeId === roomId && item.occupancy === occupancy && item.mealPlan === mealPlan);
      return <td className="p-1" key={mealPlan}><input aria-label={`${occupancy} ${mealPlan} rate`} className={input} type="number" min="0" step="0.01" placeholder="—" value={rate?.price ?? ''} onChange={event => {
        const remaining = rates.filter(item => !(item.roomTypeId === roomId && item.occupancy === occupancy && item.mealPlan === mealPlan));
        onChange(event.target.value === '' ? remaining : [...remaining, { roomTypeId: roomId, occupancy, mealPlan, price: Number(event.target.value) }]);
      }} /></td>;
    })}</tr>)}</tbody></table></div>;
}

export default function HotelDealEdit() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const [initial] = useState(() => {
    try {
      if (isNew) return { deal: blankDraft(), error: '' };
      const found = getHotelDeals().find(item => item.id === id);
      if (!found) return { deal: null, error: 'Hotel deal not found.' };
      const draft: HotelDealDraft = found;
      return { deal: draft, error: '' };
    } catch (error) { return { deal: null, error: errorMessage(error) }; }
  });
  const [deal, setDeal] = useState<HotelDealDraft | null>(initial.deal);
  const [step, setStep] = useState(1);
  const [error, setError] = useState(initial.error);
  const [notice, setNotice] = useState('');
  const [customAmenity, setCustomAmenity] = useState('');
  const [uploading, setUploading] = useState(false);
  const [sample, setSample] = useState<{ roomId: string; date: string; nights: number; adults: number; children: number; mealPlan: MealPlan }>({ roomId: '', date: '', nights: 3, adults: 2, children: 0, mealPlan: 'room-only' });
  if (!deal) return <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error} <button className="underline" onClick={() => navigate('/hotels/deals')}>Back to Hotel Deals</button></div>;

  const change = (patch: Partial<HotelDealDraft>) => setDeal(current => current ? { ...current, ...patch } : current);
  const hotel = (patch: Partial<HotelDealDraft['hotel']>) => change({ hotel: { ...deal.hotel, ...patch } });
  const schedule = (patch: Partial<HotelDealDraft['schedule']>) => change({ schedule: { ...deal.schedule, ...patch } });
  const rules = (patch: Partial<HotelDealDraft['stayRules']>) => change({ stayRules: { ...deal.stayRules, ...patch } });
  const roomChange = (roomId: string, patch: Partial<HotelDealDraft['roomTypes'][number]>) => change({ roomTypes: deal.roomTypes.map(room => room.id === roomId ? { ...room, ...patch } : room) });
  const exceptionChange = (exceptionId: string, patch: Partial<HotelDealException>) => schedule({ exceptions: deal.schedule.exceptions.map(item => item.id === exceptionId ? { ...item, ...patch } : item) });
  const missing = getMissingHotelDealDetails(deal);
  const sampleRoom = sample.roomId || deal.roomTypes[0]?.id || '';
  const quote = quoteHotelStay(deal, sampleRoom, sample.date, sample.nights, sample.adults, sample.children, sample.mealPlan);
  const money = (amount: number) => `${deal.currency} ${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    if (files.length + deal.hotel.photos.length > 10) { setError('A gallery can contain at most 10 images.'); return; }
    setUploading(true);
    setError('');
    try {
      const photos: HotelDealDraft['hotel']['photos'] = [];
      for (const file of files) photos.push({ id: newId(), src: await compressPhoto(file), alt: file.name });
      setDeal(current => current ? { ...current, hotel: { ...current.hotel, photos: [...current.hotel.photos, ...photos], coverPhotoId: current.hotel.coverPhotoId || photos[0].id } } : current);
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setUploading(false); }
  };
  const save = () => {
    setError('');
    setNotice('');
    try {
      if (deal.status === 'Active' && missing.length) { setError(`Cannot activate. Complete: ${missing.join('; ')}.`); return; }
      if (isNew) {
        const saved = saveHotelDeal(deal);
        navigate(`/hotels/deals/${saved.id}/edit`, { replace: true });
        setNotice('Deal saved.');
      } else {
        if (!id) throw new Error('Hotel deal ID is missing.');
        updateHotelDeal(id, deal);
        setNotice('Deal saved.');
      }
    } catch (cause) { setError(errorMessage(cause)); }
  };
  return <div className="mx-auto max-w-5xl space-y-5">
    <div className="flex items-center gap-4"><button aria-label="Back to hotel deals" onClick={() => navigate('/hotels/deals')}><ArrowLeft size={20} /></button><div><h1 className="text-2xl font-bold text-gray-900">{isNew ? 'New Hotel Deal' : 'Edit Hotel Deal'}</h1><p className="text-sm text-gray-500">Step {step} of 7</p></div></div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {notice && <div role="status" className="rounded-lg bg-green-50 p-4 text-sm text-green-800">{notice}</div>}
    {deal.status === 'Active' && missing.length > 0 && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm"><strong>Cannot activate until complete:</strong><ul className="list-disc pl-5">{missing.map(item => <li key={item}>{item}</li>)}</ul></div>}
    <div className="space-y-5 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
      {step === 1 && <>
        <h2 className="text-lg font-semibold">Hotel details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Hotel name *<input className={input} value={deal.hotel.name} onChange={e => hotel({ name: e.target.value })} /></label>
          <label className={label}>Address or area *<input className={input} value={deal.hotel.location} onChange={e => hotel({ location: e.target.value })} /></label>
          <label className={label}>Star rating *<select className={input} value={deal.hotel.starRating ?? ''} onChange={e => hotel({ starRating: optionalNumber(e.target.value) })}><option value="">Select</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <label className={label}>Check-in time *<input type="time" className={input} value={deal.hotel.checkInTime} onChange={e => hotel({ checkInTime: e.target.value })} /></label>
          <label className={label}>Check-out time *<input type="time" className={input} value={deal.hotel.checkOutTime} onChange={e => hotel({ checkOutTime: e.target.value })} /></label>
        </div>
        <label className={label}>Hotel description *<textarea className={input} rows={3} value={deal.hotel.description} onChange={e => hotel({ description: e.target.value })} /></label>
        <label className={label}>House rules<textarea className={input} rows={2} value={deal.hotel.houseRules} onChange={e => hotel({ houseRules: e.target.value })} /></label>
        <fieldset><legend className={label}>Amenities</legend><div className="mt-2 flex flex-wrap gap-3">{commonAmenities.map(amenity => <label key={amenity} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deal.hotel.amenities.includes(amenity)} onChange={e => hotel({ amenities: e.target.checked ? [...deal.hotel.amenities, amenity] : deal.hotel.amenities.filter(item => item !== amenity) })} />{amenity}</label>)}</div></fieldset>
        <div className="flex gap-2"><label className={`${label} flex-1`}>Add other amenity<input className={input} value={customAmenity} onChange={e => setCustomAmenity(e.target.value)} /></label><button className={`${button} self-end`} onClick={() => { const name = customAmenity.trim(); if (name && !deal.hotel.amenities.some(item => item.toLowerCase() === name.toLowerCase())) hotel({ amenities: [...deal.hotel.amenities, name] }); setCustomAmenity(''); }}>Add other</button></div>
        {deal.hotel.amenities.filter(item => !commonAmenities.includes(item)).map(item => <span className="mr-3 text-sm" key={item}>{item} <button className="text-red-600" onClick={() => hotel({ amenities: deal.hotel.amenities.filter(a => a !== item) })} aria-label={`Remove ${item}`}>Remove</button></span>)}
        <div><label className={label}>Photo gallery * (up to 10, 2 MB each)<input className={input} type="file" accept="image/*" multiple disabled={uploading} onChange={upload} /></label><p className="mt-1 text-xs text-gray-500">Images are compressed to about 1200px wide. Choose one cover for search cards and the offers slider.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">{deal.hotel.photos.map(photo => <div key={photo.id} className="rounded-lg border p-3"><img src={photo.src} alt={photo.alt} className="h-32 w-full rounded object-cover" /><label className={label}>Image description<input className={input} value={photo.alt} onChange={e => hotel({ photos: deal.hotel.photos.map(item => item.id === photo.id ? { ...item, alt: e.target.value } : item) })} /></label><div className="mt-2 flex justify-between text-sm"><label><input type="radio" name="cover" checked={deal.hotel.coverPhotoId === photo.id} onChange={() => hotel({ coverPhotoId: photo.id })} /> Cover image</label><button className="text-red-600" onClick={() => hotel({ photos: deal.hotel.photos.filter(item => item.id !== photo.id), coverPhotoId: deal.hotel.coverPhotoId === photo.id ? '' : deal.hotel.coverPhotoId })}>Remove</button></div></div>)}</div>
      </>}
      {step === 2 && <>
        <h2 className="text-lg font-semibold">Room types</h2><p className="text-sm text-gray-600">Maximum guests includes adults and children. Availability is per room type.</p>
        {deal.roomTypes.map(room => <div key={room.id} className="space-y-3 rounded-lg border p-4"><div className="grid gap-3 sm:grid-cols-2"><label className={label}>Room type name *<input className={input} value={room.name} onChange={e => roomChange(room.id, { name: e.target.value })} /></label><label className={label}>Maximum guests *<input className={input} type="number" min="1" value={room.maxGuests ?? ''} onChange={e => roomChange(room.id, { maxGuests: optionalNumber(e.target.value) })} /></label><label className={label}>Bed type (optional)<input className={input} value={room.bedType} onChange={e => roomChange(room.id, { bedType: e.target.value })} /></label><label className={label}>Default rooms available per night *<input className={input} type="number" min="1" value={room.defaultRoomsAvailablePerNight ?? ''} onChange={e => roomChange(room.id, { defaultRoomsAvailablePerNight: optionalNumber(e.target.value) })} /></label></div><label className={label}>Description (optional)<textarea className={input} value={room.description} onChange={e => roomChange(room.id, { description: e.target.value })} /></label><button className="text-sm text-red-600" onClick={() => { if (!window.confirm('Remove this room type and its rates? Review exceptions that select this room afterwards.')) return; change({ roomTypes: deal.roomTypes.filter(item => item.id !== room.id), schedule: { ...deal.schedule, defaultRates: deal.schedule.defaultRates.filter(rate => rate.roomTypeId !== room.id), exceptions: deal.schedule.exceptions.map(item => ({ ...item, roomTypeIds: item.roomTypeIds === null ? null : item.roomTypeIds.filter(id => id !== room.id), rates: item.rates.filter(rate => rate.roomTypeId !== room.id) })) } }); }}>Remove room type</button></div>)}
        <button className={button} onClick={() => change({ roomTypes: [...deal.roomTypes, { id: newId(), name: '', description: '', bedType: '' }] })}>Add room type</button>
      </>}
      {step === 3 && <>
        <h2 className="text-lg font-semibold">Deal and rates</h2>
        <label className={label}>Deal title *<input className={input} value={deal.title} onChange={e => change({ title: e.target.value })} /></label>
        <label className={label}>Deal description *<textarea className={input} rows={3} value={deal.description} onChange={e => change({ description: e.target.value })} /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className={label}>Deal type<select className={input} value={deal.dealType} onChange={e => change({ dealType: e.target.value as HotelDealType })}><option value="percentage-off">Percentage off</option><option value="fixed-nightly-rate">Fixed nightly rate</option><option value="free-nights">Free nights</option><option value="bundle">Bundle</option></select></label><label className={label}>Currency<select className={input} value={deal.currency} onChange={e => change({ currency: e.target.value })}>{['NGN', 'USD', 'GBP', 'EUR', 'CAD'].map(c => <option key={c}>{c}</option>)}</select></label></div>
        {deal.dealType === 'percentage-off' && <label className={label}>Discount percentage *<input className={input} type="number" min="0" max="100" value={deal.discount ?? ''} onChange={e => change({ discount: optionalNumber(e.target.value) })} /></label>}
        {deal.dealType === 'free-nights' && <div className="space-y-3 rounded-lg bg-blue-50 p-4"><div className="grid grid-cols-2 gap-3"><label className={label}>Stay X nights *<input className={input} type="number" min="2" value={deal.stayNights ?? ''} onChange={e => change({ stayNights: optionalNumber(e.target.value) })} /></label><label className={label}>Pay Y nights *<input className={input} type="number" min="1" value={deal.payNights ?? ''} onChange={e => change({ payNights: optionalNumber(e.target.value) })} /></label></div><label className="text-sm"><input type="checkbox" checked={deal.repeatFreeNights} onChange={e => change({ repeatFreeNights: e.target.checked })} /> Repeat for every X nights</label><p className="text-xs">Enter normal rates. The cheapest eligible nights of the stay are free.</p></div>}
        <p className="text-sm text-gray-600">Enter normal nightly rates per room type and meal plan. Blank means not offered. Single or double is the base; extra adults and children are added per guest.</p>
        {deal.roomTypes.map(room => <div key={room.id} className="rounded-lg border p-3"><h3 className="font-semibold">{room.name || 'Unnamed room'}</h3><RateGrid roomId={room.id} rates={deal.schedule.defaultRates} currency={deal.currency} onChange={rates => schedule({ defaultRates: rates })} /></div>)}
      </>}
      {step === 4 && <>
        <h2 className="text-lg font-semibold">Stay rules</h2><div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Check-in from *<input className={input} type="date" value={deal.stayRules.validCheckInStartDate} onChange={e => rules({ validCheckInStartDate: e.target.value })} /></label>
          <label className={label}>Check-in to *<input className={input} type="date" value={deal.stayRules.validCheckInEndDate} onChange={e => rules({ validCheckInEndDate: e.target.value })} /></label>
          <label className={label}>Minimum nights *<input className={input} type="number" min="1" value={deal.stayRules.minimumNights ?? ''} onChange={e => rules({ minimumNights: optionalNumber(e.target.value) })} /></label>
          <label className={label}>Maximum nights (optional)<input className={input} type="number" min="1" value={deal.stayRules.maximumNights ?? ''} onChange={e => rules({ maximumNights: optionalNumber(e.target.value) })} /></label>
          <label className={label}>Book at least X days in advance *<input className={input} type="number" min="0" value={deal.stayRules.bookAtLeastDaysInAdvance ?? ''} onChange={e => rules({ bookAtLeastDaysInAdvance: optionalNumber(e.target.value) })} /></label>
        </div><fieldset><legend className={label}>Allowed check-in weekdays *</legend><div className="mt-2 flex flex-wrap gap-3">{weekdays.map((day, i) => <label className="text-sm" key={day}><input type="checkbox" checked={deal.stayRules.allowedCheckInWeekdays.includes(i)} onChange={e => rules({ allowedCheckInWeekdays: e.target.checked ? [...deal.stayRules.allowedCheckInWeekdays, i] : deal.stayRules.allowedCheckInWeekdays.filter(n => n !== i) })} /> {day}</label>)}</div></fieldset><p className="text-sm text-gray-600">Add blackout dates or ranges as closed exceptions in the schedule.</p>
      </>}
      {step === 5 && <>
        <h2 className="text-lg font-semibold">Inclusions and cancellation</h2>
        <label className={label}>Inclusions (one per line)<textarea className={input} rows={4} value={deal.inclusions.join('\n')} onChange={e => change({ inclusions: e.target.value.split('\n') })} placeholder={'Breakfast\nTransfer\nLate checkout'} /></label>
        <label className="block text-sm"><input type="checkbox" checked={deal.taxesAndFeesIncluded} onChange={e => change({ taxesAndFeesIncluded: e.target.checked })} /> Taxes and fees included</label>
        <label className={label}>Cancellation policy<select className={input} value={deal.cancellationPolicy.type} onChange={e => change({ cancellationPolicy: { ...deal.cancellationPolicy, type: e.target.value as 'free-until' | 'non-refundable' } })}><option value="non-refundable">Non-refundable</option><option value="free-until">Free until X days before arrival</option></select></label>
        {deal.cancellationPolicy.type === 'free-until' && <label className={label}>Days before arrival *<input className={input} type="number" min="0" value={deal.cancellationPolicy.daysBefore ?? ''} onChange={e => change({ cancellationPolicy: { ...deal.cancellationPolicy, daysBefore: optionalNumber(e.target.value) } })} /></label>}
      </>}
      {step === 6 && <>
        <h2 className="text-lg font-semibold">Schedule and availability</h2><div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Availability from *<input className={input} type="date" value={deal.schedule.dateRangeStart} onChange={e => schedule({ dateRangeStart: e.target.value })} /></label><label className={label}>Availability to *<input className={input} type="date" value={deal.schedule.dateRangeEnd} onChange={e => schedule({ dateRangeEnd: e.target.value })} /></label>
          <label className={label}>Sales from *<input className={input} type="date" value={deal.salesStartDate} onChange={e => change({ salesStartDate: e.target.value })} /></label><label className={label}>Sales to *<input className={input} type="date" value={deal.salesEndDate} onChange={e => change({ salesEndDate: e.target.value })} /></label>
        </div><p className="text-sm text-gray-600">Exceptions use room defaults for blank fields. Single dates take precedence over date ranges, then weekday ranges. For overlapping exceptions of the same type, the last one wins.</p>
        {deal.schedule.exceptions.map(exception => <div key={exception.id} className="space-y-3 rounded-lg border p-4"><div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Room types<select className={input} value={exception.roomTypeIds === null ? 'all' : 'selected'} onChange={e => exceptionChange(exception.id, { roomTypeIds: e.target.value === 'all' ? null : deal.roomTypes.map(room => room.id) })}><option value="all">All room types</option><option value="selected">Selected room types</option></select></label>
          <label className={label}>Applies to<select className={input} value={exception.type} onChange={e => exceptionChange(exception.id, { type: e.target.value as DealExceptionType })}><option value="single-date">Single date</option><option value="date-range">Date range</option><option value="weekday-range">Weekdays within a range</option></select></label>
          {exception.type === 'single-date' ? <label className={label}>Date<input className={input} type="date" value={exception.date} onChange={e => exceptionChange(exception.id, { date: e.target.value })} /></label> : <><label className={label}>From<input className={input} type="date" value={exception.startDate} onChange={e => exceptionChange(exception.id, { startDate: e.target.value })} /></label><label className={label}>To<input className={input} type="date" value={exception.endDate} onChange={e => exceptionChange(exception.id, { endDate: e.target.value })} /></label></>}
        </div>{exception.roomTypeIds !== null && <fieldset><legend className={label}>Select room types *</legend><div className="mt-2 flex flex-wrap gap-3">{deal.roomTypes.map(room => <label className="text-sm" key={room.id}><input type="checkbox" checked={exception.roomTypeIds?.includes(room.id) ?? false} onChange={e => exceptionChange(exception.id, { roomTypeIds: e.target.checked ? [...(exception.roomTypeIds ?? []), room.id] : (exception.roomTypeIds ?? []).filter(id => id !== room.id) })} /> {room.name || 'Unnamed room'}</label>)}</div></fieldset>}
        {exception.type === 'weekday-range' && <div className="flex flex-wrap gap-3">{weekdays.map((day, i) => <label key={day} className="text-sm"><input type="checkbox" checked={exception.daysOfWeek.includes(i)} onChange={e => exceptionChange(exception.id, { daysOfWeek: e.target.checked ? [...exception.daysOfWeek, i] : exception.daysOfWeek.filter(n => n !== i) })} /> {day}</label>)}</div>}
          <label className="block text-sm"><input type="checkbox" checked={exception.closed} onChange={e => exceptionChange(exception.id, { closed: e.target.checked })} /> No sales on these dates</label>
          {!exception.closed && <><label className={label}>Rooms available per night, per selected room type (blank inherits its default)<input className={input} type="number" min="0" value={exception.roomsAvailablePerNight ?? ''} onChange={e => exceptionChange(exception.id, { roomsAvailablePerNight: optionalNumber(e.target.value) })} /></label><p className="text-sm text-gray-500">Rate overrides by room type (blank inherits its default)</p>{deal.roomTypes.filter(room => exception.roomTypeIds === null || exception.roomTypeIds.includes(room.id)).map(room => <div key={room.id}><h4 className="text-sm font-semibold">{room.name || 'Unnamed room'}</h4><RateGrid roomId={room.id} rates={exception.rates} currency={deal.currency} onChange={rates => exceptionChange(exception.id, { rates })} /></div>)}</>}
          <label className={label}>Note<input className={input} value={exception.note} onChange={e => exceptionChange(exception.id, { note: e.target.value })} /></label><button className="text-sm text-red-600" onClick={() => schedule({ exceptions: deal.schedule.exceptions.filter(item => item.id !== exception.id) })}>Remove exception</button>
        </div>)}
        <button className={button} onClick={() => schedule({ exceptions: [...deal.schedule.exceptions, { id: newId(), type: 'single-date', date: '', startDate: '', endDate: '', daysOfWeek: [], roomTypeIds: null, rates: [], closed: false, note: '' }] })}>Add exception</button>
      </>}
      {step === 7 && <>
        <h2 className="text-lg font-semibold">Display and customer preview</h2><div className="grid gap-4 sm:grid-cols-2"><label className={label}>Status<select className={input} value={deal.status} onChange={e => change({ status: e.target.value as HotelDealStatus })}>{['Draft', 'Active', 'Paused', 'Expired'].map(status => <option key={status}>{status}</option>)}</select></label><label className={label}>Display order<input className={input} type="number" value={deal.displayOrder} onChange={e => change({ displayOrder: Number(e.target.value) })} /></label></div>
        <label className="block text-sm"><input type="checkbox" checked={deal.featured} onChange={e => change({ featured: e.target.checked })} /> Featured</label><label className={label}>Internal notes<textarea className={input} value={deal.internalNotes} onChange={e => change({ internalNotes: e.target.value })} /></label>
        <div className="space-y-3 rounded-xl border p-4"><h3 className="font-semibold">Sample stay preview (one room)</h3><div className="grid gap-3 sm:grid-cols-3">
          <label className={label}>Room<select className={input} value={sampleRoom} onChange={e => setSample({ ...sample, roomId: e.target.value })}><option value="">Select</option>{deal.roomTypes.map(room => <option key={room.id} value={room.id}>{room.name || 'Unnamed room'}</option>)}</select></label>
          <label className={label}>Check-in<input className={input} type="date" value={sample.date} onChange={e => setSample({ ...sample, date: e.target.value })} /></label>
          <label className={label}>Nights<input className={input} type="number" min="1" max="365" value={sample.nights} onChange={e => setSample({ ...sample, nights: Number(e.target.value) })} /></label>
          <label className={label}>Adults<input className={input} type="number" min="1" value={sample.adults} onChange={e => setSample({ ...sample, adults: Number(e.target.value) })} /></label>
          <label className={label}>Children<input className={input} type="number" min="0" value={sample.children} onChange={e => setSample({ ...sample, children: Number(e.target.value) })} /></label>
          <label className={label}>Meal plan<select className={input} value={sample.mealPlan} onChange={e => setSample({ ...sample, mealPlan: e.target.value as MealPlan })}>{mealPlans.map(plan => <option value={plan} key={plan}>{plan}</option>)}</select></label>
        </div>{deal.hotel.photos.find(photo => photo.id === deal.hotel.coverPhotoId) && <img className="h-40 rounded object-cover" src={deal.hotel.photos.find(photo => photo.id === deal.hotel.coverPhotoId)?.src} alt={deal.hotel.name} />}<p className="font-semibold">{deal.hotel.name} · {deal.title}</p>
        {deal.dealType === 'free-nights' && <p className="text-sm">Stay {deal.stayNights ?? 'X'}, pay {deal.payNights ?? 'Y'}: {deal.repeatFreeNights ? 'repeats for every X nights' : 'applies once per stay'}; cheapest nights are free.</p>}
        {'error' in quote ? <p className="text-sm text-gray-600">{quote.error}</p> : <><ul className="text-sm">{quote.nightly?.map(night => <li key={night.date}>{night.date}: {money(night.amount)}{night.free ? ' — free' : ''}</li>)}</ul><p className="font-semibold">Total: {money(quote.total ?? 0)}</p></>}
        <p className="text-sm">Included: {deal.inclusions.filter(item => item.trim()).join(', ') || 'None specified'}. Taxes and fees {deal.taxesAndFeesIncluded ? 'included' : 'not included'}.</p><p className="text-sm">Cancellation: {deal.cancellationPolicy.type === 'non-refundable' ? 'Non-refundable' : `Free until ${deal.cancellationPolicy.daysBefore ?? 'X'} days before arrival`}.</p></div>
      </>}
    </div>
    <div className="flex justify-between gap-3"><button className={button} onClick={() => navigate('/hotels/deals')}>Cancel</button><div className="flex gap-2"><button className={button} disabled={step === 1} onClick={() => setStep(step - 1)}>Previous</button>{step < 7 && <button className={button} onClick={() => setStep(step + 1)}>Next <ChevronRight className="inline" size={16} /></button>}<button disabled={uploading} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white" onClick={save}><Save className="mr-1 inline" size={16} /> Save deal</button></div></div>
  </div>;
}
