import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import pg from 'pg';
import { allocationDatePredicates, assignmentCalendarDate } from './_availability.ts';

test('PostgreSQL DATE allocation lookup accepts null dates and preserves booking calendar day', async () => {
  const connectionString = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error('A PostgreSQL test connection must be configured.');
  const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE TEMP TABLE allocation_date_test (room_id integer, start_date date, end_date date, status text);
      INSERT INTO allocation_date_test VALUES (1, NULL, NULL, 'Active'), (2, '2035-01-01', '2035-12-31', 'Active')`);
    const predicates = allocationDatePredicates('postgres');
    const sql = `SELECT * FROM allocation_date_test WHERE room_id = ? AND (${predicates.start}) AND (${predicates.end})`.replace(/\?/g, (() => { let i = 0; return () => `$${++i}`; })());
    assert.equal((await client.query(sql, [1, '2035-01-01', '2035-01-01'])).rowCount, 1);
    assert.equal((await client.query(sql, [2, '2035-01-01', '2035-01-01'])).rowCount, 1);
    assert.equal((await client.query(sql, [2, '2036-01-01', '2036-01-01'])).rowCount, 0);
    const date = await client.query("SELECT DATE '2035-01-01' AS date");
    assert.equal(assignmentCalendarDate(date.rows[0].date), '2035-01-01');
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    await client.end();
  }
});
