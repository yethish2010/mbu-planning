import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ quiet: true });
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });
try {
  const { rows } = await pool.query(`
    SELECT
      (SELECT count(*) FROM bookings a JOIN bookings b ON a.id < b.id AND a.room_id = b.room_id AND a.date = b.date
        AND a.start_time < b.end_time AND a.end_time > b.start_time
        WHERE a.status = 'Approved' AND b.status = 'Approved') AS booking_conflicts,
      (SELECT count(*) FROM bookings b JOIN temporary_room_allocations t ON b.room_id = t.room_id AND b.date::text = t.approved_date::text
        AND b.id <> t.booking_id AND b.start_time < t.end_time AND b.end_time > t.start_time
        WHERE b.status = 'Approved' AND t.status IN ('Upcoming', 'Active')) AS booking_temporary_conflicts,
      (SELECT count(*) FROM temporary_room_allocations a JOIN temporary_room_allocations b ON a.id < b.id AND a.room_id = b.room_id
        AND a.approved_date = b.approved_date AND a.booking_id <> b.booking_id AND a.start_time < b.end_time AND a.end_time > b.start_time
        WHERE a.status IN ('Upcoming', 'Active') AND b.status IN ('Upcoming', 'Active')) AS temporary_conflicts
  `);
  console.log('Existing overlapping reservation pairs:', rows[0]);
} finally {
  await pool.end();
}
