import { useState, type ChangeEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { blankPackageDeal, commonPackageExclusions, commonPackageInclusions, getPackageDeals, packageDealId, packageDealIssues, savePackageDeal, updatePackageDeal } from '../../services/packageDealsService';
import { packageSharingPlaces, packageSharingTypes } from '../../types/packageDeal';
import type { PackageDealDraft, PackageDealException, PackageDealStatus, PackageExceptionType, PackageSharing } from '../../types/packageDeal';
import { packageDepartureException, quotePackageDeal } from '../../utils/packageDealPricing';

const input = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 focus:border-primary-500 focus:ring-2 focus:ring-primary-100';
const button = 'rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50';
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const number = (value: string) => value === '' ? undefined : Number(value);
const name = (sharing: PackageSharing) => ({ single: 'Single', twin: 'Twin share', triple: 'Triple share', quad: 'Quad share' })[sharing];
const money = (value: number) => `NGN ${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const errorText = (error: unknown) => error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  ? 'Browser storage is full. Your edits are still open here; remove photos or free storage and try saving again.'
  : error instanceof Error ? error.message : 'An unexpected error occurred. Your edits are still open here.';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-gray-700">{label}{children}</label>;
}
function NumberField({ label, value, onChange, min = 0, step = '1' }: { label: string; value?: number; onChange: (value: number | undefined) => void; min?: number; step?: string }) {
  return <Field label={label}><input className={input} type="number" min={min} step={step} value={value ?? ''} onChange={event => onChange(number(event.target.value))} /></Field>;
}
function Days({ selected, onChange }: { selected: number[]; onChange: (days: number[]) => void }) {
  return <fieldset><legend className="text-sm font-medium">Days of the week</legend><div className="mt-2 flex flex-wrap gap-3">{weekdays.map((day, i) => <label key={day} className="text-sm"><input type="checkbox" checked={selected.includes(i)} onChange={event => onChange(event.target.checked ? [...selected, i] : selected.filter(value => value !== i))} /> {day}</label>)}</div></fieldset>;
}
async function compressPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > 2 * 1024 * 1024) throw new Error(`${file.name}: image must be under 2 MB.`);
  const image = await createImageBitmap(file);
  try {
    let scale = Math.min(1, 1200 / image.width), quality = 0.82;
    let blob: Blob | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is unavailable in this browser.');
      context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
      blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) throw new Error('Could not compress this image.');
      if (blob.size <= 1024 * 1024) break;
      scale *= 0.8; quality = Math.max(0.5, quality - 0.08);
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

function Checklist({ title, options, values, onChange }: { title: string; options: string[]; values: string[]; onChange: (values: string[]) => void }) {
  const [custom, setCustom] = useState('');
  return <fieldset className="space-y-2"><legend className="font-semibold">{title}</legend><div className="flex flex-wrap gap-3">{options.map(option => <label className="text-sm" key={option}><input type="checkbox" checked={values.includes(option)} onChange={event => onChange(event.target.checked ? [...values, option] : values.filter(item => item !== option))} /> {option}</label>)}</div>
    <div className="flex gap-2"><Field label={`Add other ${title.toLowerCase()}`}><input className={input} value={custom} onChange={event => setCustom(event.target.value)} /></Field><button type="button" className={`${button} self-end`} onClick={() => { const value = custom.trim(); if (value && !values.some(item => item.toLowerCase() === value.toLowerCase())) onChange([...values, value]); setCustom(''); }}>Add other</button></div>
    {values.filter(value => !options.includes(value)).map(value => <span className="mr-3 text-sm" key={value}>{value} <button type="button" className="text-red-700" aria-label={`Remove ${value}`} onClick={() => onChange(values.filter(item => item !== value))}>Remove</button></span>)}
  </fieldset>;
}

type SampleRoom = { id: string; sharing: PackageSharing; adults: number; ages: string };
export default function PackageDealEdit() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const [initial] = useState(() => {
    try { return { deal: isNew ? blankPackageDeal() : getPackageDeals().find(item => item.id === id) ?? null, error: '' }; }
    catch (error) { return { deal: null, error: errorText(error) }; }
  });
  const [deal, setDeal] = useState<PackageDealDraft | null>(initial.deal);
  const [error, setError] = useState(initial.error || (!initial.deal ? 'Package deal not found.' : ''));
  const [notice, setNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const [step, setStep] = useState(1);
  const [departure, setDeparture] = useState('');
  const [booking, setBooking] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [sampleRooms, setSampleRooms] = useState<SampleRoom[]>([{ id: packageDealId(), sharing: 'twin', adults: 2, ages: '' }]);
  if (!deal) return <div role="alert">{error} <button className="underline" onClick={() => navigate('/packages/deals')}>Back to Package Deals</button></div>;

  const change = (patch: Partial<PackageDealDraft>) => setDeal(current => current ? { ...current, ...patch } : current);
  const pricing = (patch: Partial<PackageDealDraft['pricing']>) => change({ pricing: { ...deal.pricing, ...patch } });
  const schedule = (patch: Partial<PackageDealDraft['schedule']>) => change({ schedule: { ...deal.schedule, ...patch } });
  const exceptionChange = (id: string, patch: Partial<PackageDealException>) => schedule({ exceptions: deal.schedule.exceptions.map(item => item.id === id ? { ...item, ...patch } : item) });
  const issues = packageDealIssues(deal);
  const previewException = /^\d{4}-\d{2}-\d{2}$/.test(departure) ? packageDepartureException(deal, departure) : undefined;
  const previewBookBy = previewException?.earlyBirdBookBy || deal.pricing.earlyBirdBookBy;
  const quote = quotePackageDeal(deal, { departureDate: departure, bookingDate: booking, rooms: sampleRooms.map(room => ({ sharing: room.sharing, adults: room.adults, childrenAges: room.ages.trim() ? room.ages.split(',').map(age => age.trim() === '' ? NaN : Number(age.trim())) : [] })) }, { preview: true });
  const placesLeft = sampleRooms.reduce((sum, room) => sum + packageSharingPlaces[room.sharing] - room.adults - (room.ages.trim() ? room.ages.split(',').filter(age => {
    const n = age.trim() === '' ? NaN : Number(age.trim());
    return deal.pricing.childBands.find(band => band.minAge !== undefined && n >= band.minAge && (band.maxAge === undefined || n <= band.maxAge))?.occupiesPlace;
  }).length : 0), 0);
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []); event.target.value = '';
    if (!files.length) return;
    if (files.length + deal.photos.length > 10) { setError('A gallery can contain at most 10 images.'); return; }
    setUploading(true); setError('');
    try {
      const photos: PackageDealDraft['photos'] = [];
      for (const file of files) photos.push({ id: packageDealId(), src: await compressPhoto(file), alt: file.name });
      setDeal(current => current ? { ...current, photos: [...current.photos, ...photos], coverPhotoId: current.coverPhotoId || photos[0].id } : current);
    } catch (cause) { setError(errorText(cause)); } finally { setUploading(false); }
  };
  const save = () => {
    setError(''); setNotice('');
    try {
      if (isNew) { savePackageDeal(deal); navigate('/packages/deals'); }
      else { if (!id) throw new Error('Package deal ID is missing.'); updatePackageDeal(id, deal); setNotice('Deal saved.'); }
    } catch (cause) { setError(errorText(cause)); }
  };
  return <div className="mx-auto max-w-5xl space-y-5">
    <div><button className="text-sm text-primary-700" onClick={() => navigate('/packages/deals')}>← Back to Package Deals</button><h1 className="mt-2 text-2xl font-bold">{isNew ? 'New Package Deal' : 'Edit Package Deal'}</h1><p className="text-sm text-gray-500">Step {step} of 6</p></div>
    <div aria-live="polite">{error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}{notice && <p className="rounded-lg bg-green-50 p-4 text-green-800">{notice}</p>}</div>
    {deal.status === 'Active' && issues.missing.length > 0 && <div role="alert" className="rounded-lg bg-amber-50 p-4"><strong>Cannot activate until complete:</strong><ul className="list-disc pl-5">{issues.missing.map(item => <li key={item}>{item}</li>)}</ul></div>}
    <div className="space-y-5 rounded-xl border bg-white p-4 shadow-sm sm:p-6">
      {step === 1 && <><h2 className="text-lg font-semibold">Package details</h2>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Title"><input className={input} value={deal.title} onChange={e => change({ title: e.target.value })} /></Field><Field label="Destination"><input className={input} value={deal.destination} onChange={e => change({ destination: e.target.value })} /></Field><Field label="Departure city"><input className={input} value={deal.departureCity} onChange={e => change({ departureCity: e.target.value })} /></Field><Field label="Meeting point"><input className={input} value={deal.meetingPoint} onChange={e => change({ meetingPoint: e.target.value })} /></Field><NumberField label="Duration days" min={1} value={deal.durationDays} onChange={value => change({ durationDays: value })} /><NumberField label="Duration nights" value={deal.durationNights} onChange={value => change({ durationNights: value })} /></div>
        <Field label="Description"><textarea className={input} rows={3} value={deal.description} onChange={e => change({ description: e.target.value })} /></Field>
        <Field label="Photo gallery (up to 10, 2 MB each)"><input className={input} type="file" accept="image/*" multiple disabled={uploading} onChange={upload} /></Field><p className="text-xs text-gray-500">Photos are compressed to about 1200px wide. Select one cover image.</p>
        <div className="grid gap-3 sm:grid-cols-2">{deal.photos.map(photo => <div key={photo.id} className="rounded-lg border p-3"><img className="h-32 w-full rounded object-cover" src={photo.src} alt={photo.alt} /><Field label="Image description"><input className={input} value={photo.alt} onChange={e => change({ photos: deal.photos.map(item => item.id === photo.id ? { ...item, alt: e.target.value } : item) })} /></Field><div className="mt-2 flex justify-between text-sm"><label><input type="radio" name="cover" checked={deal.coverPhotoId === photo.id} onChange={() => change({ coverPhotoId: photo.id })} /> Cover image</label><button className="text-red-700" onClick={() => change({ photos: deal.photos.filter(item => item.id !== photo.id), coverPhotoId: deal.coverPhotoId === photo.id ? '' : deal.coverPhotoId })}>Remove</button></div></div>)}</div>
      </>}
      {step === 2 && <><h2 className="text-lg font-semibold">Itinerary and inclusions</h2>
        {deal.itinerary.map(item => <div key={item.id} className="space-y-3 rounded-lg border p-4"><NumberField label="Day number" min={1} value={item.day} onChange={value => change({ itinerary: deal.itinerary.map(day => day.id === item.id ? { ...day, day: value } : day) })} /><Field label="Day title"><input className={input} value={item.title} onChange={e => change({ itinerary: deal.itinerary.map(day => day.id === item.id ? { ...day, title: e.target.value } : day) })} /></Field><Field label="Day description"><textarea className={input} value={item.description} onChange={e => change({ itinerary: deal.itinerary.map(day => day.id === item.id ? { ...day, description: e.target.value } : day) })} /></Field><button className="text-sm text-red-700" onClick={() => change({ itinerary: deal.itinerary.filter(day => day.id !== item.id) })}>Remove day</button></div>)}
        <button className={button} onClick={() => change({ itinerary: [...deal.itinerary, { id: packageDealId(), day: deal.itinerary.length + 1, title: '', description: '' }] })}>Add day</button>
        <Checklist title="Inclusions" options={commonPackageInclusions} values={deal.inclusions} onChange={inclusions => change({ inclusions })} /><Checklist title="Exclusions" options={commonPackageExclusions} values={deal.exclusions} onChange={exclusions => change({ exclusions })} />
        <Field label="Visa notes (optional)"><textarea className={input} value={deal.visaNotes} onChange={e => change({ visaNotes: e.target.value })} /></Field><Field label="Passport notes (optional)"><textarea className={input} value={deal.passportNotes} onChange={e => change({ passportNotes: e.target.value })} /></Field>
      </>}
      {step === 3 && <><h2 className="text-lg font-semibold">Pricing and group rules</h2><p className="text-sm text-gray-600">Prices are per person in NGN. A blank price is not offered. Early-bird prices apply to adults only.</p>
        {packageSharingTypes.map(type => <div key={type} className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-3"><label className="text-sm"><input type="checkbox" checked={deal.pricing.sharing[type].enabled} onChange={e => pricing({ sharing: { ...deal.pricing.sharing, [type]: { ...deal.pricing.sharing[type], enabled: e.target.checked } } })} /> {name(type)}</label><NumberField label={`${name(type)} standard price`} step="0.01" value={deal.pricing.sharing[type].standard} onChange={value => pricing({ sharing: { ...deal.pricing.sharing, [type]: { ...deal.pricing.sharing[type], standard: value } } })} /><NumberField label={`${name(type)} early-bird price`} step="0.01" value={deal.pricing.sharing[type].earlyBird} onChange={value => pricing({ sharing: { ...deal.pricing.sharing, [type]: { ...deal.pricing.sharing[type], earlyBird: value } } })} /></div>)}
        <Field label="Early-bird book-by date"><input className={input} type="date" value={deal.pricing.earlyBirdBookBy} onChange={e => pricing({ earlyBirdBookBy: e.target.value })} /></Field>
        <h3 className="font-semibold">Child age bands</h3><p className="text-sm text-gray-600">Leave maximum age blank for an open-ended band. Non-occupying infants share a parent's bed.</p>
        {deal.pricing.childBands.map(band => <div key={band.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-4"><NumberField label="Minimum age" value={band.minAge} onChange={value => pricing({ childBands: deal.pricing.childBands.map(item => item.id === band.id ? { ...item, minAge: value } : item) })} /><NumberField label="Maximum age (optional)" value={band.maxAge} onChange={value => pricing({ childBands: deal.pricing.childBands.map(item => item.id === band.id ? { ...item, maxAge: value } : item) })} /><NumberField label="Child price" step="0.01" value={band.price} onChange={value => pricing({ childBands: deal.pricing.childBands.map(item => item.id === band.id ? { ...item, price: value } : item) })} /><div className="space-y-2 self-end"><label className="block text-sm"><input type="checkbox" checked={band.occupiesPlace} onChange={e => pricing({ childBands: deal.pricing.childBands.map(item => item.id === band.id ? { ...item, occupiesPlace: e.target.checked } : item) })} /> Occupies a room place</label><button className="text-sm text-red-700" onClick={() => pricing({ childBands: deal.pricing.childBands.filter(item => item.id !== band.id) })}>Remove band</button></div></div>)}
        <button className={button} onClick={() => pricing({ childBands: [...deal.pricing.childBands, { id: packageDealId(), occupiesPlace: true }] })}>Add child band</button>
        <div className="grid gap-4 sm:grid-cols-2"><NumberField label="Maximum children per adult" value={deal.pricing.maxChildrenPerAdult} onChange={value => pricing({ maxChildrenPerAdult: value })} /><Field label="Deposit type"><select className={input} value={deal.pricing.deposit.type} onChange={e => pricing({ deposit: { ...deal.pricing.deposit, type: e.target.value as 'fixed' | 'percentage' } })}><option value="fixed">Fixed per person</option><option value="percentage">Percentage per person</option></select></Field><NumberField label={deal.pricing.deposit.type === 'fixed' ? 'Deposit per person (NGN)' : 'Deposit percentage'} step="0.01" value={deal.pricing.deposit.amount} onChange={value => pricing({ deposit: { ...deal.pricing.deposit, amount: value } })} /><NumberField label="Balance due days before departure" value={deal.pricing.balanceDueDaysBefore} onChange={value => pricing({ balanceDueDaysBefore: value })} /><NumberField label="Minimum travellers for departure" min={1} value={deal.minimumTravellers} onChange={value => change({ minimumTravellers: value })} /><NumberField label="Minimum decision days before departure" value={deal.minimumDecisionDaysBefore} onChange={value => change({ minimumDecisionDaysBefore: value })} /><NumberField label="Maximum group size per departure" min={1} value={deal.maximumGroupSize} onChange={value => change({ maximumGroupSize: value })} /><NumberField label="Booking cut-off days before departure" value={deal.bookingCutoffDays} onChange={value => change({ bookingCutoffDays: value })} /></div>
        <p className="text-sm text-gray-600">The minimum is for the departure as a whole, not for each booking.</p>
      </>}
      {step === 4 && <><h2 className="text-lg font-semibold">Fixed departures and exceptions</h2><div className="grid gap-4 sm:grid-cols-2"><Field label="Departure range start"><input className={input} type="date" value={deal.schedule.dateRangeStart} onChange={e => schedule({ dateRangeStart: e.target.value })} /></Field><Field label="Departure range end"><input className={input} type="date" value={deal.schedule.dateRangeEnd} onChange={e => schedule({ dateRangeEnd: e.target.value })} /></Field><NumberField label="Default seats per departure" value={deal.schedule.defaultSeats} onChange={value => schedule({ defaultSeats: value })} /></div><Days selected={deal.schedule.daysOfWeek} onChange={daysOfWeek => schedule({ daysOfWeek })} /><p className="text-sm text-gray-600">Blank overrides inherit the defaults. Closing a date requires selecting “No sales on these dates”. Single dates take precedence over ranges, then weekday ranges; the last matching exception wins within each type.</p>
        {deal.schedule.exceptions.map(exception => <div key={exception.id} className="space-y-3 rounded-lg border p-4"><Field label="Exception type"><select className={input} value={exception.type} onChange={e => exceptionChange(exception.id, { type: e.target.value as PackageExceptionType })}><option value="single-date">Single date</option><option value="date-range">Date range</option><option value="weekday-range">Weekdays in a date range</option></select></Field>
          {exception.type === 'single-date' ? <Field label="Exception date"><input className={input} type="date" value={exception.date} onChange={e => exceptionChange(exception.id, { date: e.target.value })} /></Field> : <div className="grid gap-3 sm:grid-cols-2"><Field label="Exception start"><input className={input} type="date" value={exception.startDate} onChange={e => exceptionChange(exception.id, { startDate: e.target.value })} /></Field><Field label="Exception end"><input className={input} type="date" value={exception.endDate} onChange={e => exceptionChange(exception.id, { endDate: e.target.value })} /></Field></div>}
          {exception.type === 'weekday-range' && <Days selected={exception.daysOfWeek} onChange={daysOfWeek => exceptionChange(exception.id, { daysOfWeek })} />}
          <label className="block text-sm"><input type="checkbox" checked={exception.closed} onChange={e => exceptionChange(exception.id, { closed: e.target.checked })} /> No sales on these dates</label>
          <div className="grid gap-3 sm:grid-cols-2"><NumberField label="Seats override" value={exception.seats} onChange={seats => exceptionChange(exception.id, { seats })} /><Field label="Early-bird book-by override"><input className={input} type="date" value={exception.earlyBirdBookBy} onChange={e => exceptionChange(exception.id, { earlyBirdBookBy: e.target.value })} /></Field><NumberField label="Balance due days override" value={exception.balanceDueDaysBefore} onChange={balanceDueDaysBefore => exceptionChange(exception.id, { balanceDueDaysBefore })} /></div>
          {packageSharingTypes.map(type => <div className="grid gap-3 sm:grid-cols-2" key={type}><NumberField label={`${name(type)} standard override`} step="0.01" value={exception.standardPrices[type]} onChange={value => exceptionChange(exception.id, { standardPrices: { ...exception.standardPrices, [type]: value } })} /><NumberField label={`${name(type)} early-bird override`} step="0.01" value={exception.earlyBirdPrices[type]} onChange={value => exceptionChange(exception.id, { earlyBirdPrices: { ...exception.earlyBirdPrices, [type]: value } })} /></div>)}
          <Field label="Note (internal)"><input className={input} value={exception.note} onChange={e => exceptionChange(exception.id, { note: e.target.value })} /></Field><button className="text-sm text-red-700" onClick={() => schedule({ exceptions: deal.schedule.exceptions.filter(item => item.id !== exception.id) })}>Remove exception</button></div>)}
        <button className={button} onClick={() => schedule({ exceptions: [...deal.schedule.exceptions, { id: packageDealId(), type: 'single-date', date: '', startDate: '', endDate: '', daysOfWeek: [], standardPrices: {}, earlyBirdPrices: {}, earlyBirdBookBy: '', closed: false, note: '' }] })}>Add exception</button>
      </>}
      {step === 5 && <><h2 className="text-lg font-semibold">Cancellation and publication</h2><p className="text-sm text-gray-600">Each threshold is days before departure; the charge is a percentage of the total.</p>
        {deal.cancellationScale.map(tier => <div className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-3" key={tier.id}><NumberField label="Days before departure" value={tier.daysBefore} onChange={value => change({ cancellationScale: deal.cancellationScale.map(item => item.id === tier.id ? { ...item, daysBefore: value } : item) })} /><NumberField label="Cancellation charge (%)" step="0.01" value={tier.chargePercent} onChange={value => change({ cancellationScale: deal.cancellationScale.map(item => item.id === tier.id ? { ...item, chargePercent: value } : item) })} /><button className="text-left text-sm text-red-700" onClick={() => change({ cancellationScale: deal.cancellationScale.filter(item => item.id !== tier.id) })}>Remove tier</button></div>)}
        <button className={button} onClick={() => change({ cancellationScale: [...deal.cancellationScale, { id: packageDealId() }] })}>Add cancellation tier</button>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Sales start"><input type="date" className={input} value={deal.salesStartDate} onChange={e => change({ salesStartDate: e.target.value })} /></Field><Field label="Sales end"><input type="date" className={input} value={deal.salesEndDate} onChange={e => change({ salesEndDate: e.target.value })} /></Field><Field label="Status"><select className={input} value={deal.status} onChange={e => change({ status: e.target.value as PackageDealStatus })}>{['Draft', 'Active', 'Paused', 'Expired'].map(status => <option key={status}>{status}</option>)}</select></Field><NumberField label="Display order" value={deal.displayOrder} onChange={value => change({ displayOrder: value ?? 0 })} /></div><label className="block text-sm"><input type="checkbox" checked={deal.featured} onChange={e => change({ featured: e.target.checked })} /> Featured</label>
        {issues.missing.length > 0 && <div className="rounded-lg bg-amber-50 p-4 text-sm"><strong>Missing details for activation:</strong><ul className="list-disc pl-5">{issues.missing.map(item => <li key={item}>{item}</li>)}</ul></div>}
      </>}
      {step === 6 && <><h2 className="text-lg font-semibold">Customer preview</h2><h3 className="font-semibold">{deal.title || 'Untitled package'}</h3><p>{deal.description}</p><p className="text-sm">{deal.destination}{deal.departureCity && ` · Departs from ${deal.departureCity}`}</p>
        <div className="grid gap-2 sm:grid-cols-2">{packageSharingTypes.filter(type => deal.pricing.sharing[type].enabled && (previewException?.standardPrices[type] ?? deal.pricing.sharing[type].standard) !== undefined).map(type => {
          const standard = previewException?.standardPrices[type] ?? deal.pricing.sharing[type].standard!;
          const early = previewException?.earlyBirdPrices[type] ?? deal.pricing.sharing[type].earlyBird;
          const applies = early !== undefined && !!previewBookBy && !!booking && booking <= previewBookBy;
          return <p key={type} className="rounded-lg bg-gray-50 p-3 text-sm">{name(type)}: {money(applies ? early : standard)} per person ({applies ? 'early-bird' : 'standard'})</p>;
        })}</div>
        <h3 className="font-semibold">Group preview</h3><div className="grid gap-3 sm:grid-cols-2"><Field label="Departure date"><input type="date" className={input} value={departure} onChange={e => setDeparture(e.target.value)} /></Field><Field label="Booking date"><input type="date" className={input} value={booking} onChange={e => setBooking(e.target.value)} /></Field></div>
        {sampleRooms.map(room => <div key={room.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3"><Field label="Room sharing"><select className={input} value={room.sharing} onChange={e => setSampleRooms(current => current.map(item => item.id === room.id ? { ...item, sharing: e.target.value as PackageSharing } : item))}>{packageSharingTypes.map(type => <option key={type} value={type}>{name(type)}</option>)}</select></Field><NumberField label="Adults in room" value={room.adults} onChange={value => setSampleRooms(current => current.map(item => item.id === room.id ? { ...item, adults: value ?? 0 } : item))} /><Field label="Children's ages (comma separated)"><input className={input} value={room.ages} onChange={e => setSampleRooms(current => current.map(item => item.id === room.id ? { ...item, ages: e.target.value } : item))} /></Field><button className="text-left text-sm text-red-700" onClick={() => setSampleRooms(current => current.filter(item => item.id !== room.id))}>Remove room</button></div>)}
        <button className={button} onClick={() => setSampleRooms(current => [...current, { id: packageDealId(), sharing: 'single', adults: 1, ages: '' }])}>Add room to preview</button>
        <div aria-live="polite" className="space-y-2 rounded-lg bg-blue-50 p-4 text-sm"><p>Places left to assign: {placesLeft} (every room must be full and include an adult).</p>{'error' in quote ? <p>{quote.error}{quote.reason.detail && ` ${quote.reason.detail}`}</p> : <><p>{quote.travellers} travellers · {quote.rooms.length} rooms</p>{quote.rooms.map((room, index) => <p key={sampleRooms[index].id}>{name(room.sharing)}: {room.adults} adults at {money(room.adultPrice)} ({room.earlyBird ? 'early-bird' : 'standard'}){room.children.map(child => `, child age ${child.age}: ${money(child.price)}`).join('')} · {money(room.total)}</p>)}<p className="font-semibold">Total {money(quote.total)} · Deposit {money(quote.deposit)} · Balance {money(quote.balance)} due {quote.balanceDueDate}</p><p>Departure minimum: {quote.minimumTravellers} travellers; decision by {quote.minimumDecisionDate}.</p></>}</div>
        {deal.inclusions.length > 0 && <p><strong>Included:</strong> {deal.inclusions.join(', ')}</p>}
      </>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3"><button className={button} disabled={step === 1} onClick={() => setStep(step - 1)}>Previous</button><div className="flex gap-2"><button className={button} disabled={uploading} onClick={save}>Save deal</button>{step < 6 && <button className="rounded-lg bg-primary-600 px-4 py-2 text-white" onClick={() => setStep(step + 1)}>Next</button>}</div></div>
  </div>;
}
