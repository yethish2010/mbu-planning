const base = 'http://localhost:3001';
let cookie = '';
const call = async (url, options = {}) => {
  const response = await fetch(`${base}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(options.headers || {}) },
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const data = await response.json();
  if (!response.ok) throw new Error(`${url}: ${data.error || response.status}`);
  return data;
};
const login = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@smartcampus.ai', password: 'admin123' }) });
const post = (table, payload) => call(`/api/${table}`, { method: 'POST', body: JSON.stringify(payload) });
const campus = await post('campuses', { campus_id: 'DEMO-CAMPUS', name: 'Example Campus', location: 'Demo City', description: 'Illustrative training record - not a live campus.' });
const building = await post('buildings', { building_id: 'DEMO-A', campus_id: campus.id, name: 'Academic Block A', structure_type: 'direct', planned_block_count: 1, planned_floor_count: 2, first_floor_number: 0, description: 'Example building.' });
const block = await post('blocks', { block_id: 'DEMO-A1', building_id: building.id, name: 'Block A', planned_floor_count: 2, first_floor_number: 0, description: 'Example block.' });
const floor = await post('floors', { floor_id: 'DEMO-A1-G', block_id: block.id, floor_number: 0, description: 'Ground floor - example.' });
const room = await post('rooms', { room_id: 'DEMO-A101', room_number: 'A-101', room_name: 'Example Smart Classroom', floor_id: floor.id, room_layout: 'Normal', usage_category: 'Teaching', is_bookable: 1, room_type: 'Smart Classroom', capacity: 60, accessibility: 'Accessible', status: 'Available' });
const school = await post('schools', { school_id: 'DEMO-SOE', name: 'School of Engineering - Example', type: 'Academic', description: 'Illustrative school.' });
const department = await post('departments', { department_id: 'DEMO-CSE', name: 'Computer Science - Example', school_id: school.id, type: 'Academic', description: 'Illustrative department.' });
await post('faculties', { faculty_code: 'DEMO-F001', full_name: 'Dr. Example Kumar', display_name: 'Dr. Example Kumar', employee_id: 'DEMO-EMP-001', designation: 'Associate Professor', faculty_status: 'Active', school: school.name, department: department.name, official_email: 'example.faculty@demo.invalid', phone_number: '0000000000', office_room_cabin: 'A-101', profile_summary: 'Illustrative faculty profile used only in the user-manual capture environment.' });
await post('equipment', { equipment_id: 'DEMO-EQ-001', room_id: room.id, name: 'Interactive Display', category: 'AV', quantity: 1, status: 'Working', notes: 'Example equipment record.' });
console.log(JSON.stringify({ login: login.user?.role, campus: campus.id, building: building.id, room: room.id, department: department.id }));
