import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { postgresReservationGuardSql } from './_reservationGuard.ts';

test('two simultaneous PostgreSQL approvals cannot both reserve the same room', { timeout: 30000 }, async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) throw new Error('Set TEST_DATABASE_URL to a test database before running this test.');
  const schema = `reservation_test_${randomUUID().replaceAll('-', '')}`;
  assert.match(schema, /^reservation_test_[a-f0-9]{32}$/);
  const pool = new pg.Pool({ connectionString, ssl: { rejectUnauthorized: false }, max: 3, connectionTimeoutMillis: 10000 });
  let created = false;
  let first;
  let second;
  try {
    await pool.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    first = await pool.connect();
    second = await pool.connect();
    await first.query(`SET search_path TO "${schema}"`);
    await second.query(`SET search_path TO "${schema}"`);
    await first.query(`
      CREATE TABLE rooms (id INTEGER PRIMARY KEY);
      CREATE TABLE bookings (id INTEGER PRIMARY KEY, room_id INTEGER, date DATE, start_time TEXT, end_time TEXT, status TEXT);
      CREATE TABLE temporary_room_allocations (id INTEGER PRIMARY KEY, booking_id INTEGER, room_id INTEGER, approved_date TEXT, start_time TEXT, end_time TEXT, status TEXT);
      ${postgresReservationGuardSql}
      INSERT INTO rooms VALUES (10);
      INSERT INTO bookings VALUES (1, 10, '2030-04-01', '09:00', '10:00', 'Pending'), (2, 10, '2030-04-01', '09:30', '10:30', 'Pending');
    `);
    await first.query('BEGIN');
    await second.query('BEGIN');
    await first.query("UPDATE bookings SET status = 'Approved' WHERE id = 1");
    const competingApproval = second.query("UPDATE bookings SET status = 'Approved' WHERE id = 2").then(() => null, error => error);
    await new Promise(resolve => setTimeout(resolve, 250));
    await first.query('COMMIT');
    const error = await competingApproval;
    assert.match(error?.message || '', /confirmed reservation/);
    await second.query('ROLLBACK');
    const result = await first.query("SELECT COUNT(*)::int AS count FROM bookings WHERE status = 'Approved'");
    assert.equal(result.rows[0].count, 1);

    await first.query("INSERT INTO rooms VALUES (20), (30)");
    await first.query("INSERT INTO bookings VALUES (3, 20, '2030-04-01', '12:00', '13:00', 'Pending'), (4, 30, '2030-04-01', '14:00', '15:00', 'Pending')");
    await first.query('BEGIN');
    await second.query('BEGIN');
    await first.query("INSERT INTO temporary_room_allocations VALUES (10, 100, 20, '2030-04-01', '12:00', '13:00', 'Upcoming')");
    const competingBooking = second.query("UPDATE bookings SET status = 'Approved' WHERE id = 3").then(() => null, failure => failure);
    await new Promise(resolve => setTimeout(resolve, 250));
    await first.query('COMMIT');
    assert.match((await competingBooking)?.message || '', /confirmed reservation/);
    await second.query('ROLLBACK');

    await first.query('BEGIN');
    await second.query('BEGIN');
    await first.query("UPDATE bookings SET status = 'Approved' WHERE id = 4");
    const competingTemporary = second.query("INSERT INTO temporary_room_allocations VALUES (11, 101, 30, '2030-04-01', '14:30', '15:30', 'Upcoming')").then(() => null, failure => failure);
    await new Promise(resolve => setTimeout(resolve, 250));
    await first.query('COMMIT');
    assert.match((await competingTemporary)?.message || '', /confirmed reservation/);
    await second.query('ROLLBACK');
  } finally {
    await first?.query('ROLLBACK').catch(() => {});
    await second?.query('ROLLBACK').catch(() => {});
    first?.release();
    second?.release();
    if (created) await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
    await pool.end();
  }
});
