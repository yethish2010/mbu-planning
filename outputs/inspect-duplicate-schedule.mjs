import 'dotenv/config';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

try {
  const result = await pool.query(
    `
      SELECT
        id,
        schedule_id,
        program,
        course_name,
        course_code,
        semester,
        section,
        day_of_week,
        start_time,
        end_time,
        room_label,
        room_id,
        faculty
      FROM schedules
      WHERE faculty = $1
        AND course_name = $2
        AND day_of_week = $3
        AND start_time = $4
        AND end_time = $5
      ORDER BY id
    `,
    ['MS SINDHUJA', 'GEOMETRICAL OPTICS -I', 'Saturday', '15:45', '16:45'],
  );

  console.log(JSON.stringify(result.rows, null, 2));
} finally {
  await pool.end();
}
