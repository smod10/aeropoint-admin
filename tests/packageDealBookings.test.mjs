import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPackageBookingAction, getPackageDealBookings, packageBalance, packageBookingTransitions,
  packageConfirmationDeadline, packagePaymentState, updatePackageDealBooking, validatePackageDocument,
} from '../src/services/packageDealBookings.ts';

const pending = () => structuredClone(getPackageDealBookings().find(item => item.id === 'PDB-001'));
const doc = { name: 'confirmation.pdf', mimeType: 'application/pdf', size: 12, dataUrl: 'data:application/pdf;base64,SGVsbG8=' };
const now = new Date('2027-04-10T12:00:00Z');
const actions = {
  'Pending confirmation': undefined,
  Confirmed: { type: 'confirm', reference: 'OP-123', document: doc },
  'Balance due': { type: 'balance-due' },
  Completed: { type: 'complete' },
  Cancelled: { type: 'customer-cancel', reason: 'Changed plans' },
};

test('all status transitions are explicitly allowed or blocked', () => {
  for (const from of Object.keys(packageBookingTransitions)) {
    for (const to of Object.keys(packageBookingTransitions)) {
      if (!actions[to]) {
        assert.ok(!packageBookingTransitions[from].includes(to));
        continue;
      }
      const booking = { ...pending(), status: from, depositPaid: 360000, payments: to === 'Completed' ? [{ amount: 1440000, date: '2027-03-01', method: 'Demo' }] : [] };
      if (packageBookingTransitions[from].includes(to)) {
        const result = applyPackageBookingAction(booking, actions[to], 'admin', now);
        assert.equal(result.status, to, `${from} -> ${to}`);
        assert.equal(result.activity.length, 1);
      } else {
        assert.throws(() => applyPackageBookingAction(booking, actions[to], 'admin', now), /Cannot change/, `${from} -> ${to}`);
      }
    }
  }
});

test('confirmation requires reference and a valid document; refusal cancels with no charge', () => {
  const booking = { ...pending(), depositPaid: 360000 };
  assert.throws(() => applyPackageBookingAction(booking, { type: 'confirm', reference: '', document: doc }, 'admin', now), /reference and upload/);
  assert.throws(() => applyPackageBookingAction(booking, { type: 'confirm', reference: 'R' }, 'admin', now), /reference and upload/);
  assert.throws(() => applyPackageBookingAction(booking, { type: 'operator-refusal', reason: ' ' }, 'admin', now), /reason/);
  const refused = applyPackageBookingAction(booking, { type: 'operator-refusal', reason: 'No availability' }, 'admin', now);
  assert.deepEqual(refused.cancellation, { type: 'Operator could not confirm', reason: 'No availability', charge: 0, chargePercent: 0, refundableDeposit: 360000 });
  assert.equal(refused.status, 'Cancelled');
  assert.match(refused.activity[0].action, /Operator could not confirm: No availability/);
  assert.throws(() => applyPackageBookingAction({ ...booking, status: 'Confirmed' }, { type: 'operator-refusal', reason: 'No' }, 'admin', now), /only available/);
});

test('customer cancellation snapshots tier charge and requires a reason', () => {
  const booking = { ...pending(), status: 'Confirmed' };
  assert.throws(() => applyPackageBookingAction(booking, { type: 'customer-cancel', reason: '' }, 'admin', now), /reason/);
  for (const [date, percentage] of [['2027-02-02T10:00:00Z', 10], ['2027-03-04T10:00:00Z', 30], ['2027-03-05T10:00:00Z', 100]]) {
    const result = applyPackageBookingAction(booking, { type: 'customer-cancel', reason: 'Changed plans' }, 'admin', new Date(date));
    assert.equal(result.cancellation.chargePercent, percentage);
    assert.equal(result.cancellation.charge, booking.total * percentage / 100);
    assert.equal(result.cancellation.type, 'Customer cancelled');
  }
  assert.throws(() => applyPackageBookingAction({ ...booking, cancellationScale: [] }, { type: 'customer-cancel', reason: 'No' }, 'admin', now), /No valid cancellation tier/);
});

test('balance window uses Lagos dates and overdue starts after the due date', () => {
  const booking = { ...pending(), depositPaid: 360000 };
  assert.equal(packagePaymentState(booking, new Date('2027-02-09T12:00:00Z')), 'Deposit paid');
  assert.equal(packagePaymentState(booking, new Date('2027-02-09T23:00:00Z')), 'Balance due');
  assert.equal(packagePaymentState(booking, new Date('2027-02-17T22:59:59Z')), 'Balance due');
  assert.equal(packagePaymentState(booking, new Date('2027-02-17T23:00:00Z')), 'Balance overdue');
  assert.equal(packagePaymentState({ ...pending(), depositPaid: 0 }, new Date('2026-12-01T12:00:00Z')), 'Deposit unpaid');
  assert.equal(packagePaymentState({ ...pending(), depositPaid: 0 }, new Date('2027-02-18T12:00:00Z')), 'Balance overdue');
  assert.throws(() => applyPackageBookingAction({ ...booking, status: 'Confirmed' }, { type: 'balance-due' }, 'admin', new Date('2027-02-09T12:00:00Z')), /due window/);
});

test('balance payments reject invalid values and completion requires paid balance and return date passed', () => {
  const booking = { ...pending(), status: 'Confirmed', depositPaid: 360000 };
  const pay = (amount, date = '2027-04-09', method = 'Bank transfer') => ({ type: 'payment', amount, date, method });
  for (const amount of [0, -1, 1440000.01, 0.001, Infinity]) assert.throws(() => applyPackageBookingAction(booking, pay(amount), 'admin', now), /amount/);
  assert.throws(() => applyPackageBookingAction(booking, pay(100, '2027-02-30'), 'admin', now), /payment date/);
  assert.throws(() => applyPackageBookingAction(booking, pay(100, '2027-04-11'), 'admin', now), /payment date/);
  assert.throws(() => applyPackageBookingAction(booking, pay(100, '2027-04-09', ''), 'admin', now), /method/);
  assert.throws(() => applyPackageBookingAction({ ...booking, depositPaid: 0 }, pay(100), 'admin', now), /deposit/);
  assert.throws(() => applyPackageBookingAction(booking, { type: 'complete' }, 'admin', now), /full payment/);
  const partial = applyPackageBookingAction(booking, pay(500000), 'admin', now);
  assert.equal(packageBalance(partial), 940000);
  const paid = applyPackageBookingAction(partial, pay(940000), 'admin', now);
  assert.equal(packagePaymentState(paid, now), 'Paid in full');
  assert.throws(() => applyPackageBookingAction(paid, { type: 'complete' }, 'admin', new Date('2027-04-07T10:00:00Z')), /return date/);
  const completed = applyPackageBookingAction(paid, { type: 'complete' }, 'admin', now);
  assert.equal(completed.status, 'Completed');
  assert.deepEqual(completed.activity.map(entry => entry.actor), ['admin', 'admin', 'admin']);
  assert.match(completed.activity[0].action, /500000.00.*Bank transfer/);
  assert.equal(completed.activity[2].at, now.toISOString());
  assert.equal(booking.activity.length, 0);
});

test('confirmation deadline uses booking time or Lagos midnight, clamped to creation', () => {
  assert.equal(packageConfirmationDeadline('2027-03-01T12:00:00Z', '2027-04-03'), '2027-03-02T12:00:00.000Z');
  assert.equal(packageConfirmationDeadline('2027-04-02T08:00:00Z', '2027-04-03'), '2027-04-02T23:00:00.000Z');
  assert.equal(packageConfirmationDeadline('2027-04-03T01:00:00Z', '2027-04-03'), '2027-04-03T01:00:00.000Z');
  assert.throws(() => packageConfirmationDeadline('invalid', '2027-04-03'), /Invalid/);
  assert.throws(() => packageConfirmationDeadline('2027-01-01T00:00:00Z', '2027-02-30'), /Invalid/);
});

test('documents require a non-empty PDF or image no larger than 2 MB', () => {
  validatePackageDocument({ name: 'x.pdf', mimeType: 'application/pdf', size: 2 * 1024 * 1024 });
  validatePackageDocument({ name: 'x.png', mimeType: 'image/png', size: 10 });
  assert.throws(() => validatePackageDocument({ name: 'x.pdf', mimeType: 'application/pdf', size: 2 * 1024 * 1024 + 1 }), /2 MB/);
  assert.throws(() => validatePackageDocument({ name: 'x.txt', mimeType: 'text/plain', size: 10 }), /PDF or image/);
  assert.throws(() => validatePackageDocument({ name: 'empty.pdf', mimeType: 'application/pdf', size: 0 }), /non-empty/);
});

test('saved actions update the shared in-memory list and record cancellation reason', () => {
  const result = updatePackageDealBooking('PDB-001', { type: 'operator-refusal', reason: 'No space' }, 'admin', now);
  assert.equal(result.status, 'Cancelled');
  const saved = getPackageDealBookings().find(item => item.id === 'PDB-001');
  assert.equal(saved.cancellation.reason, 'No space');
  assert.equal(saved.activity[0].actor, 'admin');
});
