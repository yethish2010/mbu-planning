import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import pg from 'pg';
import { postgresReservationGuardSql } from './_reservationGuard.ts';

test('PostgreSQL guard rejects confirmed overlaps using session-local temporary tables', async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) throw new Error('Set TEST_DATABASE_URL to a test database before running this test.');
  const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TEMP TABLE rooms (id INTEGER PRIMARY KEY);
      CREATE TEMP TABLE bookings (id INTEGER PRIMARY KEY, room_id INTEGER, date DATE, start_time TEXT, end_time TEXT, status TEXT);
      CREATE TEMP TABLE temporary_room_allocations (id INTEGER PRIMARY KEY, booking_id INTEGER, room_id INTEGER, approved_date TEXT, start_time TEXT, end_time TEXT, status TEXT);
      SET LOCAL search_path TO pg_temp;
    `);
    await client.query(postgresReservationGuardSql.replaceAll('smart_campus_guard_reservation()', 'pg_temp.smart_campus_guard_reservation()'));
    await client.query("INSERT INTO rooms VALUES (10), (11)");
    await client.query("INSERT INTO bookings VALUES (1, 10, '2030-04-01', '09:00', '10:00', 'Approved'), (2, 10, '2030-04-01', '09:30', '10:30', 'Pending'), (3, 10, '2030-04-01', '10:00', '11:00', 'Approved')");
    await client.query("INSERT INTO temporary_room_allocations VALUES (1, 1, 10, '2030-04-01', '09:00', '10:00', 'Upcoming')");
    await client.query('SAVEPOINT guard_test');
    await assert.rejects(client.query("UPDATE bookings SET status = 'Approved' WHERE id = 2"), /confirmed reservation/);
    await client.query('ROLLBACK TO SAVEPOINT guard_test');
    await client.query('SAVEPOINT guard_test');
    await assert.rejects(client.query("INSERT INTO temporary_room_allocations VALUES (2, 8, 10, '2030-04-01', '09:45', '10:15', 'Upcoming')"), /confirmed reservation/);
    await client.query('ROLLBACK TO SAVEPOINT guard_test');
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    await client.end();
  }
});
