import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { findNextRecordedWindow, isPastCampusWindow } from './_availability.ts';

test('past checks compare campus wall time rather than server timezone', () => {
  const now = { date: '2026-12-26', time: '09:30' };
  assert.equal(isPastCampusWindow('2026-12-26', '09:29', now), true);
  assert.equal(isPastCampusWindow('2026-12-26', '09:30', now), false);
  assert.equal(isPastCampusWindow('2026-12-27', '00:00', now), false);
  assert.equal(isPastCampusWindow('2026-12-25', '23:59', now), true);
  assert.equal(isPastCampusWindow('2026-12-26', '25:00', now), true);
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
