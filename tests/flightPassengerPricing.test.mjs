// Shared pricing file. Keep identical in aeropoint-admin and aeropoint-express until the back end replaces it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { priceFlightPassengers } from '../src/utils/flightPassengerPricing.ts';

const fares = { adult: { baseFare: 100, taxes: 20 }, child: { baseFare: 60, taxes: 10 }, infant: { baseFare: 5, taxes: 2 } };
const person = age => ({ dateOfBirth: `${2030 - age}-06-01` });
const price = (ages, seats = 10) => priceFlightPassengers(fares, ages.map(person), '2030-06-01', seats);

test('adult, child and infant base fares and taxes are summed per traveller', () => {
  assert.equal(price([30, 25]).total, 240);
  assert.equal(price([30, 5]).total, 190);
  assert.equal(price([30, 1]).total, 127);
  assert.deepEqual(price([30, 1, 2, 11, 12]).people.map(person => person.type), ['adult', 'infant', 'child', 'child', 'adult']);
});

test('ages use the first departure date, infants need adults and do not occupy seats', () => {
  assert.deepEqual(priceFlightPassengers(fares, [{ dateOfBirth: '2000-01-01' }, { dateOfBirth: '2028-06-02' }], '2030-06-01', 1).people.map(person => person.type), ['adult', 'infant']);
  assert.match(price([30, 1, 1]).error, /Each infant needs an adult/);
  assert.equal(price([30, 1], 1).seatsNeeded, 1);
  assert.match(price([30, 2], 1).error, /Only 1 seats/);
  assert.match(priceFlightPassengers({ ...fares, child: {} }, [person(30), person(5)], '2030-06-01', 2).error, /child fare/);
});
