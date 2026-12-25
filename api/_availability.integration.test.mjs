import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import Database from 'better-sqlite3';

test('availability and booking APIs share recorded room status rules', { timeout: 90000 }, async () => {
  const testDir = mkdtempSync(path.join(tmpdir(), 'campus-availability-test-'));
  const dbPath = path.join(testDir, 'test.sqlite');
  const port = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const value = probe.address().port; probe.close(() => resolve(value)); });
  });
  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(), windowsHide: true,
    env: { ...process.env, NODE_ENV: 'production', DATABASE_PROVIDER: 'sqlite', DATABASE_URL: '', DATABASE_PATH: dbPath, DATABASE_RESET: 'false', PORT: String(port), JWT_SECRET: 'isolated-test-secret' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk.toString(); });
  child.stderr.on('data', chunk => { output += chunk.toString(); });
  const base = `http://127.0.0.1:${port}`;
  try {
    const deadline = Date.now() + 60000;
    while (!output.includes(`Server running on http://localhost:${port}`)) {
      if (child.exitCode != null) throw new Error(`Isolated server stopped: ${output}`);
      if (Date.now() > deadline) throw new Error(`Isolated server did not start: ${output}`);
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    const db = new Database(dbPath);
    const date = '2035-01-01';
    const weekday = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    db.exec(`
      INSERT INTO campuses (id, campus_id, name) VALUES (1, 'C1', 'Test Campus');
      INSERT INTO buildings (id, building_id, campus_id, name) VALUES (1, 'B1', 1, 'Test Building');
      INSERT INTO blocks (id, block_id, building_id, name) VALUES (1, 'BL1', 1, 'Test Block');
      INSERT INTO floors (id, floor_id, block_id, floor_number) VALUES (1, 'F1', 1, 1);
      INSERT INTO schools (id, school_id, name) VALUES (1, 'S1', 'Test School');
      INSERT INTO departments (id, department_id, name, school_id) VALUES (1, 'D1', 'Test Department', 1);
      INSERT INTO rooms (id, room_id, room_number, floor_id, room_type, capacity, status) VALUES
        (1, 'R1', 'Seminar', 1, 'Seminar Hall', 150, 'Available'),
        (2, 'R2', 'Auditorium', 1, 'Auditorium', 300, 'Available'),
        (3, 'R3', 'Booked', 1, 'Seminar Hall', 150, 'Available'),
        (4, 'R4', 'Maintenance', 1, 'Seminar Hall', 150, 'Maintenance'),
        (5, 'R5', 'Temporary', 1, 'Seminar Hall', 150, 'Available'),
        (6, 'R6', 'Pending', 1, 'Seminar Hall', 150, 'Available');
      INSERT INTO schedules (schedule_id, room_id, day_of_week, start_time, end_time, course_name) VALUES ('S1', 2, '${weekday}', '09:00', '10:00', 'Class');
      INSERT INTO bookings (id, request_id, faculty_name, department_id, event_name, room_id, room_type, date, start_time, end_time, status) VALUES
        (1, 'B1', 'Test', 1, 'Approved event', 3, 'Seminar Hall', '${date}', '09:00', '10:00', 'Approved'),
        (2, 'B2', 'Test', 1, 'Pending event', 6, 'Seminar Hall', '${date}', '09:00', '10:00', 'Pending');
      INSERT INTO temporary_room_allocations (booking_id, room_id, temporary_department_id, approved_date, start_time, end_time, status) VALUES (100, 5, 1, '${date}', '09:00', '10:00', 'Upcoming');
    `);
    db.close();
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@smartcampus.ai', password: 'admin123' }) });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const headers = { Authorization: `Bearer ${token}` };
    const response = await fetch(`${base}/api/live-availability?date=${date}&startTime=09:00&endTime=10:00`, { headers });
    assert.equal(response.status, 200);
    const snapshot = await response.json();
    const rooms = new Map(snapshot.rooms.map(room => [room.id, room]));
    assert.equal(rooms.get(1).availableForBooking, true);
    assert.equal(rooms.get(2).status, 'Occupied');
    assert.equal(rooms.get(3).status, 'Event Booked');
    assert.equal(rooms.get(4).status, 'Maintenance');
    assert.equal(rooms.get(5).status, 'Event Booked');
    assert.equal(rooms.get(6).pendingRequestCount, 1);
    assert.equal(rooms.get(6).availableForBooking, true);
    const vacantResponse = await fetch(`${base}/api/rooms/vacant?date=${date}&time=09:00&duration=1`, { headers });
    assert.equal(vacantResponse.status, 200);
    const vacant = await vacantResponse.json();
    assert.deepEqual(vacant.map(room => room.id).sort(), [1, 6]);
    assert.equal(vacant.find(room => room.id === 6).pending_request_count, 1);
    const submit = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: 'TEST-CONFLICT', event_name: 'Test request', department_id: 1, room_id: 2, date, start_time: '09:00', end_time: '10:00', status: 'Pending' }) });
    assert.equal(submit.status, 400);
  } finally {
    child.kill();
    await new Promise(resolve => child.exitCode != null ? resolve() : child.once('exit', resolve));
    if (path.dirname(testDir) === tmpdir() && path.basename(testDir).startsWith('campus-availability-test-')) rmSync(testDir, { recursive: true, force: true });
  }
});
