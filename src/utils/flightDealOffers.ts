import airportTimeZones from 'airport-timezone';
import { lagosToday, offsetDate } from '../seeds/dealSeeds';
import type { AirlineDeal } from '../types/airlineDeal';
import { adaptDealsToSearchResults } from './dealFlightAdapter';

const zones = new Map((airportTimeZones as { code: string; timezone: string }[]).map(airport => [airport.code.toUpperCase(), airport.timezone]));
const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
export const defaultFlightPriceLimit = 2500000;

export function isFlightDepartureBookable(deal: AirlineDeal, departure: string, now: Date): boolean {
  const segment = deal.outboundJourney?.segments[0];
  const zone = segment && zones.get(segment.origin.toUpperCase());
  const time = segment && /^(\d{2}):(\d{2})$/.exec(segment.departureTime);
  if (!segment || !zone || !time || !validDate(departure) || !Number.isInteger(segment.departureDayOffset) ||
      !Number.isFinite(now.getTime()) || !Number.isFinite(deal.bookingCutOffHours) || deal.bookingCutOffHours < 0 ||
      Number(time[1]) > 23 || Number(time[2]) > 59) return false;
  const date = offsetDate(departure, segment.departureDayOffset);
  const [year, month, day] = date.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day, Number(time[1]), Number(time[2]));
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let instant = target;
  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part => [part.type, part.value]));
    const displayed = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    if (displayed === target) return instant - now.getTime() >= deal.bookingCutOffHours * 3600000;
    instant += target - displayed;
  }
  return false;
}

export function flightDealOffer(deal: AirlineDeal, now = new Date()) {
  const today = lagosToday(now);
  const schedule = deal.schedule;
  const segments = deal.outboundJourney?.segments;
  const base = deal.fares.adult.baseFare;
  const taxes = deal.fares.adult.taxes;
  if (deal.status !== 'Active' || !deal.id || !schedule || !segments?.length || !validDate(deal.salesStartDate) ||
      !validDate(deal.salesEndDate) || today < deal.salesStartDate || today > deal.salesEndDate || !validDate(schedule.dateRangeStart) ||
      !validDate(schedule.dateRangeEnd) || !validDate(deal.travelStartDate) || !validDate(deal.travelEndDate) ||
      base === undefined || taxes === undefined || !Number.isFinite(base) || !Number.isFinite(taxes) || base < 0 || taxes < 0) return undefined;
  const origin = segments[0].origin;
  const destination = segments[segments.length - 1].destination;
  const start = [today, schedule.dateRangeStart, deal.travelStartDate].sort().at(-1)!;
  const end = [schedule.dateRangeEnd, deal.travelEndDate].sort()[0];
  const returnOffsets = [...new Set([schedule.returnDayOffset, ...schedule.exceptions.map(exception => exception.returnDayOffset)]
    .filter((offset): offset is number => Number.isSafeInteger(offset) && offset !== undefined && offset >= 0))];
  for (let date = start; date <= end; date = offsetDate(date, 1)) {
    if (!isFlightDepartureBookable(deal, date, now)) continue;
    const returns = deal.tripType === 'Return' ? returnOffsets.map(offset => offsetDate(date, offset)) : [''];
    for (const returnDate of returns) {
      const result = adaptDealsToSearchResults([deal], { origin, destination, departureDate: date, returnDate, tripType: deal.tripType, passengerCount: 1, today })[0];
      if (!result || Math.round(result.adultPrice) > defaultFlightPriceLimit) continue;
      const params = new URLSearchParams({ from: origin, to: destination, depart: date, adults: '1', deal: deal.id });
      if (returnDate) params.set('return', returnDate);
      return { result, href: `/flights/search?${params}`, price: base + taxes, origin, destination };
    }
  }
  return undefined;
}
