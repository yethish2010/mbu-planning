import fs from 'node:fs';
import path from 'node:path';

const base = 'http://localhost:3001';
const out = path.resolve('output/user-manual/screens');
fs.mkdirSync(out, { recursive: true });
const target = await fetch('http://localhost:9223/json/new?' + encodeURIComponent(`${base}/login`), { method: 'PUT' }).then(r => r.json());
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let seq = 0; const awaiting = new Map();
ws.onmessage = ({data}) => { const m=JSON.parse(data); if(m.id && awaiting.has(m.id)){const {resolve,reject}=awaiting.get(m.id);awaiting.delete(m.id);m.error?reject(new Error(m.error.message)):resolve(m.result);} };
const cdp = (method, params={}) => new Promise((resolve,reject)=>{const id=++seq;awaiting.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const delay = ms => new Promise(r=>setTimeout(r,ms));
await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
await cdp('Page.enable'); await cdp('Runtime.enable');
async function waitForUi(){
  for(let i=0;i<16;i++){
    const result=await cdp('Runtime.evaluate',{expression:"document.querySelector('#root')?.innerText || ''",returnByValue:true});
    if((result.result?.value || '').trim().length > 40) return;
    await delay(500);
  }
  throw new Error('The application UI did not render in time.');
}
async function shot(name){ await waitForUi(); await delay(400); const data=(await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data; fs.writeFileSync(path.join(out,`${name}.png`),Buffer.from(data,'base64')); }
async function nav(route, name){ await cdp('Page.navigate',{url:`${base}${route}`}); await shot(name); }
await shot('01-login');
await cdp('Runtime.evaluate',{expression:`(async()=>{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({email:'admin@smartcampus.ai',password:'admin123'})});const d=await r.json();sessionStorage.setItem('mbu-planning-auth-token',d.token);location.href='/';})()` ,awaitPromise:true});
await delay(1800); await shot('02-dashboard');
const routes = [
  ['/users','03-user-management'], ['/officials','04-official-directory'], ['/official-responsibilities','05-official-responsibilities'], ['/role-catalog','06-role-catalog'], ['/designation-catalog','07-designation-catalog'], ['/room-classification-catalog','08-room-classification-catalog'], ['/hods','09-hod-management'], ['/space-assignments','10-space-assignments'],
  ['/campuses','11-campus-management'], ['/buildings','12-building-management'], ['/blocks','13-block-management'], ['/floors','14-floor-management'], ['/rooms','15-room-management'], ['/camera-surveillance','16-camera-surveillance'], ['/schools','17-school-management'], ['/departments','18-department-management'],
  ['/faculties','19-faculty-directory'], ['/faculty-management','20-faculty-profile-management'], ['/timing-profiles','21-timing-profiles'], ['/academic-calendars','22-academic-calendars'], ['/hod-room-allocation','23-hod-room-allocation'], ['/dept-allocation','24-department-room-mapping'], ['/batch-room-allocations','25-batch-room-allocation'], ['/equipment','26-equipment-management'], ['/scheduling','27-schedule-records'], ['/timetable','28-timetable-view'], ['/vacant-rooms','29-vacant-rooms'], ['/live-availability','30-live-availability'], ['/bookings','31-room-bookings'], ['/maintenance','32-maintenance'], ['/ai-allocation','33-ai-room-recommendation'], ['/analytics','34-analytics'], ['/reports','35-utilization-reports'], ['/performance-insights','36-performance-insights'], ['/digital-twin','37-digital-twin']
];
const startAt = Number(process.env.CAPTURE_START || 0);
const stopAt = Number(process.env.CAPTURE_STOP || routes.length);
for(const [route,name] of routes.slice(startAt, stopAt)) await nav(route,name);
await cdp('Runtime.evaluate',{expression:`fetch('/api/auth/logout',{method:'POST',credentials:'include'}).then(()=>{sessionStorage.clear();location.href='/login'})`,awaitPromise:true});
await delay(1000); await shot('38-logout'); ws.close();
console.log(`Captured ${2 + routes.length + 1} screens in ${out}`);
