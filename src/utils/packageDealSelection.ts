import { packageDateOffset, packageDepartureException, packageSharingPlaces, packageSharingTypes, quotePackageDeal } from './packageDealPricing';
import type { PackageDealDraft, PackageSharing } from './packageDealPricing';

export const packageSelectionLimits = { adults: 10, children: 6, rooms: 10, childAge: 120 } as const;
export const packageSelectionMessages = {
  reset: 'Some selection details were invalid or missing and have been reset.',
  allocationReset: 'The room allocation was invalid or missing. A suitable allocation has been suggested.',
  allocationUnavailable: 'These travellers do not fit the selected rooms. Change the room mix or allocation.',
  unavailable: 'This offer is not available for your selection.',
} as const;
export type PackageSelection = {
  departure: string;
  adults: number;
  children: { age: number; room: number }[];
  rooms: { sharing: PackageSharing; adults: number }[];
};
const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
const offered = (deal: PackageDealDraft, sharing: PackageSharing) => deal.pricing.sharing[sharing].enabled && deal.pricing.sharing[sharing].standard !== undefined;
export function childOccupiesPlace(deal: PackageDealDraft, age: number): boolean {
  return deal.pricing.childBands.find(band => band.minAge !== undefined && age >= band.minAge && (band.maxAge === undefined || age <= band.maxAge))?.occupiesPlace ?? true;
}
export function availablePackageDepartures(deal: PackageDealDraft, today: string): string[] {
  const { dateRangeStart: start, dateRangeEnd: end, daysOfWeek, defaultSeats } = deal.schedule;
  if (deal.status !== 'Active' || !validDate(today) || !validDate(start) || !validDate(end) || start > end ||
      !validDate(deal.salesStartDate) || !validDate(deal.salesEndDate) || today < deal.salesStartDate || today > deal.salesEndDate ||
      !Number.isSafeInteger(deal.bookingCutoffDays) || (deal.bookingCutoffDays ?? -1) < 0) return [];
  const earliest = packageDateOffset(today, deal.bookingCutoffDays!);
  if (!earliest) return [];
  const result: string[] = [];
  for (let date = start > earliest ? start : earliest; date && date <= end; date = packageDateOffset(date, 1)) {
    if (!daysOfWeek.includes(new Date(`${date}T00:00:00Z`).getUTCDay())) continue;
    const exception = packageDepartureException(deal, date);
    const seats = exception?.seats ?? defaultSeats;
    if (!exception?.closed && seats !== undefined && Number.isSafeInteger(seats) && seats > 0) result.push(date);
  }
  return result;
}
export function quotePackageSelection(deal: PackageDealDraft, selection: PackageSelection, today: string) {
  if (selection.children.some(child => !Number.isSafeInteger(child.age) || child.age < 0 || child.age > packageSelectionLimits.childAge)) {
    const message = `Enter a valid age from 0 to ${packageSelectionLimits.childAge} for each child.`;
    return { error: message, reason: { code: 'invalid_input' as const, message } };
  }
  if (selection.rooms.reduce((sum, room) => sum + room.adults, 0) !== selection.adults || selection.children.some(child => child.room < 0 || child.room >= selection.rooms.length)) {
    const message = 'Assign all travellers to the selected rooms.';
    return { error: message, reason: { code: 'room_mix' as const, message } };
  }
  return quotePackageDeal(deal, {
    departureDate: selection.departure, bookingDate: today,
    rooms: selection.rooms.map((room, index) => ({ sharing: room.sharing, adults: room.adults, childrenAges: selection.children.filter(child => child.room === index).map(child => child.age) })),
  });
}
export function placesLeft(deal: PackageDealDraft, selection: PackageSelection): number {
  return selection.rooms.reduce((sum, room) => sum + packageSharingPlaces[room.sharing], 0) - selection.adults - selection.children.filter(child => childOccupiesPlace(deal, child.age)).length;
}

export function suggestPackageAllocation(deal: PackageDealDraft, selection: PackageSelection): PackageSelection | undefined {
  const rooms = selection.rooms.map(room => ({ ...room, adults: 1 }));
  if (!rooms.length || rooms.length > selection.adults) return;
  const occupying = selection.children.filter(child => childOccupiesPlace(deal, child.age));
  if (rooms.reduce((sum, room) => sum + packageSharingPlaces[room.sharing], 0) !== selection.adults + occupying.length) return;
  const slots = rooms.map(room => packageSharingPlaces[room.sharing] - 1);
  const children = selection.children.map(child => ({ ...child, room: 0 }));
  for (const child of children) {
    if (!childOccupiesPlace(deal, child.age)) continue;
    const index = slots.findIndex(slot => slot > 0);
    if (index < 0) return;
    child.room = index;
    slots[index]--;
  }
  rooms.forEach((room, index) => { room.adults += slots[index]; });
  return { ...selection, rooms, children };
}
function validAllocation(deal: PackageDealDraft, selection: PackageSelection): boolean {
  if (selection.rooms.reduce((sum, room) => sum + room.adults, 0) !== selection.adults) return false;
  return selection.rooms.every((room, index) => room.adults >= 1 && room.adults + selection.children.filter(child => child.room === index && childOccupiesPlace(deal, child.age)).length === packageSharingPlaces[room.sharing]) &&
    selection.children.every(child => child.room >= 0 && child.room < selection.rooms.length);
}
export function packageSelectionParams(deal: PackageDealDraft, selection: PackageSelection): URLSearchParams {
  const children = selection.rooms.flatMap((_, index) => selection.children.filter(child => child.room === index));
  const counts = packageSharingTypes.flatMap(type => {
    const count = selection.rooms.filter(room => room.sharing === type).length;
    return count ? [`${type}-${count}`] : [];
  });
  // Room order follows the encoded room list, so preserve it by grouping the allocations identically.
  const orderedRooms = packageSharingTypes.flatMap(type => selection.rooms.map((room, index) => ({ room, index })).filter(item => item.room.sharing === type));
  const orderedChildren = orderedRooms.flatMap(({ index }) => children.filter(child => child.room === index));
  const alloc = orderedRooms.map(({ room, index }) => {
    const occupants = selection.children.filter(child => child.room === index);
    const c = occupants.filter(child => childOccupiesPlace(deal, child.age)).length;
    const i = occupants.length - c;
    return `a${room.adults}${c ? `c${c}` : ''}${i ? `i${i}` : ''}`;
  });
  return new URLSearchParams({ departure: selection.departure, adults: String(selection.adults), childAges: orderedChildren.map(child => child.age).join(','), rooms: counts.join(','), alloc: alloc.join(',') });
}
export function readPackageSelection(deal: PackageDealDraft, params: URLSearchParams, today: string, preserveIncompleteAllocation = false) {
  const departures = availablePackageDepartures(deal, today);
  const defaultType = packageSharingTypes.find(type => type === 'twin' && offered(deal, type)) ?? packageSharingTypes.find(type => offered(deal, type)) ?? 'single';
  const defaults: PackageSelection = { departure: departures[0] ?? '', adults: packageSharingPlaces[defaultType], children: [], rooms: [{ sharing: defaultType, adults: packageSharingPlaces[defaultType] }] };
  const hasParams = ['departure', 'adults', 'childAges', 'rooms', 'alloc'].some(key => params.has(key));
  let reset = false, allocationReset = false;
  const get = (key: string) => {
    const values = params.getAll(key);
    if (values.length !== 1) { if (hasParams) reset = true; return undefined; }
    return values[0];
  };
  const departureParam = get('departure');
  const departure = departureParam && departures.includes(departureParam) ? departureParam : defaults.departure;
  if (departureParam !== undefined && departureParam !== departure) reset = true;
  const adultsParam = get('adults');
  const parsedAdults = adultsParam && /^\d+$/.test(adultsParam) ? Number(adultsParam) : NaN;
  const adults = Number.isSafeInteger(parsedAdults) && parsedAdults >= 1 && parsedAdults <= packageSelectionLimits.adults ? parsedAdults : defaults.adults;
  if (adultsParam !== undefined && adults !== parsedAdults) reset = true;
  const agesParam = get('childAges');
  const ageStrings = agesParam ? agesParam.split(',') : [];
  const validAges = ageStrings.length <= packageSelectionLimits.children && ageStrings.every(age =>
    preserveIncompleteAllocation
      ? age.trim() !== '' && Number.isFinite(Number(age))
      : /^\d+$/.test(age) && Number(age) <= packageSelectionLimits.childAge,
  );
  const ages = validAges ? ageStrings.map(Number) : [];
  if (!validAges) reset = true;
  const roomsParam = get('rooms');
  const rooms: PackageSelection['rooms'] = [];
  if (roomsParam) for (const item of roomsParam.split(',')) {
    const match = /^(single|twin|triple|quad)-([1-9]\d*)$/.exec(item);
    if (!match || !offered(deal, match[1] as PackageSharing) || Number(match[2]) > packageSelectionLimits.rooms || rooms.some(room => room.sharing === match[1])) { reset = true; rooms.length = 0; break; }
    for (let i = 0; i < Number(match[2]); i++) rooms.push({ sharing: match[1] as PackageSharing, adults: 0 });
  }
  if (!rooms.length || rooms.length > packageSelectionLimits.rooms) {
    if (hasParams) reset = true;
    rooms.splice(0, rooms.length, ...defaults.rooms.map(room => ({ ...room })));
  }
  const allocValues = params.getAll('alloc');
  const allocParam = allocValues.length === 1 ? allocValues[0] : undefined;
  const allocations = allocParam?.split(',') ?? [];
  let valid = allocations.length === rooms.length;
  const children = ages.map(age => ({ age, room: -1 }));
  const occupying = children.filter(child => childOccupiesPlace(deal, child.age));
  const nonOccupying = children.filter(child => !childOccupiesPlace(deal, child.age));
  let cIndex = 0, iIndex = 0;
  allocations.forEach((value, index) => {
    const match = /^a(\d+)(?:c(\d+))?(?:i(\d+))?$/.exec(value);
    if (!match || !rooms[index]) { valid = false; return; }
    rooms[index].adults = Number(match[1]);
    for (let n = 0; n < Number(match[2] ?? 0); n++) { if (!occupying[cIndex]) { valid = false; break; } occupying[cIndex++].room = index; }
    for (let n = 0; n < Number(match[3] ?? 0); n++) { if (!nonOccupying[iIndex]) { valid = false; break; } nonOccupying[iIndex++].room = index; }
  });
  if (iIndex === 0 && nonOccupying.length && !allocations.some(value => value.includes('i'))) nonOccupying.forEach(child => { child.room = 0; });
  else if (iIndex !== nonOccupying.length) valid = false;
  if (cIndex !== occupying.length) valid = false;
  let selection: PackageSelection = { departure, adults, children, rooms };
  if (!valid || (!preserveIncompleteAllocation && !validAllocation(deal, selection))) {
    const suggestion = suggestPackageAllocation(deal, selection);
    selection = suggestion ?? { ...selection, rooms: selection.rooms.map((room, index) => ({ ...room, adults: index === 0 ? adults : 0 })), children: selection.children.map(child => ({ ...child, room: 0 })) };
    if (hasParams) allocationReset = true;
  }
  return { selection, departures, notice: reset ? packageSelectionMessages.reset : allocationReset ? (validAllocation(deal, selection) ? packageSelectionMessages.allocationReset : packageSelectionMessages.allocationUnavailable) : '' };
}
