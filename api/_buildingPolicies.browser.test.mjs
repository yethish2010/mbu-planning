import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import express from 'express';
import Database from 'better-sqlite3';

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer(); s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const port = s.address().port; s.close(() => resolve(port)); });
});
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const stop = async child => {
  if (!child || child.exitCode != null) return;
  child.kill();
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(5000)]);
};

test('browser: configure buildings and inspect live and vacant rooms', { timeout: 180000 }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'campus-browser-test-'));
  const dbPath = path.join(dir, 'test.sqlite');
  const port = await freePort(), backendPort = await freePort(), debugPort = await freePort();
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], { cwd: process.cwd(), windowsHide: true, env: { ...process.env, NODE_ENV: 'production', DATABASE_PROVIDER: 'sqlite', DATABASE_URL: '', DATABASE_PATH: dbPath, DATABASE_RESET: 'false', PORT: String(backendPort), JWT_SECRET: 'isolated-browser-test' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverOutput = ''; server.stdout.on('data', b => { serverOutput += b; }); server.stderr.on('data', b => { serverOutput += b; });
  let chrome, ws, closeBrowser, frontendServer;
  try {
    const deadline = Date.now() + 90000;
    while (!serverOutput.includes(`Server running on http://localhost:${backendPort}`)) {
      if (server.exitCode != null || Date.now() > deadline) throw new Error(`Isolated server startup failed: ${serverOutput.slice(-2000)}`);
      await delay(250);
    }
    const db = new Database(dbPath);
    db.exec(`
      INSERT INTO campuses (id,campus_id,name) VALUES (1,'C1','Test Campus');
      INSERT INTO buildings (id,building_id,campus_id,name,description) VALUES (1,'B1',1,'Test Library','Test library'),(2,'B2',1,'Chancellor Test Building','Test building'),(3,'B3',1,'General Test Building','Test building');
      INSERT INTO blocks (id,block_id,building_id,name) VALUES (1,'BL1',1,'Main Block'),(2,'BL2',2,'Main Block'),(3,'BL3',3,'Main Block');
      INSERT INTO floors (id,floor_id,block_id,floor_number) VALUES (1,'F1',1,0),(2,'F2',2,0),(3,'F3',3,0);
      INSERT INTO rooms (id,room_id,room_number,floor_id,room_type,capacity,status) VALUES (1,'R1','LIB-READ',1,'Reading Room',0,'Available'),(2,'R2','LIB-HALL',1,'Seminar Hall',100,'Available'),(3,'R3','CH-ROOM',2,'Seminar Hall',100,'Available'),(4,'R4','GEN-ROOM',3,'Seminar Hall',100,'Available'),(5,'R5','GEN-AUD',3,'Auditorium',200,'Available'),(6,'R6','GEN-MINI',3,'Mini Auditorium',80,'Available'),(7,'R7','GEN-CLASS',3,'Classroom',60,'Available'),(8,'R8','GEN-MAINT',3,'Seminar Hall',80,'Maintenance'),(9,'R9','GEN-FULL',3,'Seminar Hall',80,'Available');
      INSERT INTO schools (id,school_id,name) VALUES (1,'S1','Test School');
      INSERT INTO departments (id,department_id,name,school_id) VALUES (1,'D1','Test Department',1);
      INSERT INTO users (full_name,employee_id,role,email,password,school,department) SELECT 'Test HOD','HOD1','HOD','hod-test@example.test',password,'Test School','Test Department' FROM users WHERE email='admin@smartcampus.ai';
      INSERT INTO users (full_name,employee_id,role,email,password) SELECT 'Test Planning Dean','PD1','Dean (P&M)','planning-test@example.test',password FROM users WHERE email='admin@smartcampus.ai';
      INSERT INTO users (full_name,employee_id,role,email,password) SELECT 'Test Vice Chancellor','VC1','Vice Chancellor','executive-test@example.test',password FROM users WHERE email='admin@smartcampus.ai';
      INSERT INTO personnel_designations (id,designation_name,status) VALUES (100,'Chancellor','Active');
      INSERT INTO officials (id,official_code,full_name,status) VALUES (100,'CH1','Test Chancellor','Active');
      INSERT INTO official_responsibility_assignments (official_id,designation_id,assignment_kind,scope_type,status) VALUES (100,100,'Leadership','University','Active');
      INSERT INTO space_assignments (id,official_id,assignee_type,scope_type,building_id,status,exclusive_to_chancellor) VALUES (1,100,'Official','Building',2,'Active',0);
      INSERT INTO bookings (request_id,faculty_name,department_id,event_name,room_id,room_type,date,start_time,end_time,status) VALUES ('BOOK1','Test',1,'Test Booking',4,'Seminar Hall','2035-01-01','09:00','10:00','Approved');
      INSERT INTO bookings (request_id,faculty_name,department_id,event_name,room_id,room_type,date,start_time,end_time,status) VALUES ('PENDING1','Test',1,'Pending Booking',4,'Seminar Hall','2035-01-01','09:00','10:00','Pending');
      INSERT INTO bookings (request_id,faculty_name,department_id,event_name,room_id,room_type,date,start_time,end_time,status) VALUES ('FULL1','Test',1,'Full Day',9,'Seminar Hall','2035-01-01','08:00','17:00','Approved');
      INSERT INTO bookings (request_id,faculty_name,department_id,event_name,room_id,room_type,request_type,request_group_id,date,start_time,end_time,status) VALUES
        ('TYPE-A','Test',1,'Assigned type test',4,'Auditorium','Department Room',NULL,'2035-01-02','11:00','12:00','Pending'),
        ('TYPE-B','Test',1,'Requested type test',NULL,'Mini Auditorium','Additional Room',NULL,'2035-01-02','11:00','12:00','Pending'),
        ('TYPE-C','Test',1,'Unspecified type test',NULL,NULL,'Additional Room',NULL,'2035-01-02','11:00','12:00','Pending'),
        ('TYPE-D','Test',1,'Grouped type test',4,'Seminar Hall','Department Room','TYPE-GROUP','2035-01-02','11:00','12:00','Pending'),
        ('TYPE-E','Test',1,'Grouped type test',5,'Auditorium','Department Room','TYPE-GROUP','2035-01-03','11:00','12:00','Pending');
    `); db.close();
    const frontend = express();
    let failRoomList = false;
    frontend.use('/api', (req, res) => {
      if (failRoomList && req.path === '/rooms') return res.status(500).json({ error: 'Simulated room list failure' });
      const proxy = http.request({ hostname: '127.0.0.1', port: backendPort, path: req.originalUrl, method: req.method, headers: req.headers }, response => { res.writeHead(response.statusCode || 500, response.headers); response.pipe(res); });
      proxy.on('error', error => res.status(502).end(error.message)); req.pipe(proxy);
    });
    frontend.use(express.static(path.resolve('dist')));
    frontend.get('*', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
    frontendServer = await new Promise(resolve => { const s = frontend.listen(port, '127.0.0.1', () => resolve(s)); });
    const browserPath = process.env.TEST_CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    chrome = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${path.join(dir, 'profile')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
    const debugBase = `http://127.0.0.1:${debugPort}`;
    let target;
    for (let i = 0; i < 150; i++) {
      try { const response = await fetch(`${debugBase}/json/new?${encodeURIComponent(`http://127.0.0.1:${port}/login`)}`, { method: 'PUT' }); if (response.ok) { target = await response.json(); break; } } catch {}
      await delay(200);
    }
    if (!target) throw new Error('Headless Chrome did not start.');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0; const pending = new Map();
    ws.onmessage = event => { const msg = JSON.parse(event.data); if (msg.id && pending.has(msg.id)) { const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id); msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result); } };
    const cdp = (method, params = {}) => new Promise((resolve, reject) => { const next = ++id; pending.set(next, { resolve, reject }); ws.send(JSON.stringify({ id: next, method, params })); });
    closeBrowser = () => Promise.race([cdp('Browser.close').catch(() => {}), delay(2000)]);
    const evaluate = async expression => { const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.text); return result.result.value; };
    const waitFor = async expression => { for (let i = 0; i < 240; i++) { try { if (await evaluate(expression)) return; } catch {} await delay(250); } const state = await evaluate("({url:location.href,text:document.body?.innerText?.slice(0,1500),html:document.documentElement.outerHTML.slice(0,1000)})").catch(() => null); throw new Error(`Timed out waiting for: ${expression}; page=${JSON.stringify(state)}; server=${serverOutput.slice(-1500)}`); };
    const navigate = async route => { await cdp('Page.navigate', { url: `http://127.0.0.1:${port}${route}` }); await waitFor("document.querySelector('#root')?.innerText.length > 30"); };
    const clickText = text => evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === ${JSON.stringify(text)}); if (!b) throw Error('Button missing'); b.click(); return true; })()`);
    await cdp('Page.enable'); await cdp('Runtime.enable');
    await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/login` });
    await waitFor("!!document.querySelector('input[type=email]')");
    await waitFor("document.body.innerText.includes('Your session expired')");
    await evaluate("document.querySelector('input[type=email]').focus()"); await cdp('Input.insertText', { text: 'admin@smartcampus.ai' });
    await evaluate("document.querySelector('input[type=password]').focus()"); await cdp('Input.insertText', { text: 'admin123' });
    assert.equal(await evaluate("document.querySelector('input[type=email]').value"), 'admin@smartcampus.ai');
    assert.equal(await evaluate("document.querySelector('input[type=password]').value"), 'admin123');
    await clickText('Login'); await waitFor("location.pathname === '/' && document.body.innerText.includes('Dashboard')");
    await navigate('/bookings'); await waitFor("[...document.querySelectorAll('tr')].some(row => row.innerText.includes('Assigned type test'))");
    const bookingHeaders = await evaluate("[...document.querySelectorAll('table')].find(t=>t.innerText.includes('Assigned type test')).querySelectorAll('th') && [...[...document.querySelectorAll('table')].find(t=>t.innerText.includes('Assigned type test')).querySelectorAll('th')].map(th=>th.innerText.trim())");
    assert.deepEqual(bookingHeaders, ['EVENT', 'ROOM', 'ROOM TYPE', 'DATE & TIME', 'STATUS', 'ACTIONS']);
    for (const [event, expected] of [['Assigned type test','Seminar Hall'], ['Requested type test','Mini Auditorium (requested)'], ['Unspecified type test','Not specified'], ['Grouped type test','Seminar Hall, Auditorium']]) {
      const actual = await evaluate(`([...document.querySelectorAll('tr')].find(row=>row.innerText.includes(${JSON.stringify(event)})))?.cells[2]?.innerText.trim()`);
      assert.equal(actual, expected, event);
    }
    await navigate('/buildings'); await waitFor("[...document.querySelectorAll('tr')].some(x => x.innerText.includes('Test Library'))");
    const row = "[...document.querySelectorAll('tr')].find(x => x.innerText.includes('Test Library'))";
    assert.match(await evaluate(`${row}.innerText`), /Test Library/);
    await waitFor(`${row}.cells[4]?.innerText.trim() === '1' && ${row}.cells[5]?.innerText.trim() === '2'`);
    await evaluate(`${row}.querySelector('button').click()`);
    await waitFor("!!document.querySelector('[role=dialog] select option[value=inventory_only]')");
    await evaluate("(() => { const s = document.querySelector('[role=dialog] select:has(option[value=inventory_only])'); s.value='inventory_only'; s.dispatchEvent(new Event('change',{bubbles:true})); })()");
    await evaluate("document.querySelector('[role=dialog] form').requestSubmit()");
    await waitFor(`${row}.innerText.includes('Inventory / shared use')`);
    assert.match(await evaluate(`${row}.innerText`), /Inventory \/ shared use/);
    await navigate('/space-assignments'); await waitFor("[...document.querySelectorAll('tr')].some(x => x.innerText.includes('Chancellor Test Building'))");
    await evaluate("[...document.querySelectorAll('tr')].find(x => x.innerText.includes('Chancellor Test Building')).querySelector('button').click()");
    await waitFor("[...document.querySelectorAll('[role=dialog] select')].some(s => [...s.options].some(o => o.textContent.includes('exclusively for Chancellor'))) ");
    await evaluate("(() => { const s=[...document.querySelectorAll('[role=dialog] select')].find(s=>[...s.options].some(o=>o.textContent.includes('exclusively for Chancellor'))); s.value='1'; s.dispatchEvent(new Event('change',{bubbles:true})); })()");
    await evaluate("document.querySelector('[role=dialog] form').requestSubmit()");
    await waitFor("!document.querySelector('[role=dialog]')");
    await navigate('/live-availability'); await waitFor("document.body.innerText.includes('Room GEN-ROOM') && document.body.innerText.includes('Room LIB-HALL') && document.body.innerText.includes('Room CH-ROOM')");
    assert.equal(await evaluate("document.body.innerText.includes('Recommended Booking Options')"), false);
    const liveTypeSelect = "[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==='Room Type').parentElement.querySelector('select')";
    assert.deepEqual(await evaluate(`[...${liveTypeSelect}.options].map(option => option.value)`), ['', 'Classroom', 'Smart Classroom', 'Lab', 'Seminar Hall', 'Auditorium', 'Mini Auditorium', 'Meeting Room', 'Other']);
    await clickText('Logout'); await waitFor("!!document.querySelector('input[type=email]')");
    await evaluate("document.querySelector('input[type=email]').focus()"); await cdp('Input.insertText', { text: 'planning-test@example.test' });
    await evaluate("document.querySelector('input[type=password]').focus()"); await cdp('Input.insertText', { text: 'admin123' });
    await clickText('Login'); await waitFor("location.pathname === '/' && document.body.innerText.includes('Dashboard')");
    await navigate('/live-availability'); await waitFor("document.body.innerText.includes('Room LIB-HALL')");
    assert.equal(await evaluate("document.body.innerText.includes('Recommended Booking Options')"), false);
    assert.match(await evaluate('document.body.innerText'), /Inventory \/ shared-use building — not bookable/);
    assert.match(await evaluate('document.body.innerText'), /Exclusively assigned to the Chancellor — not bookable/);
    const dateInput = "document.querySelector('input[type=date]')";
    await evaluate(`(() => { const e=${dateInput}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'2035-01-01'); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); })()`);
    await evaluate("(() => { for (const [label,value] of [['Start Time','09:00'],['End Time','10:00']]) { const input=[...document.querySelectorAll('label')].find(x=>x.textContent.trim()===label).parentElement.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); } })()");
    await clickText('Check Live Availability'); await waitFor("document.body.innerText.includes('Room GEN-ROOM') && !document.body.innerText.includes('Filters changed; recheck')");
    const card = "[...document.querySelectorAll('h5')].find(x=>x.innerText.includes('GEN-ROOM')).parentElement.parentElement.parentElement";
    await waitFor(`!!([...document.querySelectorAll('h5')].find(x=>x.innerText.includes('GEN-ROOM'))?.parentElement?.parentElement?.parentElement?.querySelector('button'))`);
    await evaluate(`${card}.querySelector('button').click()`);
    await waitFor(`${card}.innerText.includes('No recorded conflicts') || ${card}.innerText.includes('Booked / occupied slots')`);
    await evaluate(`(() => { const b=[...${card}.querySelectorAll('button')].find(x=>x.textContent.trim()==='Booked / occupied slots'); b.click(); })()`);
    await waitFor(`${card}.innerText.includes('09:00 - 10:00') && ${card}.innerText.includes('Approved booking')`);
    assert.match(await evaluate(`${card}.innerText`), /Booked \/ occupied slots - 01-01-2035/);
    assert.match(await evaluate(`${card}.innerText`), /pending request\(s\) overlap the selected time; pending requests do not reserve the room/);
    assert.equal(await evaluate(`([...${card}.querySelectorAll('button')].some(b=>b.innerText.includes('09:00 - 10:00')))`), false);
    await evaluate(`(() => { const b=[...${card}.querySelectorAll('button')].find(x=>x.textContent.trim()==='Available slots'); b.click(); })()`);
    await waitFor(`${card}.innerText.includes('08:00 - 09:00')`);
    assert.match(await evaluate(`${card}.innerText`), /Available slots - 01-01-2035/);
    assert.match(await evaluate(`${card}.innerText`), /physical occupancy is not verified/);
    await evaluate(`(() => { const b=[...${card}.querySelectorAll('button')].find(x=>x.textContent.trim()==='08:00 - 09:00'); if (!b || b.disabled) throw Error('Available interval not selectable'); b.click(); })()`);
    await waitFor("document.body.innerText.includes('Book Room GEN-ROOM')");
    await clickText('Cancel');
    await clickText('Check Live Availability'); await waitFor("document.body.innerText.includes('Room GEN-AUD') && !document.body.innerText.includes('Filters changed; recheck')");
    const freeCard = "[...document.querySelectorAll('h5')].find(x=>x.innerText.includes('GEN-AUD')).parentElement.parentElement.parentElement";
    await evaluate(`([...${freeCard}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Booked / occupied slots')).click()`);
    await waitFor(`${freeCard}.innerText.includes('No booked or occupied slots in the displayed range.')`);
    const fullCard = "[...document.querySelectorAll('h5')].find(x=>x.innerText.includes('GEN-FULL')).parentElement.parentElement.parentElement";
    await evaluate(`([...${fullCard}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Available slots')).click()`);
    await waitFor(`${fullCard}.innerText.includes('No available slots in the displayed range.')`);
    assert.equal(await evaluate(`([...${fullCard}.querySelectorAll('button')].some(b=>b.textContent.trim()==='Book'))`), false);
    const restrictedCard = "[...document.querySelectorAll('h5')].find(x=>x.innerText.includes('CH-ROOM')).parentElement.parentElement.parentElement";
    await evaluate(`([...${restrictedCard}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Available slots')).click()`);
    await waitFor(`${restrictedCard}.innerText.includes('Exclusively assigned to the Chancellor; not bookable.')`);
    assert.equal(await evaluate(`([...${restrictedCard}.querySelectorAll('button')].some(b=>b.textContent.trim()==='Book'))`), false);
    const maintenanceCard = "[...document.querySelectorAll('h5')].find(x=>x.innerText.includes('GEN-MAINT')).parentElement.parentElement.parentElement";
    await evaluate(`([...${maintenanceCard}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Available slots')).click()`);
    await waitFor(`${maintenanceCard}.innerText.includes('Maintenance prevents availability until cleared.')`);
    assert.equal(await evaluate(`([...${maintenanceCard}.querySelectorAll('button')].some(b=>b.textContent.trim()==='Book'))`), false);
    await navigate('/vacant-rooms'); await waitFor("document.body.innerText.includes('Room GEN-ROOM') && document.body.innerText.includes('Last checked:')");
    assert.equal(await evaluate("document.body.innerText.includes('Best-Fit Vacant Rooms')"), true);
    assert.equal(await evaluate("document.body.innerText.includes('Room LIB-HALL')"), false);
    assert.equal(await evaluate("document.body.innerText.includes('Room CH-ROOM')"), false);
    await clickText('Logout');
    await waitFor("!!document.querySelector('input[type=email]')");
    await evaluate("document.querySelector('input[type=email]').focus()"); await cdp('Input.insertText', { text: 'hod-test@example.test' });
    await evaluate("document.querySelector('input[type=password]').focus()"); await cdp('Input.insertText', { text: 'admin123' });
    await clickText('Login'); await waitFor("location.pathname === '/' && document.body.innerText.includes('Dashboard')");
    failRoomList = true;
    await navigate('/live-availability'); await waitFor("document.body.innerText.includes('Room GEN-ROOM')");
    assert.equal(await evaluate("document.body.innerText.includes('Unable to check module dependencies')"), false);
    assert.deepEqual(await evaluate(`[...${liveTypeSelect}.options].map(option => option.value)`), ['', 'Seminar Hall', 'Auditorium', 'Mini Auditorium']);
    assert.equal(await evaluate("document.body.innerText.includes('Recommended Booking Options')"), false);
    const liveDepartmentSelect = "[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==='Department').parentElement.querySelector('select')";
    assert.equal(await evaluate(`${liveDepartmentSelect}.value`), '');
    await evaluate(`(() => { const e=${dateInput}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'2035-01-01'); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); })()`);
    await evaluate("(() => { for (const [label,value] of [['Start Time','11:00'],['End Time','12:00']]) { const input=[...document.querySelectorAll('label')].find(x=>x.textContent.trim()===label).parentElement.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); } })()");
    await clickText('Check Live Availability'); await waitFor("document.body.innerText.includes('Room GEN-ROOM') && !document.body.innerText.includes('Filters changed; recheck')");
    for (const [room, type, capacity] of [['GEN-ROOM', 'Seminar Hall', '100'], ['GEN-AUD', 'Auditorium', '200'], ['GEN-MINI', 'Mini Auditorium', '80']]) {
      const roomCard = `[...document.querySelectorAll('h5')].find(x=>x.textContent.trim()===${JSON.stringify('Room ' + room)}).parentElement.parentElement.parentElement`;
      await waitFor(`!!([...document.querySelectorAll('h5')].find(x=>x.textContent.trim()===${JSON.stringify('Room ' + room)}))`);
      const details = await evaluate(`({ text: ${roomCard}.innerText, buttons: [...${roomCard}.querySelectorAll('button')].map(b=>b.textContent.trim()) })`);
      for (const text of [`Type: ${type}`, `Capacity: ${capacity}`, 'General Test Building', 'Department Allocation:', 'Current Status:', 'Next Available:', 'Equipment:']) assert.ok(details.text.includes(text), `${room} missing ${text}`);
      for (const button of ['Available slots', 'Booked / occupied slots', 'View Details', 'Book']) assert.ok(details.buttons.includes(button), `${room} missing ${button}`);
    }
    assert.equal(await evaluate("document.body.innerText.includes('Room GEN-CLASS')"), false);
    await waitFor(`${fullCard}.innerText.includes('Event Booked')`);
    await evaluate(`([...${fullCard}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Booked / occupied slots')).click()`);
    await waitFor(`${fullCard}.innerText.includes('08:00 - 17:00') && ${fullCard}.innerText.includes('Approved booking')`);
    await evaluate(`([...${fullCard}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Available slots')).click()`);
    await waitFor(`${fullCard}.innerText.includes('No available slots in the displayed range.')`);
    assert.equal(await evaluate(`([...${fullCard}.querySelectorAll('button')].some(b=>b.textContent.trim()==='Book'))`), false);
    await evaluate("(() => { const inputs=[...document.querySelectorAll('input[type=time]')]; for (const [index,value] of [[0,'10:00'],[1,'12:00']]) { const input=inputs[index]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); } })()");
    await clickText('Check Live Availability'); await waitFor("document.body.innerText.includes('Recorded intervals (10:00 - 12:00)') && !document.body.innerText.includes('Filters changed; recheck')");
    await evaluate(`([...${fullCard}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Booked / occupied slots')).click()`);
    await waitFor(`${fullCard}.innerText.includes('10:00 - 12:00') && ${fullCard}.innerText.includes('Approved booking')`);
    await waitFor(`([...${card}.querySelectorAll('button')].some(x=>x.textContent.trim()==='Book'))`);
    await evaluate(`([...${card}.querySelectorAll('button')].find(x=>x.textContent.trim()==='Book')).click()`);
    await waitFor("document.body.innerText.includes('Book Room GEN-ROOM')");
    await evaluate("(() => { const input=[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==='Event Name').parentElement.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Shared hall browser request'); input.dispatchEvent(new Event('input',{bubbles:true})); })()");
    await clickText('Submit Booking');
    await waitFor("document.body.innerText.includes('Booking request submitted for room GEN-ROOM')");
    await navigate('/vacant-rooms'); await waitFor("document.body.innerText.includes('Last checked:')");
    assert.equal(await evaluate("document.body.innerText.includes('Unable to check module dependencies')"), false);
    failRoomList = false;
    await navigate('/bookings'); await waitFor("document.body.innerText.includes('Request Additional Room')");
    await evaluate(`(() => { const e=${dateInput}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'2035-01-01'); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); })()`);
    assert.equal(await evaluate("document.body.innerText.includes('Module Dependency Required')"), false);
    assert.equal(await evaluate("document.body.innerText.includes('Search for a specific room')"), true);
    await clickText('Request Additional Room');
    await waitFor("[...document.querySelectorAll('label')].some(x=>x.textContent.trim()==='Room Type Requested')");
    const requestedTypeSelect = "[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==='Room Type Requested').parentElement.querySelector('select')";
    assert.deepEqual(await evaluate(`[...${requestedTypeSelect}.options].map(option => option.value)`), ['', 'Classroom', 'Smart Classroom', 'Seminar Hall', 'Auditorium', 'Mini Auditorium']);
    await evaluate(`(() => { const select = ${requestedTypeSelect}; select.value = 'Classroom'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await evaluate("(() => { const input=[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==='Number of Rooms').parentElement.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2'); input.dispatchEvent(new Event('input',{bubbles:true})); })()");
    await clickText('+ Add another requirement');
    await evaluate("(() => { const select=[...document.querySelectorAll('label')].filter(x=>x.textContent.trim()==='Room Type Requested')[1].parentElement.querySelector('select'); select.value='Seminar Hall'; select.dispatchEvent(new Event('change',{bubbles:true})); })()");
    await evaluate("(() => { const input=[...document.querySelectorAll('label')].find(x=>x.textContent.trim()==='Event Name').parentElement.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Browser multi-room event'); input.dispatchEvent(new Event('input',{bubbles:true})); })()");
    await clickText('Submit Request');
    await waitFor("document.body.innerText.includes('Submitted 3 room requirement(s)')");
    await waitFor("document.body.innerText.includes('0 of 3 room requirements approved')");
    await clickText('Logout'); await waitFor("!!document.querySelector('input[type=email]')");
    await evaluate("document.querySelector('input[type=email]').focus()"); await cdp('Input.insertText', { text: 'executive-test@example.test' });
    await evaluate("document.querySelector('input[type=password]').focus()"); await cdp('Input.insertText', { text: 'admin123' });
    await clickText('Login'); await waitFor("location.pathname === '/' && document.body.innerText.includes('Dashboard')");
    await navigate('/live-availability');
    await waitFor("document.body.innerText.includes('Room GEN-ROOM')");
    assert.equal(await evaluate("document.body.innerText.includes('Recommended Booking Options')"), false);
    assert.equal(await evaluate("document.body.innerText.includes('Room GEN-CLASS')"), false);
    console.log('Browser verified room policies, HOD booking, and removal of live recommendation cards.');
  } finally {
    await closeBrowser?.(); ws?.close(); await delay(1500); await stop(chrome); await stop(server);
    if (frontendServer) await new Promise(resolve => { frontendServer.close(resolve); frontendServer.closeAllConnections?.(); });
    server.stdout?.destroy(); server.stderr?.destroy();
    if (path.dirname(dir) === tmpdir() && path.basename(dir).startsWith('campus-browser-test-')) {
      let removed = false;
      for (let attempt = 0; attempt < 8 && !removed; attempt++) {
        try { rmSync(dir, { recursive: true, force: true }); removed = true; } catch { await delay(500); }
      }
      if (!removed) console.warn(`Temporary test directory could not be removed: ${dir}`);
    }
  }
});
