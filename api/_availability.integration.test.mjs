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
      INSERT INTO buildings (id, building_id, campus_id, name) VALUES (2, 'B2', 1, 'Chancellor Building');
      INSERT INTO buildings (id, building_id, campus_id, name, booking_policy) VALUES (3, 'B3', 1, 'Library', 'inventory_only');
      INSERT INTO blocks (id, block_id, building_id, name) VALUES (1, 'BL1', 1, 'Test Block');
      INSERT INTO blocks (id, block_id, building_id, name) VALUES (2, 'BL2', 2, 'Chancellor Block');
      INSERT INTO blocks (id, block_id, building_id, name) VALUES (3, 'BL3', 3, 'Library Block');
      INSERT INTO floors (id, floor_id, block_id, floor_number) VALUES (1, 'F1', 1, 1);
      INSERT INTO floors (id, floor_id, block_id, floor_number) VALUES (2, 'F2', 2, 1);
      INSERT INTO floors (id, floor_id, block_id, floor_number) VALUES (3, 'F3', 3, 1);
      INSERT INTO schools (id, school_id, name) VALUES (1, 'S1', 'Test School');
      INSERT INTO departments (id, department_id, name, school_id) VALUES (1, 'D1', 'Test Department', 1);
      INSERT INTO users (full_name, employee_id, role, email, password, school, department) SELECT 'Test HOD', 'HOD1', 'HOD', 'hod@example.test', password, 'Test School', 'Test Department' FROM users WHERE email = 'admin@smartcampus.ai';
      INSERT INTO users (full_name, employee_id, role, email, password) SELECT 'Test Deputy', 'DEP1', 'Deputy Dean (P&M)', 'deputy@example.test', password FROM users WHERE email = 'admin@smartcampus.ai';
      INSERT INTO rooms (id, room_id, room_number, floor_id, room_type, capacity, status) VALUES
        (1, 'R1', 'Seminar', 1, 'Seminar Hall', 150, 'Available'),
        (2, 'R2', 'Auditorium', 1, 'Auditorium', 300, 'Available'),
        (3, 'R3', 'Booked', 1, 'Seminar Hall', 150, 'Available'),
        (4, 'R4', 'Maintenance', 1, 'Seminar Hall', 150, 'Maintenance'),
        (5, 'R5', 'Temporary', 1, 'Seminar Hall', 150, 'Available'),
        (6, 'R6', 'Pending', 1, 'Seminar Hall', 150, 'Available'),
        (7, 'R7', 'Restricted', 2, 'Seminar Hall', 150, 'Available'),
        (8, 'R8', 'Library Reading', 3, 'Reading Room', 0, 'Available'),
        (9, 'R9', 'Library Seminar', 3, 'Seminar Hall', 100, 'Available'),
        (10, 'R10', 'Library Store', 3, 'Store', 0, 'Maintenance');
      INSERT INTO equipment (equipment_id, room_id, type, name) VALUES ('EQ1', 1, 'AV', 'Test Projector');
      INSERT INTO personnel_designations (id, designation_name, status) VALUES (100, 'Chancellor', 'Active');
      INSERT INTO officials (id, official_code, full_name, status) VALUES (100, 'CH1', 'Test Chancellor', 'Active');
      INSERT INTO official_responsibility_assignments (official_id, designation_id, assignment_kind, scope_type, status, effective_from, effective_to) VALUES (100, 100, 'Leadership', 'University', 'Active', '2020-01-01', '2035-12-31');
      INSERT INTO space_assignments (official_id, assignee_type, scope_type, building_id, status, start_date, end_date, exclusive_to_chancellor) VALUES
        (100, 'Official', 'Building', 2, 'Active', '2035-01-01', '2035-12-31', 1),
        (100, 'Official', 'Building', 1, 'Active', '2035-01-01', '2035-12-31', 0);
      INSERT INTO schedules (schedule_id, room_id, day_of_week, start_time, end_time, course_name) VALUES ('S1', 2, '${weekday}', '09:00', '10:00', 'Class');
      INSERT INTO bookings (id, request_id, faculty_name, department_id, event_name, room_id, room_type, date, start_time, end_time, status) VALUES
        (1, 'B1', 'Test', 1, 'Approved event', 3, 'Seminar Hall', '${date}', '09:00', '10:00', 'Approved'),
        (2, 'B2', 'Test', 1, 'Pending event', 6, 'Seminar Hall', '${date}', '09:00', '10:00', 'Pending'),
        (3, 'B3', 'Test', 1, 'Existing request', 7, 'Seminar Hall', '${date}', '09:00', '10:00', 'Pending'),
        (4, 'B4', 'Test', 1, 'Existing library request', 9, 'Seminar Hall', '${date}', '09:00', '10:00', 'Pending');
      INSERT INTO temporary_room_allocations (booking_id, room_id, temporary_department_id, approved_date, start_time, end_time, status) VALUES (100, 5, 1, '${date}', '09:00', '10:00', 'Upcoming');
    `);
    db.close();
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@smartcampus.ai', password: 'admin123' }) });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const headers = { Authorization: `Bearer ${token}` };
    const locationsResponse = await fetch(`${base}/api/room-locations`, { headers });
    assert.equal(locationsResponse.status, 200);
    const locations = await locationsResponse.json();
    assert.equal(locations.campuses.find(item => item.id === 1).name, 'Test Campus');
    assert.equal(locations.buildings.find(item => item.id === 1).campus_id, 1);
    assert.equal(locations.blocks.find(item => item.id === 1).building_id, 1);
    assert.equal(locations.floors.find(item => item.id === 1).block_id, 1);
    for (const query of ['campus_id=1', 'building_id=1', 'block_id=1', 'floor_id=1']) {
      const filtered = await (await fetch(`${base}/api/rooms?paginate=1&${query}`, { headers })).json();
      assert.deepEqual(filtered.items.map(item => item.id).sort((a, b) => a - b), query === 'campus_id=1' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [1, 2, 3, 4, 5, 6]);
    }
    const listedRooms = await (await fetch(`${base}/api/rooms`, { headers })).json();
    const editedRoom = { ...listedRooms.find(room => room.id === 1), room_name: 'Updated seminar room', room_aliases: 'S-UPDATED', room_layout: 'Normal', usage_category: 'Academic', is_bookable: 1 };
    const roomUpdate = await fetch(`${base}/api/rooms/1`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(editedRoom) });
    assert.equal(roomUpdate.status, 200, await roomUpdate.text());
    const updatedRooms = await (await fetch(`${base}/api/rooms`, { headers })).json();
    assert.equal(updatedRooms.find(room => room.id === 1).room_name, 'Updated seminar room');
    const response = await fetch(`${base}/api/live-availability?date=${date}&startTime=09:00&endTime=10:00&slotRangeStart=08:00&slotRangeEnd=12:00`, { headers });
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
    assert.equal(rooms.get(7).status, 'Not Bookable');
    assert.equal(rooms.get(7).availableForBooking, false);
    assert.equal(rooms.get(7).exclusivelyAssignedToChancellor, true);
    assert.deepEqual(rooms.get(7).recordedFreeSlots, []);
    for (const id of [8, 9, 10]) {
      assert.equal(rooms.get(id).inventoryOnlyBuilding, true);
      assert.equal(rooms.get(id).status, 'Not Bookable');
      assert.equal(rooms.get(id).availableForBooking, false);
    }
    assert.equal(rooms.get(10).roomManagementStatus, 'Maintenance');
    assert.equal(rooms.get(10).hasRecordedMaintenance, true);
    const disableExclusivity = await fetch(`${base}/api/space_assignments/1`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ exclusive_to_chancellor: 0 }) });
    assert.equal(disableExclusivity.status, 200);
    const whileDisabled = await fetch(`${base}/api/live-availability?date=${date}&startTime=09:00&endTime=10:00`, { headers });
    assert.equal((await whileDisabled.json()).rooms.find(room => room.id === 7).availableForBooking, true);
    const enableExclusivity = await fetch(`${base}/api/space_assignments/1`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ exclusive_to_chancellor: 1 }) });
    assert.equal(enableExclusivity.status, 200);
    const splitSlots = [{ startTime: '08:00', endTime: '09:00' }, { startTime: '10:00', endTime: '12:00' }];
    for (const id of [2, 3, 5]) assert.deepEqual(rooms.get(id).recordedFreeSlots, splitSlots);
    assert.deepEqual(rooms.get(2).recordedBusySlots, [{ startTime: '09:00', endTime: '10:00', type: 'Scheduled class' }]);
    assert.deepEqual(rooms.get(3).recordedBusySlots, [{ startTime: '09:00', endTime: '10:00', type: 'Approved booking' }]);
    assert.deepEqual(rooms.get(5).recordedBusySlots, [{ startTime: '09:00', endTime: '10:00', type: 'Temporary allocation' }]);
    assert.deepEqual(rooms.get(6).recordedBusySlots, []);
    for (const id of [1, 6]) assert.deepEqual(rooms.get(id).recordedFreeSlots, [{ startTime: '08:00', endTime: '12:00' }]);
    assert.deepEqual(rooms.get(4).recordedFreeSlots, []);
    assert.deepEqual(rooms.get(4).recordedBusySlots, [{ startTime: '08:00', endTime: '12:00', type: 'Maintenance' }]);
    assert.match(rooms.get(4).slotsUnavailableReason, /Maintenance/);
    const invalidRange = await fetch(`${base}/api/live-availability?date=${date}&startTime=09:00&endTime=10:00&slotRangeStart=18:00&slotRangeEnd=08:00`, { headers });
    assert.equal(invalidRange.status, 400);
    const vacantResponse = await fetch(`${base}/api/rooms/vacant?date=${date}&time=09:00&duration=1`, { headers });
    assert.equal(vacantResponse.status, 200);
    const vacant = await vacantResponse.json();
    assert.deepEqual(vacant.map(room => room.id).sort(), [1, 6]);
    assert.equal(vacant.find(room => room.id === 6).pending_request_count, 1);
    const submit = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: 'TEST-CONFLICT', event_name: 'Test request', department_id: 1, room_id: 2, date, start_time: '09:00', end_time: '10:00', status: 'Pending' }) });
    assert.equal(submit.status, 400);
    const restrictedSubmit = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: 'TEST-RESTRICTED', event_name: 'Test request', department_id: 1, room_id: 7, date, start_time: '09:00', end_time: '10:00', status: 'Pending' }) });
    assert.equal(restrictedSubmit.status, 400);
    assert.match((await restrictedSubmit.json()).error, /exclusively assigned to the Chancellor/i);
    const librarySubmit = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: 'TEST-LIBRARY', event_name: 'Test request', department_id: 1, room_id: 9, date, start_time: '09:00', end_time: '10:00', status: 'Pending' }) });
    assert.equal(librarySubmit.status, 400);
    assert.match((await librarySubmit.json()).error, /inventory and shared use/i);
    const libraryApproval = await fetch(`${base}/api/bookings/4`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Approved' }) });
    assert.equal(libraryApproval.status, 400);
    assert.match((await libraryApproval.json()).error, /inventory and shared use/i);
    const rejectLibraryRequest = await fetch(`${base}/api/bookings/4`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Rejected' }) });
    assert.equal(rejectLibraryRequest.status, 200);
    const restrictedApproval = await fetch(`${base}/api/bookings/3`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Approved' }) });
    assert.equal(restrictedApproval.status, 400);
    assert.match((await restrictedApproval.json()).error, /exclusively assigned to the Chancellor/i);
    const rejectExisting = await fetch(`${base}/api/bookings/3`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Rejected' }) });
    assert.equal(rejectExisting.status, 200);
    const afterEnd = await fetch(`${base}/api/live-availability?date=2036-01-01&startTime=09:00&endTime=10:00`, { headers });
    assert.equal((await afterEnd.json()).rooms.find(room => room.id === 7).availableForBooking, true);
    const resetLibraryPolicy = await fetch(`${base}/api/buildings/3`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ booking_policy: 'standard' }) });
    assert.equal(resetLibraryPolicy.status, 200);
    const afterReset = await fetch(`${base}/api/live-availability?date=${date}&startTime=09:00&endTime=10:00`, { headers });
    assert.equal((await afterReset.json()).rooms.find(room => room.id === 9).availableForBooking, true);
    const signIn = async email => {
      const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'admin123' }) });
      assert.equal(res.status, 200);
      return { Authorization: `Bearer ${(await res.json()).token}`, 'Content-Type': 'application/json' };
    };
    const hodHeaders = await signIn('hod@example.test');
    const deputyHeaders = await signIn('deputy@example.test');
    const hodRooms = await fetch(`${base}/api/rooms`, { headers: hodHeaders });
    assert.deepEqual(await hodRooms.json(), []);
    const options = await fetch(`${base}/api/booking-filter-options`, { headers: hodHeaders });
    assert.equal(options.status, 200);
    const optionData = await options.json();
    assert.ok(optionData.roomTypes.includes('Seminar Hall'));
    assert.ok(optionData.roomTypes.includes('Auditorium'));
    assert.ok(optionData.roomTypes.includes('Mini Auditorium'));
    assert.ok(optionData.equipment.includes('Test Projector'));
    const requestResponse = await fetch(`${base}/api/bookings`, { method: 'POST', headers: hodHeaders, body: JSON.stringify({ request_id: 'HOD-ADDITIONAL', event_name: 'HOD seminar', department_id: 1, request_type: 'Additional Room', room_type: 'Seminar Hall', date, start_time: '11:00', end_time: '12:00', status: 'Pending', purpose_type: 'Non-Academic' }) });
    assert.equal(requestResponse.status, 200, await requestResponse.clone().text());
    const request = await requestResponse.json();
    assert.equal(request.room_id, null);
    assert.ok(request.required_capacity == null);
    const decide = body => fetch(`${base}/api/bookings/${request.id}`, { method: 'PUT', headers: deputyHeaders, body: JSON.stringify(body) });
    const missingRoom = await decide({ status: 'Approved' });
    assert.equal(missingRoom.status, 400);
    const restrictedRoom = await decide({ room_id: 7 });
    assert.equal(restrictedRoom.status, 400);
    const assignRoom = await decide({ room_id: 1 });
    assert.equal(assignRoom.status, 200, await assignRoom.clone().text());
    const ready = await fetch(`${base}/api/bookings?decision=ready`, { headers: deputyHeaders });
    assert.equal(ready.status, 200);
    assert.ok((await ready.json()).some(item => item.id === request.id));
    const hodApprove = await fetch(`${base}/api/bookings/${request.id}`, { method: 'PUT', headers: hodHeaders, body: JSON.stringify({ status: 'Approved' }) });
    assert.equal(hodApprove.status, 403);
    const faultDb = new Database(dbPath);
    faultDb.exec("CREATE TRIGGER test_allocation_failure BEFORE INSERT ON temporary_room_allocations BEGIN SELECT RAISE(ABORT, 'test allocation failure'); END");
    const failedApproval = await decide({ status: 'Approved' });
    assert.equal(failedApproval.status, 400);
    assert.equal(faultDb.prepare('SELECT status FROM bookings WHERE id = ?').get(request.id).status, 'Pending');
    faultDb.exec('DROP TRIGGER test_allocation_failure');
    faultDb.exec("CREATE TRIGGER test_notification_failure BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT, 'test notification failure'); END");
    faultDb.close();
    const approve = await decide({ status: 'Approved' });
    assert.equal(approve.status, 200, await approve.clone().text());
    assert.match((await approve.json()).warning, /booking was saved/i);
    const confirmDb = new Database(dbPath, { readonly: true });
    assert.deepEqual(confirmDb.prepare('SELECT status FROM bookings WHERE id = ?').get(request.id), { status: 'Approved' });
    assert.equal(confirmDb.prepare('SELECT approved_date FROM temporary_room_allocations WHERE booking_id = ?').get(request.id).approved_date, date);
    confirmDb.close();
    const cleanupDb = new Database(dbPath);
    cleanupDb.exec('DROP TRIGGER test_notification_failure');
    cleanupDb.close();
    const miniPayload = { room_id: 'MINI-1', room_number: 'MINI-1', floor_id: 1, room_type: 'mini-auditorium', capacity: 80, is_bookable: 1, status: 'Available' };
    const noCapacity = await fetch(`${base}/api/rooms`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...miniPayload, capacity: 0 }) });
    assert.equal(noCapacity.status, 400);
    const createMini = await fetch(`${base}/api/rooms`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(miniPayload) });
    assert.equal(createMini.status, 200, await createMini.clone().text());
    const mini = await createMini.json();
    assert.equal(mini.room_type, 'Mini Auditorium');
    assert.equal(mini.capacity, 80);
    const miniAvailability = await fetch(`${base}/api/live-availability?date=${date}&startTime=13:00&endTime=14:00&roomType=Mini%20Auditorium`, { headers });
    assert.equal(miniAvailability.status, 200);
    const miniRooms = (await miniAvailability.json()).rooms;
    assert.deepEqual(miniRooms.map(room => room.id), [mini.id]);
    assert.equal(miniRooms[0].availableForBooking, true);
    const standardAvailability = await fetch(`${base}/api/live-availability?date=${date}&startTime=13:00&endTime=14:00&roomType=Auditorium`, { headers });
    assert.ok(!(await standardAvailability.json()).rooms.some(room => room.id === mini.id));
    const miniRequest = await fetch(`${base}/api/bookings`, { method: 'POST', headers: hodHeaders, body: JSON.stringify({ request_id: 'HOD-MINI', event_name: 'Mini auditorium event', department_id: 1, request_type: 'Additional Room', room_type: 'Mini Auditorium', date, start_time: '13:00', end_time: '14:00', status: 'Pending', purpose_type: 'Non-Academic' }) });
    assert.equal(miniRequest.status, 200, await miniRequest.clone().text());
    assert.equal((await miniRequest.json()).room_type, 'Mini Auditorium');
    const viewDb = new Database(dbPath);
    viewDb.exec(`
      INSERT INTO users (full_name, employee_id, role, email, password) SELECT 'Planning Dean', 'PD1', 'Dean (P&M)', 'planning@example.test', password FROM users WHERE email = 'admin@smartcampus.ai';
      INSERT INTO users (full_name, employee_id, role, email, password) SELECT 'Test Administrator', 'ADM1', 'Administrator', 'administrator@example.test', password FROM users WHERE email = 'admin@smartcampus.ai';
      INSERT INTO users (full_name, employee_id, role, email, password) SELECT 'Test Admin', 'ADM2', 'Admin', 'admin-role@example.test', password FROM users WHERE email = 'admin@smartcampus.ai';
      INSERT INTO users (full_name, employee_id, role, email, password, school) SELECT 'School Dean', 'SD1', 'Dean', 'dean@example.test', password, 'Test School' FROM users WHERE email = 'admin@smartcampus.ai';
      INSERT INTO rooms (id, room_id, room_number, floor_id, room_type, capacity, status) VALUES
        (30, 'R30', 'Test Classroom', 1, 'Classroom', 80, 'Available'),
        (31, 'R31', 'Test Smart Classroom', 1, 'Smart Classroom', 80, 'Available'),
        (32, 'R32', 'Test Seminar', 1, 'Seminar Hall', 80, 'Available'),
        (33, 'R33', 'Test Auditorium', 1, 'Auditorium', 80, 'Available'),
        (34, 'R34', 'Test Mini Auditorium', 1, 'Mini Auditorium', 80, 'Available'),
        (35, 'R35', 'Test Booked Hall', 1, 'Seminar Hall', 80, 'Available'),
        (36, 'R36', 'Second Classroom', 1, 'Classroom', 80, 'Available'),
        (37, 'R37', 'Small Classroom', 1, 'Classroom', 40, 'Available'),
        (40, 'R40', 'Shared Seminar', 1, 'Seminar Hall', 80, 'Available'),
        (41, 'R41', 'Shared Auditorium', 1, 'Auditorium', 80, 'Available'),
        (42, 'R42', 'Shared Mini Auditorium', 1, 'Mini Auditorium', 80, 'Available');
      INSERT INTO department_allocations (school_id, department_id, room_id) VALUES
        (1, 1, 30), (1, 1, 31), (1, 1, 32), (1, 1, 33), (1, 1, 34), (1, 1, 35);
      INSERT INTO bookings (request_id, faculty_name, department_id, event_name, room_id, room_type, date, start_time, end_time, status)
        VALUES ('VIEW-BOOKED', 'Test', 1, 'Occupied hall', 35, 'Seminar Hall', '${date}', '15:00', '16:00', 'Approved');
    `);
    viewDb.close();
    const viewQuery = `date=${date}&startTime=15:00&endTime=16:00`;
    const getView = async (auth, suffix = '') => {
      const response = await fetch(`${base}/api/live-availability/view?${viewQuery}${suffix}`, { headers: auth });
      assert.equal(response.status, 200, await response.clone().text());
      return response.json();
    };
    for (const roleHeaders of [headers, await signIn('administrator@example.test'), await signIn('admin-role@example.test'), await signIn('planning@example.test'), deputyHeaders]) {
      const unrestricted = await getView(roleHeaders);
      for (const id of [30, 31, 32, 33, 34, 35]) assert.ok(unrestricted.rooms.some(room => room.id === id));
      assert.ok((await getView(roleHeaders, '&roomType=Classroom')).rooms.some(room => room.id === 30));
      assert.ok((await getView(roleHeaders, '&roomType=Smart%20Classroom')).rooms.some(room => room.id === 31));
    }
    for (const roleHeaders of [hodHeaders, await signIn('dean@example.test')]) {
      const scoped = await getView(roleHeaders);
      for (const id of [32, 33, 34, 40, 41, 42]) assert.ok(scoped.rooms.some(room => room.id === id));
      for (const id of [30, 31]) assert.ok(!scoped.rooms.some(room => room.id === id));
      assert.ok(scoped.rooms.some(room => room.id === 35 && !room.availableForBooking));
      assert.ok(scoped.rooms.every(room => room.directlyBookable && ['Seminar Hall', 'Auditorium', 'Mini Auditorium'].includes(room.roomType)));
      assert.equal(scoped.summary.totalRooms, scoped.rooms.length);
      assert.equal(scoped.summary.available + scoped.summary.bestSuitable, scoped.rooms.filter(room => room.availableForBooking).length);
      const dynamic = (await getView(roleHeaders, '&slotRangeStart=14:00&slotRangeEnd=17:00')).rooms.find(room => room.id === 35);
      assert.deepEqual(dynamic.recordedFreeSlots, [{ startTime: '14:00', endTime: '15:00' }, { startTime: '16:00', endTime: '17:00' }]);
      assert.deepEqual(dynamic.recordedBusySlots, [{ startTime: '15:00', endTime: '16:00', type: 'Approved booking' }]);
      assert.doesNotMatch(JSON.stringify(dynamic), /Occupied hall|Test Booking/);
      assert.ok(scoped.recommendedRooms.every(room => scoped.rooms.some(item => item.id === room.id)));
      assert.equal((await getView(roleHeaders, '&roomType=Classroom')).rooms.length, 0);
    }
    const explicitlyFiltered = await getView(hodHeaders, '&departmentId=1');
    assert.ok(!explicitlyFiltered.rooms.some(room => room.id === 40));
    const mappedCheck = await (await fetch(`${base}/api/live-availability?${viewQuery}`, { headers: hodHeaders })).json();
    assert.ok(!mappedCheck.rooms.some(room => room.id === 40));
    const sharedRequest = await fetch(`${base}/api/bookings`, { method: 'POST', headers: hodHeaders, body: JSON.stringify({ request_id: 'SHARED-HALL-REQUEST', event_name: 'Shared hall booking', department_id: 1, room_id: 40, room_type: 'Seminar Hall', date, start_time: '15:00', end_time: '16:00', purpose_type: 'Non-Academic', status: 'Pending' }) });
    assert.equal(sharedRequest.status, 200, await sharedRequest.clone().text());
    const sharedBooking = await sharedRequest.json();
    assert.equal(sharedBooking.status, 'Pending');
    assert.equal(sharedBooking.department_id, 1);
    const bookingCheck = await (await fetch(`${base}/api/live-availability?${viewQuery}`, { headers })).json();
    assert.ok(bookingCheck.rooms.some(room => room.id === 30));
    const multiPayload = { request_token: 'd9621cc0-d211-4bfa-9117-2419e66fb126', event_name: 'Multi-room event', department_id: 1, dates: [date], start_time: '15:00', end_time: '16:00', purpose_type: 'Non-Academic', requirements: [{ room_type: 'Classroom', quantity: 2, required_capacity: 60 }, { room_type: 'Seminar Hall', quantity: 1, required_capacity: 70 }] };
    const submitMulti = () => fetch(`${base}/api/additional-room-requests`, { method: 'POST', headers: hodHeaders, body: JSON.stringify(multiPayload) });
    const failDb = new Database(dbPath);
    failDb.exec("CREATE TRIGGER fail_multi_request BEFORE INSERT ON bookings WHEN NEW.multi_request_id IS NOT NULL AND NEW.room_type = 'Seminar Hall' BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
    failDb.close();
    assert.equal((await submitMulti()).status, 400);
    const verifyDb = new Database(dbPath);
    assert.equal(verifyDb.prepare("SELECT COUNT(*) AS count FROM bookings WHERE multi_request_id IS NOT NULL").get().count, 0);
    verifyDb.exec('DROP TRIGGER fail_multi_request');
    verifyDb.close();
    const submitted = await submitMulti();
    assert.equal(submitted.status, 200, await submitted.clone().text());
    const multi = await submitted.json();
    assert.equal(multi.items.length, 3);
    assert.deepEqual((await (await submitMulti()).json()).items.map(item => item.id), multi.items.map(item => item.id));
    assert.ok(multi.items.every(item => item.status === 'Pending' && item.request_group_id == null && item.multi_request_id === multi.multi_request_id));
    const [firstClass, secondClass, hall] = multi.items;
    const putItem = (item, body) => fetch(`${base}/api/bookings/${item.id}`, { method: 'PUT', headers: deputyHeaders, body: JSON.stringify(body) });
    assert.equal((await fetch(`${base}/api/bookings/${firstClass.id}`, { method: 'PUT', headers: hodHeaders, body: JSON.stringify({ room_id: 30 }) })).status, 403);
    assert.equal((await putItem(firstClass, { room_id: 33 })).status, 400);
    assert.equal((await putItem(firstClass, { room_id: 37 })).status, 400);
    assert.equal((await putItem(firstClass, { room_id: 30, room_type: 'Classroom' })).status, 200);
    assert.equal((await putItem(secondClass, { room_id: 30, room_type: 'Classroom' })).status, 400);
    assert.equal((await putItem(firstClass, { status: 'Approved' })).status, 200);
    assert.equal((await putItem(secondClass, { room_id: 36, room_type: 'Classroom' })).status, 200);
    const changedRoomDb = new Database(dbPath);
    changedRoomDb.prepare('UPDATE rooms SET capacity = 40 WHERE id = 36').run();
    assert.equal((await putItem(secondClass, { status: 'Approved' })).status, 400);
    changedRoomDb.prepare('UPDATE rooms SET capacity = 80 WHERE id = 36').run();
    changedRoomDb.close();
    assert.equal((await putItem(secondClass, { status: 'Approved' })).status, 200);
    const multiRows = (await (await fetch(`${base}/api/bookings`, { headers: deputyHeaders })).json()).filter(item => item.multi_request_id === multi.multi_request_id);
    assert.equal(multiRows.filter(item => item.status === 'Approved').length, 2);
    assert.equal(multiRows.find(item => item.id === hall.id).status, 'Pending');
    const concurrentPayload = { ...multiPayload, request_token: 'cc7a1cc0-d211-4bfa-9117-2419e66fb126', start_time: '17:00', end_time: '18:00', requirements: [{ room_type: 'Classroom', quantity: 2, required_capacity: 60 }] };
    const concurrentResponse = await fetch(`${base}/api/additional-room-requests`, { method: 'POST', headers: hodHeaders, body: JSON.stringify(concurrentPayload) });
    assert.equal(concurrentResponse.status, 200, await concurrentResponse.clone().text());
    const concurrentItems = (await concurrentResponse.json()).items;
    const attempts = await Promise.all(concurrentItems.map(item => putItem(item, { room_id: 30, room_type: 'Classroom' })));
    assert.deepEqual(attempts.map(result => result.status).sort(), [200, 400]);
  } finally {
    child.kill();
    await new Promise(resolve => child.exitCode != null ? resolve() : child.once('exit', resolve));
    if (path.dirname(testDir) === tmpdir() && path.basename(testDir).startsWith('campus-availability-test-')) rmSync(testDir, { recursive: true, force: true });
  }
});
