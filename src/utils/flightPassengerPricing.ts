// Shared pricing file. Keep identical in aeropoint-admin and aeropoint-express until the back end replaces it.
export const defaultFlightPassengerRules = {
  infantMaxAge: 1, childMaxAge: 11, infantsPerAdult: 1, infantsTakeSeat: false,
} as const;

type Fare = { baseFare?: number; taxes?: number };
type Passenger = { dateOfBirth: string };
type PricedPassenger = { type: 'adult' | 'child' | 'infant'; age: number; baseFare: number; taxes: number };
type FlightPassengerPrice = { error: string } | { people: PricedPassenger[]; seatsNeeded: number; total: number; rules: typeof defaultFlightPassengerRules };
const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;

export function priceFlightPassengers(fares: { adult: Fare; child: Fare; infant: Fare }, passengers: Passenger[], departure: string, seats: number): FlightPassengerPrice {
  if (!validDate(departure) || !Number.isSafeInteger(seats) || seats < 0 || !passengers.length) return { error: 'Choose a valid departure and at least one passenger.' } as const;
  const people: { type: 'adult' | 'child' | 'infant'; age: number; baseFare: number; taxes: number }[] = [];
  for (const passenger of passengers) {
    const birth = passenger.dateOfBirth;
    if (!validDate(birth) || birth > departure) return { error: 'Enter a valid date of birth for each passenger.' } as const;
    const age = Number(departure.slice(0, 4)) - Number(birth.slice(0, 4)) - (departure.slice(5) < birth.slice(5) ? 1 : 0);
    const type = age <= defaultFlightPassengerRules.infantMaxAge ? 'infant' : age <= defaultFlightPassengerRules.childMaxAge ? 'child' : 'adult';
    const { baseFare, taxes } = fares[type];
    if (baseFare === undefined || taxes === undefined || !Number.isFinite(baseFare) || !Number.isFinite(taxes) || baseFare < 0 || taxes < 0) return { error: `The ${type} fare and taxes are not available.` } as const;
    people.push({ type, age, baseFare, taxes });
  }
  const adults = people.filter(person => person.type === 'adult').length;
  const infants = people.filter(person => person.type === 'infant').length;
  if (adults < 1) return { error: 'At least one adult is required.' } as const;
  if (infants > adults * defaultFlightPassengerRules.infantsPerAdult) return { error: 'Each infant needs an adult.' } as const;
  const seatsNeeded = people.filter(person => person.type !== 'infant' || defaultFlightPassengerRules.infantsTakeSeat).length;
  if (seatsNeeded > seats) return { error: `Only ${seats} seats are left.` } as const;
  const total = Math.round(people.reduce((sum, person) => sum + person.baseFare + person.taxes, 0) * 100) / 100;
  return { people, seatsNeeded, total, rules: { ...defaultFlightPassengerRules } } as const;
}
