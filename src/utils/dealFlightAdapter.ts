import airportTimeZones from 'airport-timezone';
import type { AdaptedDealResult, AirlineDeal, DealBaggageAllowance, DealScheduleException, NormalizedFlightResult } from '../types/airlineDeal';

type AirportZone = { code: string; countryCode: string; timezone: string };
export type DealSearchCriteria = {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  tripType: string;
  passengerCount: number;
  today: string;
};

const zones = new Map((airportTimeZones as AirportZone[]).map(airport => [airport.code.toUpperCase(), airport]));
const exceptionPriority = { 'single-date': 0, 'date-range': 1, 'weekday-range': 2 } as const;

function parseDate(date: string, offset = 0): [number, number, number] | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return undefined;
  const value = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + offset));
  return [value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate()];
}

function localTimeToEpoch(date: string, time: string, dayOffset: number, timezone: string): number | undefined {
  const dateParts = parseDate(date, dayOffset);
  const timeParts = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateParts || !timeParts) return undefined;
  const [year, month, day] = dateParts;
  const hour = Number(timeParts[1]);
  const minute = Number(timeParts[2]);
  if (hour > 23 || minute > 59) return undefined;
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let instant = target;
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  try {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const fields = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part => [part.type, part.value]));
      const displayed = Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day), Number(fields.hour), Number(fields.minute));
      const adjustment = target - displayed;
      if (adjustment === 0) return instant;
      instant += adjustment;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function durationLabel(minutes: number): string {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, '0')}m`;
}

function formatPrice(amount: number, currency: string): string {
  try {
    const parts = new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 0 }).formatToParts(amount);
    const symbol = parts.find(part => part.type === 'currency')?.value ?? currency;
    return `${symbol}${Math.round(amount).toLocaleString('en-NG')}`;
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString('en-NG')}`;
  }
}

function formatAllowance(label: string, allowance?: DealBaggageAllowance): string | undefined {
  if (!allowance) return undefined;
  if (!allowance.included) return `No ${label.toLowerCase()} included`;
  const details = [
    allowance.pieces !== undefined ? `${allowance.pieces} ${allowance.pieces === 1 ? 'piece' : 'pieces'}` : '',
    allowance.weightKg !== undefined ? `${allowance.weightKg} kg` : '',
  ].filter(Boolean).join(' · ');
  return details ? `${label}: ${details}` : undefined;
}

function formatConditionFee(amount: number, currency: string): string {
  try {
    const parts = new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 0 }).formatToParts(amount);
    return `${parts.find(part => part.type === 'currency')?.value ?? currency}${Math.round(amount).toLocaleString('en-NG')}`;
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString('en-NG')}`;
  }
}

function fareConditionSummary(deal: AirlineDeal, kind: 'refundable' | 'changesAllowed'): string | undefined {
  const condition = deal.fareConditions?.[kind];
  if (!condition) return undefined;
  const label = kind === 'refundable' ? 'Refunds' : 'Changes';
  if (condition === 'no') return `${label} not allowed`;
  if (condition === 'yes') return `${label} allowed`;
  const fee = kind === 'refundable' ? deal.fareConditions?.refundFee : deal.fareConditions?.changeFee;
  return fee === undefined ? undefined : `${label} allowed with a ${formatConditionFee(fee, deal.currency)} fee`;
}

function exceptionMatchesDate(exception: DealScheduleException, date: string): boolean {
  if (exception.type === 'single-date') return exception.date === date;
  if (date < exception.startDate || date > exception.endDate) return false;
  if (exception.type === 'date-range') return true;
  const dateParts = parseDate(date);
  return Boolean(dateParts && exception.daysOfWeek.includes(new Date(Date.UTC(...dateParts)).getUTCDay()));
}

function scheduleException(deal: AirlineDeal, date: string): DealScheduleException | undefined {
  return deal.schedule?.exceptions
    .filter(exception => exceptionMatchesDate(exception, date))
    .sort((left, right) => exceptionPriority[left.type] - exceptionPriority[right.type])[0];
}

function isDefaultDeparture(deal: AirlineDeal, date: string): boolean {
  const schedule = deal.schedule;
  const dateParts = parseDate(date);
  if (!schedule || !dateParts || date < schedule.dateRangeStart || date > schedule.dateRangeEnd) return false;
  return schedule.daysOfWeek.includes(new Date(Date.UTC(...dateParts)).getUTCDay());
}

function calculateOutbound(deal: AirlineDeal, departureDate: string): NormalizedFlightResult | undefined {
  const segments = deal.outboundJourney?.segments;
  if (!segments?.length) return undefined;
  const instants = segments.map(segment => {
    const origin = zones.get(segment.origin.toUpperCase());
    const destination = zones.get(segment.destination.toUpperCase());
    if (!origin || !destination) return undefined;
    const departure = localTimeToEpoch(departureDate, segment.departureTime, segment.departureDayOffset, origin.timezone);
    const arrival = localTimeToEpoch(departureDate, segment.arrivalTime, segment.arrivalDayOffset, destination.timezone);
    return departure === undefined || arrival === undefined ? undefined : { departure, arrival };
  });
  if (instants.some(instant => !instant)) return undefined;
  const flights = instants as Array<{ departure: number; arrival: number }>;
  if (flights.some(flight => flight.arrival <= flight.departure)) return undefined;
  const layovers: NonNullable<NormalizedFlightResult['layovers']> = [];
  for (let index = 0; index < segments.length - 1; index += 1) {
    const minutes = (flights[index + 1].departure - flights[index].arrival) / 60_000;
    if (minutes < 0) return undefined;
    const airport = segments[index].destination;
    const countryCode = zones.get(airport.toUpperCase())?.countryCode;
    let country: string | undefined;
    if (countryCode) {
      try { country = new Intl.DisplayNames(['en'], { type: 'region' }).of(countryCode); } catch { country = countryCode; }
    }
    layovers.push({ airport, ...(country ? { country } : {}), duration: durationLabel(minutes) });
  }
  const first = segments[0];
  const last = segments[segments.length - 1];
  const baggage = Array.from(new Set(segments.flatMap(segment => {
    const allowances = [formatAllowance('Cabin bag', segment.cabinBaggage), formatAllowance('Checked bag', segment.checkedBaggage)].filter((value): value is string => Boolean(value));
    return allowances.length ? allowances : segment.baggage.trim() ? [segment.baggage.trim()] : [];
  }))).join(' · ');
  return {
    id: 100 + Number(deal.id.match(/\d+$/)?.[0] ?? 0),
    airline: first.airline,
    flightNumber: first.flightNumber,
    departureTime: first.departureTime,
    arrivalTime: last.arrivalTime,
    departureAirport: first.origin,
    arrivalAirport: last.destination,
    duration: durationLabel((flights[flights.length - 1].arrival - flights[0].departure) / 60_000),
    stops: segments.length - 1,
    price: '',
    ...(baggage ? { baggage } : {}),
    ...(layovers.length ? { layovers } : {}),
  };
}

export function adaptDealsToSearchResults(deals: AirlineDeal[], criteria: DealSearchCriteria): AdaptedDealResult[] {
  return deals.flatMap(deal => {
    const schedule = deal.schedule;
    if (deal.status !== 'Active' || !schedule || criteria.today < deal.salesStartDate || criteria.today > deal.salesEndDate) return [];
    if (deal.tripType !== criteria.tripType || !isDefaultDeparture(deal, criteria.departureDate)) return [];
    if (criteria.departureDate < deal.travelStartDate || criteria.departureDate > deal.travelEndDate) return [];
    const origin = deal.outboundJourney?.segments[0]?.origin;
    const destination = deal.outboundJourney?.segments.at(-1)?.destination;
    if (origin?.toUpperCase() !== criteria.origin.toUpperCase() || destination?.toUpperCase() !== criteria.destination.toUpperCase()) return [];
    const exception = scheduleException(deal, criteria.departureDate);
    if (deal.tripType === 'Return' && deal.returnJourney && criteria.returnDate) {
      const returnDays = exception?.returnDayOffset ?? schedule.returnDayOffset;
      const departureParts = parseDate(criteria.departureDate);
      if (!departureParts) return [];
      const expectedReturn = new Date(Date.UTC(departureParts[0], departureParts[1] - 1, departureParts[2] + returnDays)).toISOString().slice(0, 10);
      if (criteria.returnDate !== expectedReturn) return [];
    }
    if (exception?.closed) return [];
    const seats = exception?.seatsAvailable ?? deal.seatsAvailable;
    if (seats < criteria.passengerCount) return [];
    const adultBaseFare = deal.fares.adult.baseFare;
    const adultTaxes = deal.fares.adult.taxes;
    if (adultBaseFare === undefined || adultTaxes === undefined) return [];
    const adultPrice = exception?.adultPriceOverride ?? schedule.defaultAdultPrice ?? adultBaseFare + adultTaxes;
    const result = calculateOutbound(deal, criteria.departureDate);
    if (!result) return [];
    return [{
      result: { ...result, price: formatPrice(adultPrice, deal.currency) },
      dealId: deal.id,
      dealTitle: deal.title,
      departureDate: criteria.departureDate,
      ...(deal.tripType === 'Return' && criteria.returnDate ? { returnDate: criteria.returnDate } : {}),
      adultPrice,
      adultBaseFare: Math.max(0, adultPrice - adultTaxes),
      adultTaxes,
      outboundSegments: deal.outboundJourney?.segments ?? [],
      ...(deal.returnJourney ? { returnSegments: deal.returnJourney.segments } : {}),
      ...(fareConditionSummary(deal, 'refundable') ? { refundConditions: fareConditionSummary(deal, 'refundable') } : {}),
      ...(fareConditionSummary(deal, 'changesAllowed') || deal.fareConditions?.notes ? { fareConditions: [fareConditionSummary(deal, 'changesAllowed'), deal.fareConditions?.notes].filter(Boolean).join(' · ') } : {}),
    }];
  });
}