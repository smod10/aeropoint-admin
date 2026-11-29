import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import { lagosToday } from '../../seeds/dealSeeds';
import { canManageTeam, getCurrentActorRole } from '../../utils/accountAccess';
import {
  getPackageDealBookings, packageBalance, packageBookingTransitions, packageCancellationCharge, packageConfirmationDeadline,
  packagePaymentState, updatePackageDealBooking, validatePackageDocument,
} from '../../services/packageDealBookings';
import type { PackageDocument } from '../../services/packageDealBookings';

const input = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800';
const button = 'rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold';
const money = (currency: string, value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(value);

function countdown(deadline: string, now: number): string {
  const difference = Date.parse(deadline) - now;
  const minutes = Math.floor(Math.abs(difference) / 60000);
  return `${difference < 0 ? 'Overdue by' : 'Due in'} ${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h ${minutes % 60}m`;
}

async function readDocument(file: File): Promise<PackageDocument> {
  const metadata = { name: file.name, mimeType: file.type, size: file.size };
  validatePackageDocument(metadata);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string'
      ? resolve({ ...metadata, dataUrl: reader.result })
      : reject(new Error('Could not read the document.'));
    reader.onerror = () => reject(new Error('Could not read the document.'));
    reader.readAsDataURL(file);
  });
}

export default function PackageBookingDetail({ id }: { id: string }) {
  const [booking, setBooking] = useState(() => getPackageDealBookings().find(item => item.id === id));
  const [now, setNow] = useState(() => Date.now());
  const [reference, setReference] = useState(booking?.confirmationReference ?? '');
  const [document, setDocument] = useState(booking?.document);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => lagosToday());
  const [method, setMethod] = useState('');
  const [notice, setNotice] = useState('');
  const actor = getCurrentActorRole();
  const canManage = canManageTeam(actor);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
  if (!booking) return <p role="alert">Package booking not found.</p>;
  const deadline = packageConfirmationDeadline(booking.createdAt, booking.departure);
  const transitions = packageBookingTransitions[booking.status];
  let chargePreview = '';
  if (transitions.includes('Cancelled')) {
    try {
      const charge = packageCancellationCharge(booking, new Date(now));
      chargePreview = `Customer cancellation charge: ${charge.chargePercent}% (${money(booking.currency, charge.charge)}), information only.`;
    } catch (error) {
      chargePreview = error instanceof Error ? error.message : 'Unable to calculate the cancellation charge.';
    }
  }
  const save = (action: Parameters<typeof updatePackageDealBooking>[1]) => {
    try {
      const updated = updatePackageDealBooking(booking.id, action, actor);
      setBooking(updated);
      setNotice('Booking updated. No payment or refund was processed.');
      if (action.type === 'payment') { setAmount(''); setMethod(''); }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to update the booking.');
    }
  };
  return <div className="mx-auto max-w-5xl space-y-6">
    <header><Link className="inline-flex items-center gap-2 text-sm text-gray-600" to="/bookings?type=package"><ArrowLeft size={16} /> Bookings</Link>
      <h1 className="mt-3 text-2xl font-bold">Booking {booking.id}</h1>
      <p>{booking.status} · Deal{booking.status === 'Pending confirmation' && <> · <span className={Date.parse(deadline) < now ? 'font-semibold text-red-700' : ''}>{countdown(deadline, now)}</span></>}</p>
    </header>
    <p className="text-sm text-gray-600">Bookings and changes here are stored in this browser only; they do not reach the customer site or other devices yet.</p>
    {notice && <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm">{notice}</p>}
    <div className="grid gap-4 sm:grid-cols-3">
      <section className="rounded-lg border bg-white p-4"><h2 className="font-semibold">Customer</h2><p>{booking.customerName} · {booking.email} · {booking.phone}</p></section>
      <section className="rounded-lg border bg-white p-4"><h2 className="font-semibold">{booking.dealTitle}</h2><p>Departure: {booking.departure} · Return: {booking.returnDate}</p><p>{booking.allocation}</p></section>
      <section className="rounded-lg border bg-white p-4"><h2 className="font-semibold">Confirmation deadline</h2><p>{new Date(deadline).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', timeZoneName: 'short' })}</p></section>
    </div>
    <section className="rounded-xl border bg-white p-6"><h2 className="font-semibold">Travellers</h2><ul className="mt-2">{booking.travellers.map((traveller, index) => <li key={index}>{traveller.name}{traveller.childAge !== undefined && ` · child age ${traveller.childAge}`}</li>)}</ul><h3 className="mt-4 font-semibold">Special requests</h3><p className="whitespace-pre-wrap break-words text-sm">{booking.specialRequests || 'None'}</p></section>
    <section className="space-y-2 rounded-xl border bg-white p-6"><h2 className="font-semibold">Price and payments</h2>
      {booking.priceBreakdown.map((line, index) => <p key={index}>{line.label}: {money(booking.currency, line.amount)}</p>)}
      <p>Total: {money(booking.currency, booking.total)}</p><p>Deposit required: {money(booking.currency, booking.deposit)} · Deposit paid: {money(booking.currency, booking.depositPaid)}</p>
      <p>Balance: {money(booking.currency, packageBalance(booking))} · Due: {booking.balanceDueDate} · {packagePaymentState(booking, new Date(now))}</p>
      {booking.payments.map((payment, index) => <p key={index}>Recorded {payment.date}: {money(booking.currency, payment.amount)} · {payment.method}</p>)}
      {canManage && (booking.status === 'Confirmed' || booking.status === 'Balance due') && <div className="grid gap-3 pt-3 sm:grid-cols-3">
        <label className="text-sm">Balance payment amount<input className={input} type="number" min="0" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} /></label>
        <label className="text-sm">Payment date<input className={input} type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <label className="text-sm">Method note<input className={input} value={method} onChange={event => setMethod(event.target.value)} /></label>
        <button className={button} onClick={() => save({ type: 'payment', amount: Number(amount), date, method })}>Record balance payment</button>
      </div>}
    </section>
    <section className="space-y-3 rounded-xl border bg-white p-6"><h2 className="font-semibold">Operator confirmation</h2>
      {booking.confirmationReference && <p>Reference: {booking.confirmationReference}</p>}
      {booking.document && <a className="inline-flex items-center gap-2 text-primary-700 underline" href={booking.document.dataUrl} download={booking.document.name}><FileText size={16} />{booking.document.name}</a>}
      {canManage && booking.status === 'Pending confirmation' && <>
        <label className="block text-sm">Operator confirmation reference<input className={input} value={reference} onChange={event => setReference(event.target.value)} /></label>
        <label className="block text-sm">Document (PDF or image, up to 2 MB)<input className={input} type="file" accept="application/pdf,image/*" onChange={event => {
          const file = event.target.files?.[0]; setDocument(undefined); event.target.value = '';
          if (file) void readDocument(file).then(value => { setDocument(value); setNotice(''); }).catch(error => setNotice(error instanceof Error ? error.message : 'Could not read the document.'));
        }} /></label>
        {document && <p className="text-sm">Selected: {document.name}</p>}
        <button className={button} onClick={() => save({ type: 'confirm', reference, document })}>Mark Confirmed</button>
      </>}
    </section>
    {booking.cancellation && <section className="rounded-xl border bg-white p-6"><h2 className="font-semibold">Cancellation</h2><p>{booking.cancellation.type}: {booking.cancellation.reason}</p><p>Informational charge: {booking.cancellation.chargePercent}% ({money(booking.currency, booking.cancellation.charge)}).</p>{booking.cancellation.type === 'Operator could not confirm' && <p>Deposit fully refundable: {money(booking.currency, booking.cancellation.refundableDeposit)} (information only; no refund processed).</p>}</section>}
    {canManage && transitions.length > 0 && <section className="space-y-3 rounded-xl border bg-white p-6"><h2 className="font-semibold">Booking actions</h2>
      {transitions.includes('Balance due') && <button className={button} onClick={() => save({ type: 'balance-due' })}>Mark Balance due</button>}{' '}
      {transitions.includes('Completed') && <button className={button} onClick={() => save({ type: 'complete' })}>Mark Completed</button>}
      {transitions.includes('Cancelled') && <><label className="block text-sm">Cancellation or refusal reason<textarea className={input} value={reason} onChange={event => setReason(event.target.value)} /></label>
        <p className="text-sm">{chargePreview}</p>
        <button className={button} onClick={() => save({ type: 'customer-cancel', reason })}>Customer cancelled</button>{' '}
        {booking.status === 'Pending confirmation' && <button className={button} onClick={() => save({ type: 'operator-refusal', reason })}>Cannot confirm</button>}
        <p className="text-xs text-gray-500">Charges and refunds are informational only; no refund is processed.</p>
      </>}
    </section>}
    <section className="rounded-xl border bg-white p-6"><h2 className="font-semibold">Activity</h2>{booking.activity.length ? <ol className="mt-4 space-y-3">{[...booking.activity].reverse().map((entry, index) => <li className="border-l-2 border-primary-200 pl-4 text-sm" key={`${entry.at}-${index}`}>{entry.actor}: {entry.action}<p className="text-xs text-gray-500">{new Date(entry.at).toLocaleString()}</p></li>)}</ol> : <p className="mt-3 text-sm text-gray-500">No actions recorded.</p>}</section>
  </div>;
}
