import { getAirlineDeals, generateDealDepartures } from './airlineDealsService';
import { getHotelDeals, type MealPlan } from './hotelDealsService';
import { getPackageDeals } from './packageDealsService';
import { hotelConfirmationDeadline, type HotelBooking } from './hotelDealBookings';
import type { PackageDealBooking } from './packageDealBookings';
import { saveAdminDealBooking } from './adminDealBookingStorage';
import { lagosToday, offsetDate } from '../seeds/dealSeeds';
import { adaptDealsToSearchResults } from '../utils/dealFlightAdapter';
import { isFlightDepartureBookable } from '../utils/flightDealOffers';
import { priceFlightPassengers } from '../utils/flightPassengerPricing';
import { quoteHotelStayForRooms } from '../utils/hotelStayPricing';
import { hotelNightsBetween, selectionInputError } from '../utils/hotelDealSelection';
import type { PackageQuoteRoom } from '../utils/packageDealPricing';
import { packageSelectionLimits, quotePackageSelection } from '../utils/packageDealSelection';
import { makeManagedBookingId, saveManagedBooking } from '../utils/bookingStorage';
import { readUnifiedBookings } from '../utils/unifiedBookings';
import { getCurrentAccountId, getCurrentActorRole } from '../utils/accountAccess';
import type { ManagedBooking } from '../types/booking';

export type DealSelection =
  | { type: 'flight'; dealId: string; departure: string; passengers: { name: string; dateOfBirth: string }[] }
  | { type: 'hotel'; dealId: string; checkIn: string; checkOut: string; adults: number; children: number; rooms: number; roomTypeId: string; mealPlan: MealPlan }
  | { type: 'package'; dealId: string; departure: string; rooms: PackageQuoteRoom[]; names: string[] };
type Payment = { amount: number; date: string; method: string };
export type BookingCustomer = { name: string; email: string; phone: string; specialRequests: string };
const invalid = (error: string) => ({ error });

export function quoteAdminDeal(selection: DealSelection, now = new Date()) {
  const today = lagosToday(now);
  if (selection.type === 'flight') {
    const deal = getAirlineDeals().find(item => item.id === selection.dealId);
    if (!deal || deal.status !== 'Active') return invalid('Choose an active flight deal.');
    if (!deal.schedule || !deal.outboundJourney?.segments.length) return invalid('This flight has no available schedule.');
    const departure = generateDealDepartures(deal.schedule, { seatsAvailable: deal.seatsAvailable, adultPrice: deal.schedule.defaultAdultPrice }).find(item => item.date === selection.departure);
    if (!departure || departure.closed) return invalid('This departure is not available.');
    if (!isFlightDepartureBookable(deal, selection.departure, now)) return invalid('Booking has closed for this departure.');
    const segments = deal.outboundJourney.segments;
    const returnDate = deal.tripType === 'Return' ? offsetDate(selection.departure, departure.returnDayOffset) : '';
    const result = adaptDealsToSearchResults([deal], { origin: segments[0].origin, destination: segments[segments.length - 1].destination, departureDate: selection.departure, returnDate, tripType: deal.tripType, passengerCount: 0, today })[0];
    if (!result) return invalid('This flight is not available for the selected date.');
    const fares = { ...deal.fares, adult: { baseFare: result.adultBaseFare, taxes: result.adultTaxes } };
    const price = priceFlightPassengers(fares, selection.passengers, selection.departure, departure.seatsAvailable);
    if ('error' in price) return price;
    return { type: 'flight' as const, deal, result, price, total: price.total, currency: deal.currency };
  }
  if (selection.type === 'hotel') {
    const deal = getHotelDeals().find(item => item.id === selection.dealId);
    if (!deal || deal.status !== 'Active') return invalid('Choose an active hotel deal.');
    const inputError = selectionInputError({ ...selection, roomType: selection.roomTypeId }, today);
    if (inputError) return invalid(inputError);
    const nights = hotelNightsBetween(selection.checkIn, selection.checkOut);
    const price = quoteHotelStayForRooms(deal, selection.roomTypeId, selection.checkIn, nights, selection.adults, selection.children, selection.mealPlan, selection.rooms, today);
    if ('error' in price) return price;
    return { type: 'hotel' as const, deal, price, total: price.total, currency: deal.currency };
  }
  const deal = getPackageDeals().find(item => item.id === selection.dealId);
  if (!deal || deal.status !== 'Active') return invalid('Choose an active package deal.');
  if (!Number.isSafeInteger(deal.durationNights) || (deal.durationNights ?? -1) < 0) return invalid('Set the package duration in nights before booking.');
  const adults = selection.rooms.reduce((sum, room) => sum + room.adults, 0);
  const children = selection.rooms.flatMap((room, index) => room.childrenAges.map(age => ({ age, room: index })));
  if (selection.rooms.length > packageSelectionLimits.rooms || adults > packageSelectionLimits.adults || children.length > packageSelectionLimits.children) return invalid('Choose at most 10 rooms, 10 adults and 6 children.');
  const price = quotePackageSelection(deal, { departure: selection.departure, adults, rooms: selection.rooms.map(room => ({ sharing: room.sharing, adults: room.adults })), children }, today);
  if ('error' in price) return price;
  return { type: 'package' as const, deal, price, total: price.total, currency: deal.currency };
}

export type AdminQuote = Exclude<ReturnType<typeof quoteAdminDeal>, { error: string }>;

export function createAdminDealBooking(selection: DealSelection, preview: AdminQuote, customer: BookingCustomer, payment: Payment, now = new Date()) {
  const fresh = quoteAdminDeal(selection, now);
  if ('error' in fresh) throw new Error(fresh.error);
  if (JSON.stringify(fresh) !== JSON.stringify(preview)) throw new Error('The price or deal details changed. Review the new quote before booking.');
  if (!customer.name.trim() || !customer.email.trim() || !customer.phone.trim()) throw new Error('Enter the customer name, email and phone.');
  if (customer.specialRequests.length > 500) throw new Error('Special requests must be 500 characters or fewer.');
  if (!Number.isFinite(payment.amount) || payment.amount < 0 || payment.amount > fresh.total || Math.abs(payment.amount * 100 - Math.round(payment.amount * 100)) > 1e-6) throw new Error('Payment must be between zero and the total, with at most two decimal places.');
  if (!payment.method.trim()) throw new Error('Enter a payment method note (or "none" if unpaid).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payment.date) || !Number.isFinite(Date.parse(`${payment.date}T00:00:00Z`)) || new Date(`${payment.date}T00:00:00Z`).toISOString().slice(0, 10) !== payment.date || payment.date > lagosToday(now)) throw new Error('Enter a valid payment date not in the future.');
  const actor = `${getCurrentActorRole().replaceAll('_', ' ')} (account ${getCurrentAccountId()})`;
  const createdAt = now.toISOString();
  const existing = new Set(readUnifiedBookings().map(item => item.sourceId));
  const base = makeManagedBookingId();
  let id = base;
  for (let suffix = 1; existing.has(id); suffix++) id = `${base}-${suffix}`;
  const recordedPayment = { ...payment, method: payment.method.trim() };
  if (selection.type === 'flight' && fresh.type === 'flight') {
    if (selection.passengers.some(person => !person.name.trim())) throw new Error('Enter every passenger name.');
    const booking: ManagedBooking = {
      id, bookingId: id, bookingType: 'flights', dealId: fresh.deal.id, dealType: 'flight', source: 'Admin',
      customerId: null, guestBooking: true, customerName: customer.name.trim(), customerEmail: customer.email.trim(), customerPhone: customer.phone.trim(),
      amount: fresh.total, currency: fresh.currency, bookingStatus: 'Pending', paymentStatus: payment.amount === fresh.total ? 'Paid' : 'Pending',
      payment: recordedPayment, quoteSnapshot: { selection, result: fresh.result, price: fresh.price, terms: fresh.deal.fareConditions, fares: fresh.deal.fares },
      passengerCount: selection.passengers.length, passengers: selection.passengers.map((person, index) => ({ firstName: person.name.trim(), type: fresh.price.people[index].type })),
      ticketingStatus: 'Pending ticketing', ticketingActivity: [{ fromStatus: 'Pending ticketing', toStatus: 'Pending ticketing', actor: `${actor} created booking`, at: createdAt }],
      createdAt, details: { dealTitle: fresh.deal.title, departureDate: selection.departure, passengerCount: String(selection.passengers.length), specialRequests: customer.specialRequests },
    };
    saveManagedBooking(booking);
    return { id, source: 'managed' as const, type: 'flight' as const };
  }
  if (selection.type === 'hotel' && fresh.type === 'hotel') {
    const room = fresh.deal.roomTypes.find(item => item.id === selection.roomTypeId);
    if (!room) throw new Error('The selected room is no longer available.');
    const nightly = fresh.price.rooms[0].nightly.map((night, index) => ({
      date: night.date, amount: fresh.price.rooms.reduce((sum, item) => sum + (item.nightly[index].free ? 0 : item.nightly[index].amount), 0),
      free: fresh.price.rooms.every(item => item.nightly[index].free),
    }));
    const booking: HotelBooking = {
      id, dealId: fresh.deal.id, dealType: 'hotel', source: 'Admin', hotel: fresh.deal.hotel.name, dealTitle: fresh.deal.title,
      guest: customer.name.trim(), email: customer.email.trim(), phone: customer.phone.trim(), specialRequests: customer.specialRequests,
      roomType: room.name, checkIn: selection.checkIn, checkOut: selection.checkOut, checkInTime: fresh.deal.hotel.checkInTime,
      rooms: selection.rooms, adults: selection.adults, children: selection.children, currency: fresh.currency, total: fresh.total, amountPaid: payment.amount,
      payment: recordedPayment, quoteSnapshot: { selection, price: fresh.price, terms: { inclusions: fresh.deal.inclusions, cancellationPolicy: fresh.deal.cancellationPolicy, taxesAndFeesIncluded: fresh.deal.taxesAndFeesIncluded, stayRules: fresh.deal.stayRules } },
      nightly, createdAt, deadline: hotelConfirmationDeadline(createdAt, selection.checkIn, fresh.deal.hotel.checkInTime), status: 'Pending confirmation',
      activity: [{ at: createdAt, actor: `${actor} created booking`, from: 'Pending confirmation', to: 'Pending confirmation' }],
    };
    saveAdminDealBooking('hotels', booking, true);
    return { id, source: 'hotel' as const, type: 'hotel' as const };
  }
  if (selection.type === 'package' && fresh.type === 'package') {
    const count = fresh.price.travellers;
    if (selection.names.length !== count || Array.from({ length: count }, (_, index) => selection.names[index]).some(name => !name?.trim())) throw new Error('Enter every traveller name.');
    const people = fresh.price.rooms.flatMap(room => [...Array.from({ length: room.adults }, () => ({ childAge: undefined as number | undefined })), ...room.children.map(child => ({ childAge: child.age }))]);
    const depositPaid = Math.min(fresh.price.deposit, payment.amount);
    const remainder = Math.round((payment.amount - depositPaid) * 100) / 100;
    const booking: PackageDealBooking = {
      id, dealId: fresh.deal.id, dealType: 'package', source: 'Admin', dealTitle: fresh.deal.title,
      customerName: customer.name.trim(), email: customer.email.trim(), phone: customer.phone.trim(), specialRequests: customer.specialRequests,
      travellers: people.map((person, index) => ({ name: selection.names[index].trim(), ...(person.childAge === undefined ? {} : { childAge: person.childAge }) })),
      departure: selection.departure, returnDate: offsetDate(selection.departure, fresh.deal.durationNights!),
      allocation: fresh.price.rooms.map(room => `${room.adults} adults${room.children.length ? `, ${room.children.length} children` : ''} in ${room.sharing}`).join('; '),
      currency: 'NGN', total: fresh.total, priceBreakdown: fresh.price.rooms.map((room, index) => ({ label: `Room ${index + 1}, ${room.sharing}: ${room.adults} adults at ${room.adultPrice} each (${room.earlyBird ? 'early-bird' : 'standard'})${room.children.map(child => `; child age ${child.age}: ${child.price}`).join('')}`, amount: room.total })),
      deposit: fresh.price.deposit, depositPaid, balanceDueDate: fresh.price.balanceDueDate, payments: remainder ? [{ amount: remainder, date: payment.date, method: recordedPayment.method }] : [],
      payment: recordedPayment, quoteSnapshot: { selection, price: fresh.price, terms: { cancellationScale: fresh.deal.cancellationScale, inclusions: fresh.deal.inclusions, exclusions: fresh.deal.exclusions, itinerary: fresh.deal.itinerary } },
      cancellationScale: fresh.deal.cancellationScale.map(tier => {
        if (tier.daysBefore === undefined || tier.chargePercent === undefined) throw new Error('The cancellation scale is incomplete.');
        return { daysBefore: tier.daysBefore, chargePercent: tier.chargePercent };
      }),
      status: 'Pending confirmation', createdAt, activity: [{ at: createdAt, actor, action: 'Created booking by Admin; manual payment recorded' }],
    };
    saveAdminDealBooking('packages', booking, true);
    return { id, source: 'package' as const, type: 'package' as const };
  }
  throw new Error('The selected deal type changed.');
}
