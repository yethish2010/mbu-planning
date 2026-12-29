import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import pg from 'pg';
import { assignmentCalendarDate } from './_availability.ts';

test('PostgreSQL building policy joins, dates and defaults work on temporary tables', async () => {
  const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    const columns = await client.query(`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND (table_name, column_name) IN (('buildings','booking_policy'),('space_assignments','exclusive_to_chancellor'))`);
    console.log(`Persistent policy columns already present: ${columns.rowCount}/2 (no persistent changes made)`);
    if (columns.rowCount === 2) {
      const realPolicy = await client.query(`SELECT COUNT(*) AS total FROM public.buildings WHERE booking_policy = 'inventory_only'`);
      console.log(`Existing inventory-only buildings: ${realPolicy.rows[0].total}`);
      const libraryPolicy = await client.query(`SELECT COUNT(*) AS total FROM public.buildings WHERE LOWER(name) LIKE '%library%' AND booking_policy = 'inventory_only'`);
      console.log(`Inventory-only buildings with library in the name: ${libraryPolicy.rows[0].total}`);
      const chancellorAssignments = await client.query(`SELECT sa.building_id, sa.start_date, sa.end_date, ora.effective_from, ora.effective_to FROM public.space_assignments sa JOIN public.official_responsibility_assignments ora ON ora.official_id = sa.official_id JOIN public.personnel_designations pd ON pd.id = ora.designation_id WHERE sa.assignee_type = 'Official' AND sa.scope_type = 'Building' AND COALESCE(sa.exclusive_to_chancellor, 0) = 1 AND LOWER(TRIM(sa.status)) = 'active' AND LOWER(TRIM(ora.status)) = 'active' AND LOWER(TRIM(pd.status)) = 'active' AND LOWER(TRIM(pd.designation_name)) = 'chancellor'`);
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      const activeNow = chancellorAssignments.rows.filter(row => [row.start_date, row.effective_from].every(date => !date || assignmentCalendarDate(date) <= today) && [row.end_date, row.effective_to].every(date => !date || assignmentCalendarDate(date) >= today));
      console.log(`Currently active Chancellor-only building assignments: ${activeNow.length}`);
    }
    await client.query('BEGIN');
    await client.query(`
      CREATE TEMP TABLE buildings (id INTEGER PRIMARY KEY, booking_policy TEXT NOT NULL DEFAULT 'standard');
      CREATE TEMP TABLE blocks (id INTEGER PRIMARY KEY, building_id INTEGER NOT NULL);
      CREATE TEMP TABLE floors (id INTEGER PRIMARY KEY, block_id INTEGER NOT NULL);
      CREATE TEMP TABLE rooms (id INTEGER PRIMARY KEY, floor_id INTEGER NOT NULL);
      CREATE TEMP TABLE personnel_designations (id INTEGER PRIMARY KEY, designation_name TEXT, status TEXT);
      CREATE TEMP TABLE official_responsibility_assignments (official_id INTEGER, designation_id INTEGER, effective_from TEXT, effective_to TEXT, status TEXT);
      CREATE TEMP TABLE space_assignments (building_id INTEGER, official_id INTEGER, assignee_type TEXT, scope_type TEXT, status TEXT, start_date DATE, end_date DATE, exclusive_to_chancellor INTEGER NOT NULL DEFAULT 0);
      INSERT INTO buildings VALUES (1, 'inventory_only'), (2, 'standard'), (3, 'standard');
      INSERT INTO blocks VALUES (1, 1), (2, 2), (3, 3);
      INSERT INTO floors VALUES (1, 1), (2, 2), (3, 3);
      INSERT INTO rooms VALUES (1, 1), (2, 2), (3, 3);
      INSERT INTO personnel_designations VALUES (1, 'Chancellor', 'Active');
      INSERT INTO official_responsibility_assignments VALUES (1, 1, '2030-01-01', '2035-12-31', 'Active');
      INSERT INTO space_assignments VALUES (2, 1, 'Official', 'Building', 'Active', '2035-01-01', '2035-12-31', 1), (3, 1, 'Official', 'Building', 'Active', '2035-01-01', '2035-12-31', 0);
      SET LOCAL search_path TO pg_temp;
    `);
    const policy = await client.query('SELECT b.building_id, building.booking_policy FROM rooms r JOIN floors f ON f.id = r.floor_id JOIN blocks b ON b.id = f.block_id JOIN buildings building ON building.id = b.building_id WHERE r.id = $1', [1]);
    assert.equal(policy.rows[0].booking_policy, 'inventory_only');
    const assignments = await client.query(`SELECT sa.building_id, sa.start_date, sa.end_date, ora.effective_from, ora.effective_to FROM space_assignments sa JOIN official_responsibility_assignments ora ON ora.official_id = sa.official_id JOIN personnel_designations pd ON pd.id = ora.designation_id WHERE sa.assignee_type = 'Official' AND sa.scope_type = 'Building' AND COALESCE(sa.exclusive_to_chancellor, 0) = 1 AND LOWER(TRIM(sa.status)) = 'active' AND LOWER(TRIM(ora.status)) = 'active' AND LOWER(TRIM(pd.status)) = 'active' AND LOWER(TRIM(pd.designation_name)) = 'chancellor'`);
    assert.deepEqual(assignments.rows.map(row => row.building_id), [2]);
    assert.equal(assignmentCalendarDate(assignments.rows[0].start_date), '2035-01-01');
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    await client.end();
  }
});
