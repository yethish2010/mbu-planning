import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { sqliteReservationGuardSql } from './_reservationGuard.ts';

test('confirmed reservations reject overlaps while pending and mirrored allocations work', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE bookings (id INTEGER PRIMARY KEY, room_id INTEGER, date TEXT, start_time TEXT, end_time TEXT, status TEXT);
    CREATE TABLE temporary_room_allocations (id INTEGER PRIMARY KEY, booking_id INTEGER, room_id INTEGER, approved_date TEXT, start_time TEXT, end_time TEXT, status TEXT);
    ${sqliteReservationGuardSql}
  `);
  const booking = db.prepare('INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?)');
  const temporary = db.prepare('INSERT INTO temporary_room_allocations VALUES (?, ?, ?, ?, ?, ?, ?)');
  const date = '2030-04-01';
  booking.run(1, 10, date, '09:00', '10:00', 'Approved');
  booking.run(2, 10, date, '09:30', '10:30', 'Pending');
  booking.run(3, 10, date, '10:00', '11:00', 'Approved');
  booking.run(4, 11, date, '09:00', '10:00', 'Approved');
  temporary.run(1, 1, 10, date, '09:00', '10:00', 'Upcoming');
  assert.throws(() => db.prepare("UPDATE bookings SET status = 'Approved' WHERE id = 2").run(), /confirmed reservation/);
  assert.throws(() => booking.run(5, 10, date, '09:45', '10:15', 'Approved'), /confirmed reservation/);
  assert.throws(() => temporary.run(2, 8, 10, date, '09:45', '10:15', 'Upcoming'), /confirmed reservation/);
  db.prepare("UPDATE temporary_room_allocations SET status = 'Active' WHERE id = 1").run();
  assert.throws(() => booking.run(6, 10, date, '11:00', '10:00', 'Approved'), /valid date and time/);
  db.close();
});
