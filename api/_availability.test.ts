import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { assignmentCalendarDate, findNextRecordedWindow, findRecordedFreeSlots, getRecordedBusySlots, isPastCampusWindow } from './_availability.ts';

test('past checks compare campus wall time rather than server timezone', () => {
  const now = { date: '2026-12-26', time: '09:30' };
  assert.equal(isPastCampusWindow('2026-12-26', '09:29', now), true);
  assert.equal(isPastCampusWindow('2026-12-26', '09:30', now), false);
  assert.equal(isPastCampusWindow('2026-12-27', '00:00', now), false);
  assert.equal(isPastCampusWindow('2026-12-25', '23:59', now), true);
  assert.equal(isPastCampusWindow('2026-12-26', '25:00', now), true);
});

test('assignment DATE objects preserve the local calendar date', () => {
  assert.equal(assignmentCalendarDate(new Date(2035, 0, 1)), '2035-01-01');
  assert.equal(assignmentCalendarDate('2035-12-31'), '2035-12-31');
});

test('daily recorded slots merge and clip conflicts without inventing gaps', () => {
  assert.deepEqual(findRecordedFreeSlots('08:00', '18:00', [
    { start_time: '07:00', end_time: '09:00' },
    { start_time: '10:30', end_time: '12:00' },
    { start_time: '09:30', end_time: '11:00' },
    { start_time: '12:00', end_time: '13:00' },
    { start_time: '17:00', end_time: '19:00' },
  ]), [{ startTime: '09:00', endTime: '09:30' }, { startTime: '13:00', endTime: '17:00' }]);
  assert.deepEqual(findRecordedFreeSlots('08:00', '18:00', []), [{ startTime: '08:00', endTime: '18:00' }]);
  assert.deepEqual(findRecordedFreeSlots('08:00', '18:00', [{ start_time: '08:00', end_time: '18:00' }]), []);
  assert.deepEqual(findRecordedFreeSlots('08:00', '09:00', [{ start_time: '08:30:30', end_time: '08:31:30' }]), [{ startTime: '08:00', endTime: '08:30:30' }, { startTime: '08:31:30', endTime: '09:00' }]);
  assert.equal(findRecordedFreeSlots('08:00', '18:00', [{ start_time: '09:00', end_time: null }]), null);
  assert.equal(findRecordedFreeSlots('08:00', '18:00', [{ start_time: '23:00', end_time: '01:00' }]), null);
});

test('recorded conflict slots are clipped, sorted, typed and fail closed', () => {
  assert.deepEqual(getRecordedBusySlots('08:00', '17:00', [
    { start_time: '16:30', end_time: '18:00', type: 'Approved booking' },
    { start_time: '07:00', end_time: '09:00', type: 'Scheduled class' },
    { start_time: '09:00', end_time: '10:00', type: 'Temporary allocation' },
    { start_time: '18:00', end_time: '19:00', type: 'Approved booking' },
  ]), [
    { startTime: '08:00', endTime: '09:00', type: 'Scheduled class' },
    { startTime: '09:00', endTime: '10:00', type: 'Temporary allocation' },
    { startTime: '16:30', endTime: '17:00', type: 'Approved booking' },
  ]);
  assert.equal(getRecordedBusySlots('08:00', '17:00', [{ start_time: null, end_time: '09:00', type: 'Scheduled class' }]), null);
});

test('next window accounts for consecutive and later conflicts', () => {
  const intervals = [
    { start_time: '10:30', end_time: '11:00' },
    { start_time: '09:00', end_time: '10:00' },
    { start_time: '11:00', end_time: '11:30' },
  ];
  assert.equal(findNextRecordedWindow('09:00', '10:00', intervals), '11:30');
  assert.equal(findNextRecordedWindow('09:00', '09:30', intervals), '10:00');
  assert.equal(findNextRecordedWindow('12:00', '13:00', intervals), '12:00');
  assert.equal(findNextRecordedWindow('10:00', '09:00', intervals), null);
  assert.equal(findNextRecordedWindow('23:00', '23:30', [{ start_time: '23:00', end_time: '23:45' }]), null);
});
