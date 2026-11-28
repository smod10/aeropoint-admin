import type { AirlineDeal, DealSegment } from '../types/airlineDeal';
import type { HotelDeal, HotelDealRate } from '../services/hotelDealsService';
import type { PackageDeal, PackageSharing } from '../utils/packageDealPricing';

type Seed<T> = T & { isSeed: true };
const image = '/images/deal-placeholder.svg';
const days = [0, 1, 2, 3, 4, 5, 6];
const notes = "Placeholder terms for seed data. Replace with the airline's actual conditions.";

export function lagosToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function offsetDate(anchor: string, offset: number): string {
  const date = new Date(`${anchor}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== anchor || !Number.isInteger(offset)) throw new Error('Invalid seed date or offset.');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function nextSaturday(anchor: string, offset: number): string {
  const date = offsetDate(anchor, offset);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return offsetDate(date, (6 - weekday + 7) % 7);
}

const hotelRecipes = [
  ['hotel-london', 'Mayfair City Hotel', 'Mayfair, London', 'Mayfair City Break', 180000, 'free-nights', ''],
  ['seed-hotel-paddington', 'Paddington Garden House', 'Paddington, London', 'London Garden Stay', 145000, 'fixed-nightly-rate', 'Garden access'],
  ['seed-hotel-strand', 'Strand Riverside House', 'Strand, London', 'Riverside Escape', 210000, 'percentage-off', 'Late checkout subject to confirmation'],
  ['seed-hotel-dubai-coast', 'Azure Coast House', 'Dubai, UAE', 'Dubai Coast Escape', 240000, 'fixed-nightly-rate', 'Pool access'],
  ['seed-hotel-paris', 'Seine Lantern House', 'Paris, France', 'Paris City Stay', 220000, 'free-nights', ''],
  ['seed-hotel-maldives', 'Coral Atoll House', 'Malé, Maldives', 'Island Retreat', 390000, 'fixed-nightly-rate', 'Beach access'],
  ['seed-hotel-singapore', 'Marina Garden House', 'Singapore', 'Singapore City Stay', 195000, 'percentage-off', 'Gym access'],
  ['seed-hotel-new-york', 'Midtown Terrace House', 'Manhattan, New York', 'New York Break', 260000, 'fixed-nightly-rate', 'Gym access'],
  ['seed-hotel-dubai-beach', 'Dune Beach House', 'Jumeirah Beach Residence, Dubai', 'Dubai Beach Stay', 230000, 'fixed-nightly-rate', 'Beach access'],
  ['seed-hotel-draft', 'Garden Terrace House', 'Lagos, Nigeria', 'Garden Terrace Stay', 120000, 'fixed-nightly-rate', 'Garden access'],
] as const;

const packageRecipes = [
  ['package-zanzibar', 'Zanzibar Island Discovery', 'Zanzibar, Tanzania', 900000, ['Arrival', 'Stone Town', 'Coast', 'Free day', 'Departure'], 'Guided Stone Town walk'],
  ['seed-package-maldives', 'Atoll Island Break', 'Malé, Maldives', 2400000, ['Arrival', 'Island walk', 'Beach', 'Free day', 'Departure'], 'Guided island walk'],
  ['seed-package-dubai', 'Dubai City Discovery', 'Dubai, UAE', 1050000, ['Arrival', 'City walk', 'Markets', 'Free day', 'Departure'], 'Guided city walk'],
  ['seed-package-paris', 'Paris Neighbourhoods', 'Paris, France', 1400000, ['Arrival', 'City walk', 'Riverside', 'Free day', 'Departure'], 'Guided neighbourhood walk'],
  ['seed-package-bali', 'Bali Coast and Culture', 'Bali, Indonesia', 1450000, ['Arrival', 'Cultural walk', 'Coast', 'Countryside', 'Free day', 'Departure'], 'Guided cultural walk'],
  ['seed-package-jerusalem', 'Jerusalem Heritage Walk', 'Jerusalem', 1700000, ['Arrival', 'Heritage walk', 'Local history', 'Free day', 'Departure'], 'Guided heritage walk'],
  ['seed-package-nazareth', 'Nazareth and Jerusalem Heritage', 'Nazareth and Jerusalem', 1900000, ['Arrival', 'Nazareth', 'Regional transfer', 'Jerusalem walk', 'Free day', 'Departure'], 'Guided heritage walks'],
  ['seed-package-draft', 'Lagos City Discovery', 'Lagos, Nigeria', 600000, ['Arrival', 'City walk', 'Free day', 'Departure'], 'Guided city walk'],
] as const;

function hotelRates(base: number): HotelDealRate[] {
  const rows = [
    ['standard', 'single', base * .8], ['standard', 'double', base], ['standard', 'child', base * .15],
    ['family', 'single', base * 1.2], ['family', 'double', base * 1.4], ['family', 'extra-adult', base * .25], ['family', 'child', base * .15],
  ] as const;
  return rows.flatMap(([roomTypeId, occupancy, amount]) => ([
    { roomTypeId, occupancy, mealPlan: 'room-only' as const, price: Math.round(amount) },
    { roomTypeId, occupancy, mealPlan: 'breakfast' as const, price: Math.round(amount + (occupancy === 'single' || occupancy === 'double' ? 10000 : 5000)) },
  ]));
}

function hotels(today: string): Seed<HotelDeal>[] {
  return hotelRecipes.map(([id, name, location, title, rate, dealType, inclusion], index) => ({
    id, isSeed: true, title, description: `${title} at ${name}.`,
    hotel: { name, location, starRating: 4, description: `A stay in ${location}.`, amenities: ['Wi-Fi', ...(inclusion === 'Pool access' ? ['Pool'] : inclusion === 'Gym access' ? ['Gym'] : [])], photos: [{ id: 'cover', src: image, alt: 'Neutral landscape placeholder' }], coverPhotoId: 'cover', checkInTime: '15:00', checkOutTime: '11:00', houseRules: '' },
    roomTypes: [
      { id: 'standard', name: 'Standard room', maxGuests: 2, description: 'A standard room.', bedType: 'Double bed', defaultRoomsAvailablePerNight: 6 },
      { id: 'family', name: 'Family room', maxGuests: 4, description: 'A family room.', bedType: 'Family beds', defaultRoomsAvailablePerNight: 3 },
    ],
    dealType, ...(dealType === 'percentage-off' ? { discount: 10 } : {}),
    ...(dealType === 'free-nights' ? { stayNights: 3, payNights: 2 } : {}),
    repeatFreeNights: false, currency: 'NGN',
    schedule: { dateRangeStart: today, dateRangeEnd: offsetDate(today, 365), defaultRates: hotelRates(rate), exceptions: [{ id: 'closed', type: 'single-date', date: offsetDate(today, 30), startDate: '', endDate: '', daysOfWeek: [], roomTypeIds: null, rates: [], closed: true, note: '' }] },
    stayRules: { validCheckInStartDate: offsetDate(today, 2), validCheckInEndDate: offsetDate(today, 350), allowedCheckInWeekdays: [...days], minimumNights: 1, maximumNights: 14, bookAtLeastDaysInAdvance: 2 },
    inclusions: ['Wi-Fi', ...(inclusion ? [inclusion] : [])], cancellationPolicy: { type: 'free-until', daysBefore: 3 }, taxesAndFeesIncluded: true,
    salesStartDate: today, salesEndDate: offsetDate(today, 365), featured: index < 9, displayOrder: index + 1, internalNotes: '', status: index === 9 ? 'Draft' : 'Active', createdAt: `${today}T00:00:00.000Z`, updatedAt: `${today}T00:00:00.000Z`,
  }));
}

function packages(today: string): Seed<PackageDeal>[] {
  return packageRecipes.map(([id, title, destination, twin, itinerary, guided], index) => {
    const sharing = Object.fromEntries(([
      ['single', 1.3], ['twin', 1], ['triple', .9], ['quad', .85],
    ] as [PackageSharing, number][]).map(([key, factor]) => {
      const standard = Math.round(twin * factor);
      return [key, { enabled: true, standard, earlyBird: Math.round(standard * .9) }];
    })) as PackageDeal['pricing']['sharing'];
    return {
      id, isSeed: true, title, description: `${title} with Lantern Path Journeys.`, destination, departureCity: 'Lagos', meetingPoint: 'Lagos airport',
      durationDays: itinerary.length, durationNights: itinerary.length - 1,
      photos: [{ id: 'cover', src: image, alt: 'Neutral landscape placeholder' }], coverPhotoId: 'cover',
      itinerary: itinerary.map((activity, i) => ({ id: `day-${i + 1}`, day: i + 1, title: activity, description: `${activity} in ${destination}.` })),
      inclusions: ['Accommodation', 'Breakfast', 'Transfers', guided], exclusions: ['International flights', 'Visa fees', 'Travel insurance', 'Personal expenses'],
      cancellationScale: [{ id: '60', daysBefore: 60, chargePercent: 10 }, { id: '30', daysBefore: 30, chargePercent: 30 }, { id: '0', daysBefore: 0, chargePercent: 100 }],
      visaNotes: 'Check current entry requirements before travel.', passportNotes: 'Check passport requirements before travel.',
      salesStartDate: today, salesEndDate: offsetDate(today, 365), featured: index < 7, displayOrder: index + 1, status: index === 7 ? 'Draft' : 'Active', currency: 'NGN',
      schedule: { dateRangeStart: offsetDate(today, 70), dateRangeEnd: offsetDate(today, 350), daysOfWeek: [6], defaultSeats: 20, exceptions: [{ id: 'closed', type: 'single-date', date: nextSaturday(today, 100), startDate: '', endDate: '', daysOfWeek: [], standardPrices: {}, earlyBirdPrices: {}, earlyBirdBookBy: '', closed: true, note: '' }] },
      pricing: { sharing, childBands: [{ id: 'infant', minAge: 0, maxAge: 1, price: 100000, occupiesPlace: false }, { id: 'child', minAge: 2, maxAge: 11, price: Math.round(twin * .55), occupiesPlace: true }, { id: 'teen', minAge: 12, maxAge: 120, price: Math.round(twin * .75), occupiesPlace: true }], maxChildrenPerAdult: 2, earlyBirdBookBy: offsetDate(today, 30), deposit: { type: 'percentage', amount: 20 }, balanceDueDaysBefore: 45 },
      minimumTravellers: 8, minimumDecisionDaysBefore: 30, maximumGroupSize: 20, bookingCutoffDays: 7,
      createdAt: `${today}T00:00:00.000Z`, updatedAt: `${today}T00:00:00.000Z`,
    };
  });
}

type AirlineRecipe = {
  id: string; title: string; description: string; airline: string; tripType: 'One-way' | 'Return';
  segments: Array<{ origin: string; destination: string; number: string; depart: string; arrive: string; departureOffset?: number; arrivalOffset: number; departureTerminal?: string; arrivalTerminal?: string }>;
  returnSegments?: Array<{ origin: string; destination: string; number: string; depart: string; arrive: string; departureOffset?: number; arrivalOffset: number; departureTerminal?: string; arrivalTerminal?: string }>;
  fares: [[number, number], [number, number], [number, number]];
  checkedKg: number; checkedPieces?: number; seats: number; cutoff: number; status: 'Active' | 'Paused' | 'Expired';
  refundable: 'no' | 'yes' | 'with-fee'; changesAllowed: 'no' | 'yes' | 'with-fee'; featured: boolean;
};

const airlineRecipes: AirlineRecipe[] = [
  { id: 'deal-london-direct-1', title: 'Lagos to London Direct', description: 'Fly nonstop from Lagos to London with British Airways.', airline: 'British Airways', tripType: 'One-way', segments: [{ origin: 'LOS', destination: 'LHR', number: 'BA 074', depart: '23:10', arrive: '05:25', arrivalOffset: 1, departureTerminal: 'I', arrivalTerminal: '5' }], fares: [[520000, 135000], [410000, 105000], [85000, 30000]], checkedKg: 23, seats: 18, cutoff: 24, status: 'Active', refundable: 'no', changesAllowed: 'with-fee', featured: true },
  { id: 'deal-london-paris-2', title: 'Lagos to London via Paris', description: 'A one-stop connection through Paris with Air France.', airline: 'Air France', tripType: 'One-way', segments: [{ origin: 'LOS', destination: 'CDG', number: 'AF 149', depart: '22:45', arrive: '06:20', arrivalOffset: 1, arrivalTerminal: '2E' }, { origin: 'CDG', destination: 'LHR', number: 'AF 1680', depart: '08:50', arrive: '09:00', departureOffset: 1, arrivalOffset: 1, departureTerminal: '2F', arrivalTerminal: '4' }], fares: [[640000, 170000], [510000, 138000], [105000, 40000]], checkedKg: 23, seats: 12, cutoff: 18, status: 'Active', refundable: 'with-fee', changesAllowed: 'with-fee', featured: true },
  { id: 'deal-london-return-3', title: 'London Return Escape', description: 'Return direct flights between Lagos and London.', airline: 'Virgin Atlantic', tripType: 'Return', segments: [{ origin: 'LOS', destination: 'LHR', number: 'VS 412', depart: '10:30', arrive: '16:00', arrivalOffset: 0, departureTerminal: 'I', arrivalTerminal: '3' }], returnSegments: [{ origin: 'LHR', destination: 'LOS', number: 'VS 411', depart: '20:10', arrive: '05:30', arrivalOffset: 1, departureTerminal: '3', arrivalTerminal: 'I' }], fares: [[990000, 255000], [780000, 205000], [165000, 60000]], checkedKg: 23, checkedPieces: 2, seats: 8, cutoff: 24, status: 'Active', refundable: 'no', changesAllowed: 'no', featured: true },
  { id: 'deal-lagos-london', title: 'London Winter Escape', description: 'Seasonal return fares from Lagos to London.', airline: 'British Airways', tripType: 'Return', segments: [{ origin: 'LOS', destination: 'LHR', number: 'BA 074', depart: '23:10', arrive: '05:25', arrivalOffset: 1 }], returnSegments: [{ origin: 'LHR', destination: 'LOS', number: 'BA 9998', depart: '12:00', arrive: '19:00', arrivalOffset: 0 }], fares: [[720000, 185000], [570000, 145000], [120000, 45000]], checkedKg: 23, seats: 18, cutoff: 24, status: 'Active', refundable: 'with-fee', changesAllowed: 'yes', featured: true },
  { id: 'deal-abuja-dubai', title: 'Dubai City Break', description: 'Direct return flights for your next Dubai getaway.', airline: 'Emirates', tripType: 'Return', segments: [{ origin: 'ABV', destination: 'DXB', number: 'EK 786', depart: '18:20', arrive: '04:45', arrivalOffset: 1 }], returnSegments: [{ origin: 'DXB', destination: 'ABV', number: 'EK 9998', depart: '09:00', arrive: '14:00', arrivalOffset: 0 }], fares: [[580000, 162000], [460000, 130000], [95000, 38000]], checkedKg: 25, seats: 9, cutoff: 12, status: 'Active', refundable: 'no', changesAllowed: 'with-fee', featured: true },
  { id: 'deal-lagos-accra', title: 'Accra Quick Getaway', description: 'A short hop from Lagos to Accra.', airline: 'Africa World Airlines', tripType: 'One-way', segments: [{ origin: 'LOS', destination: 'ACC', number: 'AW 215', depart: '09:30', arrive: '10:40', arrivalOffset: 0 }], fares: [[185000, 42000], [145000, 35000], [30000, 12000]], checkedKg: 20, seats: 6, cutoff: 6, status: 'Paused', refundable: 'yes', changesAllowed: 'no', featured: false },
  { id: 'deal-lagos-paris-expired', title: 'Paris Spring Fare', description: 'Return fares to Paris for spring travel.', airline: 'Air France', tripType: 'Return', segments: [{ origin: 'LOS', destination: 'CDG', number: 'AF 149', depart: '22:45', arrive: '06:20', arrivalOffset: 1 }], fares: [[680000, 190000], [530000, 150000], [110000, 42000]], checkedKg: 23, seats: 0, cutoff: 24, status: 'Expired', refundable: 'no', changesAllowed: 'with-fee', featured: false },
];

function airlines(today: string): Seed<AirlineDeal>[] {
  return airlineRecipes.map((item, index) => {
    const makeSegments = (source: AirlineRecipe['segments']): DealSegment[] => source.map((segment, i) => ({
      id: `${item.id}-segment-${i + 1}-${segment.origin}`, airline: item.airline, flightNumber: segment.number, operatingAirline: '',
      origin: segment.origin, destination: segment.destination, departureTime: segment.depart, arrivalTime: segment.arrive,
      departureDayOffset: segment.departureOffset ?? 0, arrivalDayOffset: segment.arrivalOffset,
      departureTerminal: segment.departureTerminal ?? '', arrivalTerminal: segment.arrivalTerminal ?? '', cabin: 'Economy',
      cabinBaggage: { included: true, weightKg: 7 }, checkedBaggage: { included: true, weightKg: item.checkedKg, ...(item.checkedPieces ? { pieces: item.checkedPieces } : {}) },
      baggage: `${item.checkedPieces ? `${item.checkedPieces} x ` : ''}${item.checkedKg} kg checked baggage`,
    }));
    const segments = makeSegments(item.segments);
    const start = offsetDate(today, item.status === 'Expired' ? -180 : 1);
    const end = offsetDate(today, item.status === 'Expired' ? -30 : 350);
    return {
      id: item.id, isSeed: true, title: item.title, description: item.description, airline: item.airline, cabin: 'Economy', tripType: item.tripType,
      routes: item.segments.map(segment => ({ origin: segment.origin, destination: segment.destination })),
      flightNumber: segments[0].flightNumber, departureTime: segments[0].departureTime, arrivalTime: segments[segments.length - 1].arrivalTime, stops: segments.length - 1, baggage: segments[0].baggage,
      fares: { adult: { baseFare: item.fares[0][0], taxes: item.fares[0][1] }, child: { baseFare: item.fares[1][0], taxes: item.fares[1][1] }, infant: { baseFare: item.fares[2][0], taxes: item.fares[2][1] } },
      fareConditions: { refundable: item.refundable, ...(item.refundable === 'with-fee' ? { refundFee: 50000 } : {}), changesAllowed: item.changesAllowed, ...(item.changesAllowed === 'with-fee' ? { changeFee: 30000 } : {}) },
      travelStartDate: start, travelEndDate: end, currency: 'NGN', seatsAvailable: item.seats,
      salesStartDate: offsetDate(today, item.status === 'Expired' ? -240 : 0), salesEndDate: offsetDate(today, item.status === 'Expired' ? -31 : 350),
      bookingCutOffHours: item.cutoff, image, imageAlt: 'Neutral landscape placeholder', featured: item.featured, displayOrder: index + 1, internalNotes: `${notes}${item.id === 'deal-lagos-london' || item.id === 'deal-abuja-dubai' ? " Placeholder return flight for seed data. Replace with the airline's actual schedule." : ''}`, status: item.status,
      outboundJourney: { segments }, ...(item.returnSegments ? { returnJourney: { segments: makeSegments(item.returnSegments) } } : {}),
      minimumConnectionMinutes: 60, schedule: { dateRangeStart: start, dateRangeEnd: end, daysOfWeek: [...days], returnDayOffset: 7, defaultAdultPrice: item.fares[0][0] + item.fares[0][1], exceptions: [] },
      createdAt: `${today}T00:00:00.000Z`, updatedAt: `${today}T00:00:00.000Z`,
    };
  });
}

export function resolveDealSeeds(today = lagosToday()) {
  return { today, airlines: airlines(today), hotels: hotels(today), packages: packages(today) };
}

export function canonicalAirlineSeedId(id: string): string {
  const legacy: Record<string, string> = {
    'deal-demo-1': 'deal-london-direct-1',
    'deal-demo-2': 'deal-london-paris-2',
    'deal-demo-3': 'deal-london-return-3',
  };
  return legacy[id] ?? id;
}

export const dealSeeds = resolveDealSeeds();
