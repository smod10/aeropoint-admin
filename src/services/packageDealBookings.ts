import { lagosToday, offsetDate } from '../seeds/dealSeeds';
import { readAdminDealBookings, saveAdminDealBooking } from './adminDealBookingStorage';

export type PackageBookingStatus = 'Pending confirmation' | 'Confirmed' | 'Balance due' | 'Completed' | 'Cancelled';
export type CancellationType = 'Customer cancelled' | 'Operator could not confirm';
export type PackageDocument = { name: string; mimeType: string; size: number; dataUrl: string };
export type PackagePayment = { amount: number; date: string; method: string };
export type PackageDealBooking = {
  id: string; dealId: string; dealType: 'package'; dealTitle: string;
  customerName: string; email: string; phone: string;
  travellers: { name: string; childAge?: number }[];
  departure: string; returnDate: string; allocation: string; specialRequests: string;
  currency: 'NGN'; total: number; priceBreakdown: { label: string; amount: number }[];
  deposit: number; depositPaid: number; balanceDueDate: string; payments: PackagePayment[];
  status: PackageBookingStatus; createdAt: string;
  cancellationScale: { daysBefore: number; chargePercent: number }[];
  confirmationReference?: string; document?: PackageDocument;
  cancellation?: { type: CancellationType; reason: string; charge: number; chargePercent: number; refundableDeposit: number };
  activity: { at: string; actor: string; action: string }[];
  source?: 'Admin';
  payment?: { amount: number; method: string; date: string };
  quoteSnapshot?: unknown;
};

export const packageBookingSettings = { balanceDueWindowDays: 7, documentMaxBytes: 2 * 1024 * 1024 } as const;
export const packageBookingTransitions: Record<PackageBookingStatus, readonly PackageBookingStatus[]> = {
  'Pending confirmation': ['Confirmed', 'Cancelled'],
  Confirmed: ['Balance due', 'Completed', 'Cancelled'],
  'Balance due': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

type Fixture = Pick<PackageDealBooking, 'id' | 'dealId' | 'dealTitle' | 'customerName' | 'email' | 'departure' | 'returnDate' | 'allocation' | 'total' | 'deposit' | 'balanceDueDate' | 'status' | 'createdAt'> & {
  names: string[]; paid: 'none' | 'deposit' | 'full';
};
const fixtures: Fixture[] = [
  { id: 'PDB-001', dealId: 'package-zanzibar', dealTitle: 'Zanzibar Island Discovery', customerName: 'Kemi Okoro', email: 'kemi.okoro@example.com', names: ['Kemi Okoro', 'Tunde Okoro'], departure: '2027-04-03', returnDate: '2027-04-07', allocation: '2 adults in a twin room', total: 1800000, deposit: 360000, balanceDueDate: '2027-02-17', paid: 'deposit', status: 'Pending confirmation', createdAt: '2026-11-20T10:00:00Z' },
  { id: 'PDB-002', dealId: 'seed-package-dubai', dealTitle: 'Dubai City Discovery', customerName: 'Bisi Lawal', email: 'bisi.lawal@example.com', names: ['Bisi Lawal'], departure: '2027-04-10', returnDate: '2027-04-14', allocation: '1 adult in a single room', total: 1365000, deposit: 273000, balanceDueDate: '2027-02-24', paid: 'deposit', status: 'Confirmed', createdAt: '2026-11-19T10:00:00Z' },
  { id: 'PDB-003', dealId: 'seed-package-paris', dealTitle: 'Paris Neighbourhoods', customerName: 'Sola Bello', email: 'sola.bello@example.com', names: ['Sola Bello', 'Lara Bello'], departure: '2027-04-17', returnDate: '2027-04-21', allocation: '2 adults in a twin room', total: 2800000, deposit: 560000, balanceDueDate: '2027-03-03', paid: 'deposit', status: 'Balance due', createdAt: '2026-11-18T10:00:00Z' },
  { id: 'PDB-004', dealId: 'seed-package-bali', dealTitle: 'Bali Coast and Culture', customerName: 'Nneka Obi', email: 'nneka.obi@example.com', names: ['Nneka Obi'], departure: '2026-10-10', returnDate: '2026-10-15', allocation: '1 adult in a single room', total: 1885000, deposit: 377000, balanceDueDate: '2026-08-26', paid: 'full', status: 'Completed', createdAt: '2026-07-01T10:00:00Z' },
  { id: 'PDB-005', dealId: 'seed-package-maldives', dealTitle: 'Atoll Island Break', customerName: 'Femi Akin', email: 'femi.akin@example.com', names: ['Femi Akin'], departure: '2027-05-01', returnDate: '2027-05-05', allocation: '1 adult in a single room', total: 3120000, deposit: 624000, balanceDueDate: '2027-03-17', paid: 'none', status: 'Cancelled', createdAt: '2026-11-17T10:00:00Z' },
];

let bookings: PackageDealBooking[] = fixtures.map(({ names, paid, ...item }) => ({
  ...item, dealType: 'package', phone: 'Not provided', currency: 'NGN',
  travellers: names.map(name => ({ name })), specialRequests: '',
  priceBreakdown: [{ label: `${names.length} adult${names.length === 1 ? '' : 's'} at NGN ${(item.total / names.length).toLocaleString()} per person`, amount: item.total }],
  depositPaid: paid === 'none' ? 0 : item.deposit,
  payments: paid === 'full' ? [{ amount: item.total - item.deposit, date: '2026-08-20', method: 'Fictional example' }] : [],
  cancellationScale: [{ daysBefore: 60, chargePercent: 10 }, { daysBefore: 30, chargePercent: 30 }, { daysBefore: 0, chargePercent: 100 }],
  cancellation: item.status === 'Cancelled' ? { type: 'Customer cancelled', reason: 'Travel plans changed', charge: item.total * 0.1, chargePercent: 10, refundableDeposit: 0 } : undefined,
  activity: [],
}));

export function getPackageDealBookings(): readonly PackageDealBooking[] { return [...bookings, ...readAdminDealBookings().packages]; }

const validDate = (date: string) => {
  try { return offsetDate(date, 0) === date; } catch { return false; }
};
const cents = (value: number) => Math.round(value * 100);
const validMoney = (value: number) => Number.isFinite(value) && value >= 0 && Math.abs(value * 100 - cents(value)) < 1e-6 && Number.isSafeInteger(cents(value));

export function packageConfirmationDeadline(createdAt: string, departure: string): string {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created) || !validDate(departure)) throw new Error('Invalid booking or departure date.');
  const midnightLagos = Date.parse(`${departure}T00:00:00+01:00`);
  return new Date(Math.max(created, Math.min(created + 24 * 3600000, midnightLagos))).toISOString();
}

export function packageBalance(booking: PackageDealBooking): number {
  return (cents(booking.total) - cents(booking.depositPaid) - booking.payments.reduce((sum, payment) => sum + cents(payment.amount), 0)) / 100;
}

export function packagePaymentState(booking: PackageDealBooking, now = new Date()): string {
  const balance = packageBalance(booking);
  if (balance <= 0) return 'Paid in full';
  const today = lagosToday(now);
  if (today > booking.balanceDueDate) return 'Balance overdue';
  if (today >= offsetDate(booking.balanceDueDate, -packageBookingSettings.balanceDueWindowDays)) return 'Balance due';
  if (booking.depositPaid < booking.deposit) return 'Deposit unpaid';
  return 'Deposit paid';
}

export function validatePackageDocument(file: Pick<PackageDocument, 'name' | 'mimeType' | 'size'>): void {
  if (!file.name.trim() || !(file.mimeType === 'application/pdf' || file.mimeType.startsWith('image/'))) throw new Error('Upload a PDF or image document.');
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > packageBookingSettings.documentMaxBytes) throw new Error('Document must be non-empty and 2 MB or smaller.');
}

export function packageCancellationCharge(booking: PackageDealBooking, now = new Date()): { chargePercent: number; charge: number } {
  if (!validDate(booking.departure) || !validMoney(booking.total) || !Number.isFinite(now.getTime())) throw new Error('Invalid departure, total or cancellation date.');
  const days = Math.max(0, Math.floor((Date.parse(`${booking.departure}T00:00:00Z`) - Date.parse(`${lagosToday(now)}T00:00:00Z`)) / 86400000));
  const tier = [...booking.cancellationScale].sort((a, b) => b.daysBefore - a.daysBefore).find(item => days >= item.daysBefore);
  if (!tier || !Number.isSafeInteger(tier.daysBefore) || tier.daysBefore < 0 || !validMoney(tier.chargePercent) || tier.chargePercent > 100) throw new Error('No valid cancellation tier covers this date.');
  return { chargePercent: tier.chargePercent, charge: Math.round(cents(booking.total) * tier.chargePercent / 100) / 100 };
}

type Action =
  | { type: 'confirm'; reference: string; document?: PackageDocument }
  | { type: 'operator-refusal'; reason: string }
  | { type: 'customer-cancel'; reason: string }
  | { type: 'balance-due' }
  | { type: 'complete' }
  | { type: 'payment'; amount: number; date: string; method: string };

export function applyPackageBookingAction(booking: PackageDealBooking, action: Action, actor: string, now = new Date()): PackageDealBooking {
  if (!actor.trim() || !Number.isFinite(now.getTime())) throw new Error('A valid actor and action time are required.');
  let updated: PackageDealBooking;
  let description: string;
  if (action.type === 'payment') {
    if (booking.status !== 'Confirmed' && booking.status !== 'Balance due') throw new Error('Balance payments can only be recorded for confirmed bookings.');
    if (booking.depositPaid < booking.deposit) throw new Error('The deposit must be recorded before a balance payment.');
    if (!validMoney(action.amount) || action.amount <= 0 || cents(action.amount) > cents(packageBalance(booking))) throw new Error('Enter a positive amount no greater than the balance due, with at most two decimal places.');
    if (!validDate(action.date) || action.date > lagosToday(now) || action.date < lagosToday(new Date(booking.createdAt))) throw new Error('Enter a valid payment date between the booking date and today.');
    if (!action.method.trim()) throw new Error('Enter a payment method note.');
    const payment = { amount: action.amount, date: action.date, method: action.method.trim() };
    updated = { ...booking, payments: [...booking.payments, payment] };
    description = `Balance payment ${booking.currency} ${action.amount.toFixed(2)} recorded for ${action.date}; method: ${payment.method}`;
  } else {
    const target: PackageBookingStatus = action.type === 'confirm' ? 'Confirmed' : action.type === 'balance-due' ? 'Balance due' : action.type === 'complete' ? 'Completed' : 'Cancelled';
    if (!packageBookingTransitions[booking.status].includes(target)) throw new Error(`Cannot change ${booking.status} to ${target}.`);
    if (action.type === 'confirm') {
      if (!action.reference.trim() || !action.document) throw new Error('Enter an operator confirmation reference and upload a document.');
      validatePackageDocument(action.document);
      if (!action.document.dataUrl.startsWith(`data:${action.document.mimeType};base64,`)) throw new Error('Invalid document data.');
      updated = { ...booking, status: target, confirmationReference: action.reference.trim(), document: action.document };
      description = `Confirmed with operator reference ${action.reference.trim()} and document ${action.document.name}`;
    } else if (action.type === 'operator-refusal' || action.type === 'customer-cancel') {
      if (action.type === 'operator-refusal' && booking.status !== 'Pending confirmation') throw new Error('Operator refusal is only available while confirmation is pending.');
      if (!action.reason.trim()) throw new Error('Enter a cancellation reason.');
      const cancellationType: CancellationType = action.type === 'operator-refusal' ? 'Operator could not confirm' : 'Customer cancelled';
      let chargePercent = 0;
      let charge = 0;
      if (action.type === 'customer-cancel') {
        ({ chargePercent, charge } = packageCancellationCharge(booking, now));
      }
      updated = { ...booking, status: target, cancellation: { type: cancellationType, reason: action.reason.trim(), charge, chargePercent, refundableDeposit: action.type === 'operator-refusal' ? booking.depositPaid : 0 } };
      description = `${cancellationType}: ${action.reason.trim()}; informational charge ${chargePercent}%`;
    } else if (action.type === 'balance-due') {
      if (!['Balance due', 'Balance overdue'].includes(packagePaymentState(booking, now))) throw new Error('The booking must have an outstanding balance in the due window.');
      updated = { ...booking, status: target };
      description = 'Marked balance due';
    } else {
      if (packageBalance(booking) !== 0 || lagosToday(now) <= booking.returnDate) throw new Error('Completion requires full payment and a date after the return date.');
      updated = { ...booking, status: target };
      description = 'Marked completed';
    }
  }
  updated.activity = [...booking.activity, { at: now.toISOString(), actor: actor.trim(), action: description }];
  return updated;
}

export function updatePackageDealBooking(id: string, action: Action, actor: string, now = new Date()): PackageDealBooking {
  const booking = getPackageDealBookings().find(item => item.id === id);
  if (!booking) throw new Error('Package booking not found.');
  const updated = applyPackageBookingAction(booking, action, actor, now);
  if (booking.source === 'Admin') saveAdminDealBooking('packages', updated, false);
  else bookings = bookings.map(item => item.id === id ? updated : item);
  return updated;
}
