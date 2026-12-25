import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { jsPDF } from 'jspdf';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'output', 'user-manual');
const stage = path.join(out, '_docx');
const docxPath = path.join(out, 'MBU_SmartCampus_AI_Illustrated_User_Manual.docx');
const pdfPath = path.join(out, 'MBU_SmartCampus_AI_Illustrated_User_Manual.pdf');
fs.mkdirSync(out, { recursive: true });
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.join(stage, '_rels'), { recursive: true });
fs.mkdirSync(path.join(stage, 'word', '_rels'), { recursive: true });
fs.mkdirSync(path.join(stage, 'word', 'media'), { recursive: true });

const manual = fs.readFileSync(path.join(root, 'USER_MANUAL.md'), 'utf8').replace(/\r/g, '');
const figures = {
  '2. Sign in and basic navigation': [['output/user-manual/screens/01-login.png', 'Login screen in the isolated example-data environment.'], ['output/user-manual/screens/02-dashboard.png', 'Dashboard after successful sign-in.']],
  '7. Academic structure, people, and catalogs': [['output/user-manual/screens/03-user-management.png', 'User Management with example-only records.'], ['output/user-manual/screens/19-faculty-directory.png', 'Faculty Directory with the example profile.']],
  '8. Academic operations': [['output/user-manual/screens/28-timetable-view.png', 'Timetable view.'], ['output/user-manual/screens/30-live-availability.png', 'Live Availability view.']],
  '9. Room booking and additional-room workflow': [['output/user-manual/screens/31-room-bookings.png', 'Room Bookings workflow.']],
  '10. Planning, analytics, and reports': [['output/user-manual/screens/35-utilization-reports.png', 'Utilization Reports workspace.']],
};
const gallery = [
  ['01-login', 'Login'], ['02-dashboard', 'Dashboard'], ['03-user-management', 'User Management'], ['04-official-directory', 'Official Directory'], ['05-official-responsibilities', 'University Officials and Responsibilities'], ['06-role-catalog', 'Application Role Catalog'], ['07-designation-catalog', 'Designation Catalog'], ['08-room-classification-catalog', 'Room Classification Catalog'], ['09-hod-management', 'HOD Management'], ['10-space-assignments', 'Space Assignments'], ['11-campus-management', 'Campus Management'], ['12-building-management', 'Building Management'], ['13-block-management', 'Block Management'], ['14-floor-management', 'Floor Management'], ['15-room-management', 'Room Management'], ['16-camera-surveillance', 'Camera Surveillance'], ['17-school-management', 'School Management'], ['18-department-management', 'Department Management'], ['19-faculty-directory', 'Faculty Directory'], ['20-faculty-profile-management', 'Faculty Profile Management'], ['21-timing-profiles', 'Timing Profile Management'], ['22-academic-calendars', 'Academic Calendar'], ['23-hod-room-allocation', 'School-HOD Academic Room Allocation'], ['24-department-room-mapping', 'Department Room Mapping'], ['25-batch-room-allocation', 'Batch Room Allocation'], ['26-equipment-management', 'Equipment Management'], ['27-schedule-records', 'Schedule Records'], ['28-timetable-view', 'Timetable View'], ['29-vacant-rooms', 'Vacant Rooms'], ['30-live-availability', 'Live Availability'], ['31-room-bookings', 'Room Bookings / Requests'], ['32-maintenance', 'Maintenance'], ['33-ai-room-recommendation', 'AI Room Recommendation'], ['34-analytics', 'Infrastructure Analytics'], ['35-utilization-reports', 'Utilization Reports'], ['36-performance-insights', 'Performance Insights'], ['37-digital-twin', 'Smart Campus Digital Twin'], ['38-logout', 'Logout / Return to Login']
];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xml = (tag, body, attrs='') => `<${tag}${attrs ? ' '+attrs : ''}>${body}</${tag}>`;
const run = (text, opts={}) => `<w:r><w:rPr>${opts.bold?'<w:b/>':''}${opts.italic?'<w:i/>':''}<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${opts.size?`<w:sz w:val="${opts.size}"/>`:''}${opts.color?`<w:color w:val="${opts.color}"/>`:''}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
const paragraph = (text, opts={}) => `<w:p><w:pPr>${opts.style?`<w:pStyle w:val="${opts.style}"/>`:''}${opts.center?'<w:jc w:val="center"/>':''}${opts.pageBreak?'<w:pageBreakBefore/>':''}${opts.bullet?'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>':''}${opts.number?'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr>':''}</w:pPr>${run(text,opts)}</w:p>`;

function imageInfo(buffer, ext) {
  if (ext === '.png') return {w: buffer.readUInt32BE(16), h: buffer.readUInt32BE(20)};
  let i=2; while(i<buffer.length){ if(buffer[i]!==0xff){i++; continue;} const m=buffer[i+1]; const len=buffer.readUInt16BE(i+2); if([0xc0,0xc1,0xc2].includes(m)) return {w:buffer.readUInt16BE(i+7),h:buffer.readUInt16BE(i+5)}; i+=2+len; }
  return {w:1200,h:800};
}
const media = [], rels=[];
function imageParagraph(relative, caption) {
  const source=path.join(root, relative); if(!fs.existsSync(source)) return '';
  const ext=path.extname(source).toLowerCase(); const buffer=fs.readFileSync(source); const dims=imageInfo(buffer,ext);
  const id=media.length+1, filename=`image${id}${ext === '.jpeg'?'.jpg':ext}`;
  media.push({filename,buffer,ext: ext === '.jpeg'?'.jpg':ext}); rels.push({id:`rId${id}`,target:`media/${filename}`,type:'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image'});
  const maxW=6.25*914400, maxH=4.7*914400, ratio=Math.min(maxW/dims.w,maxH/dims.h); const cx=Math.round(dims.w*ratio), cy=Math.round(dims.h*ratio);
  const drawing=`<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${esc(caption)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${filename}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${id}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  return drawing + paragraph(`Figure ${id}. ${caption}`,{center:true,italic:true,size:18});
}

let body = '';
body += paragraph('MBU SmartCampus AI', {center:true,bold:true,size:44,color:'1F4E78'});
body += paragraph('Illustrated User Manual', {center:true,bold:true,size:32,color:'1F4E78'});
body += paragraph('A role-based guide to infrastructure, academics, room bookings, availability, and reporting.', {center:true,size:22});
body += imageParagraph('output/user-manual/screens/02-dashboard.png','MBU SmartCampus AI dashboard in the isolated example-data environment.');
body += paragraph('How to use this manual',{style:'Heading1',pageBreak:true,bold:true,size:30,color:'1F4E78'});
body += paragraph('Use the setup order before creating dependent records. The included captures are real application screens from this project. Menu visibility and available actions vary by your assigned role.');
let lines=manual.split('\n'), idx=0;
while(idx<lines.length){ let line=lines[idx].trim(); if(!line || line==='---'){idx++; continue;} if(line.startsWith('# ')){idx++; continue;}
  if(line.startsWith('## ')){ const heading=line.slice(3); body+=paragraph(heading,{style:'Heading1',pageBreak:true,bold:true,size:30,color:'1F4E78'}); for(const [src,cap] of figures[heading]||[]) body+=imageParagraph(src,cap); }
  else if(line.startsWith('### ')) body+=paragraph(line.slice(4),{style:'Heading2',bold:true,size:24,color:'2F5496'});
  else if(line.startsWith('- ')) body+=paragraph(line.slice(2),{bullet:true});
  else if(/^\d+\. /.test(line)) body+=paragraph(line.replace(/^\d+\. /,''),{number:true});
  else if(line.startsWith('|')) { /* tables are represented as readable paragraphs in this portable manual */ if(!line.includes('---')) body+=paragraph(line.split('|').filter(Boolean).map(x=>x.trim()).join(' — ')); }
  else body+=paragraph(line);
  idx++;
}
body += paragraph('Screen-by-screen module reference',{style:'Heading1',pageBreak:true,bold:true,size:30,color:'1F4E78'});
body += paragraph('Each screen below was captured from the isolated local environment. All visible records are example data; no live campus, staff, or booking information is included.');
for (const [slug, label] of gallery) body += imageParagraph(`output/user-manual/screens/${slug}.png`, label);
const sectPr='<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1037" w:right="1120" w:bottom="1037" w:left="1120" w:header="720" w:footer="720"/></w:sectPr>';
const documentXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"> <w:body>${body}${sectPr}</w:body></w:document>`;
const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="21"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style></w:styles>`;
const types=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
const rootRels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
const docRels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.map(r=>`<Relationship Id="${r.id}" Type="${r.type}" Target="${r.target}"/>`).join('')}</Relationships>`;
fs.writeFileSync(path.join(stage,'[Content_Types].xml'),types); fs.writeFileSync(path.join(stage,'_rels','.rels'),rootRels); fs.writeFileSync(path.join(stage,'word','document.xml'),documentXml); fs.writeFileSync(path.join(stage,'word','styles.xml'),styles); fs.writeFileSync(path.join(stage,'word','_rels','document.xml.rels'),docRels);
for(const m of media) fs.writeFileSync(path.join(stage,'word','media',m.filename),m.buffer);
if (process.env.SKIP_DOCX_ZIP !== '1') {
  fs.rmSync(docxPath,{force:true});
  const zip=spawnSync('tar.exe',['-a','-c','-f',docxPath,'-C',stage,'.'],{encoding:'utf8'}); if(zip.status!==0) throw new Error(zip.stderr||zip.stdout);
}

// PDF: native vector text with the same application captures and captions.
const pdf=new jsPDF({unit:'pt',format:'a4'}); const pw=pdf.internal.pageSize.getWidth(), ph=pdf.internal.pageSize.getHeight(); let y=52; let fig=1;
function ensure(h=24){if(y+h>ph-50){pdf.addPage();y=52;}}
function textPdf(t,size=10,style='normal',color=[25,45,65]){pdf.setFont('times',style);pdf.setFontSize(size);pdf.setTextColor(...color);const lines=pdf.splitTextToSize(t,pw-80);ensure(lines.length*size*1.2+8);pdf.text(lines,40,y);y+=lines.length*size*1.2+8;}
function figurePdf(rel,cap){const f=path.join(root,rel); if(!fs.existsSync(f))return; const b=fs.readFileSync(f), e=path.extname(f).toLowerCase(); const d=imageInfo(b,e); const maxW=pw-80,maxH=310; const s=Math.min(maxW/d.w,maxH/d.h); const w=d.w*s,h=d.h*s;ensure(h+38);pdf.addImage(b.toString('base64'),e==='.png'?'PNG':'JPEG',40,y,w,h);y+=h+12;textPdf(`Figure ${fig++}. ${cap}`,9,'italic',[70,70,70]);}
pdf.setFillColor(31,78,120);pdf.rect(0,0,pw,108,'F');pdf.setTextColor(255,255,255);pdf.setFont('times','bold');pdf.setFontSize(26);pdf.text('MBU SmartCampus AI',pw/2,48,{align:'center'});pdf.setFontSize(18);pdf.text('Illustrated User Manual',pw/2,78,{align:'center'});y=142;textPdf('A role-based guide to infrastructure, academics, room bookings, availability, and reporting.',12,'normal');figurePdf('output/user-manual/screens/02-dashboard.png','MBU SmartCampus AI dashboard in the isolated example-data environment.');
for(let n=0;n<lines.length;n++){const line=lines[n].trim();if(!line||line==='---'||line.startsWith('# '))continue;if(line.startsWith('## ')){pdf.addPage();y=52;const h=line.slice(3);textPdf(h,17,'bold',[31,78,120]);for(const [s,c] of figures[h]||[])figurePdf(s,c);}else if(line.startsWith('### '))textPdf(line.slice(4),13,'bold',[47,84,150]);else if(line.startsWith('- '))textPdf('• '+line.slice(2),10);else if(/^\d+\. /.test(line))textPdf(line,10);else if(line.startsWith('|')){if(!line.includes('---'))textPdf(line.split('|').filter(Boolean).map(x=>x.trim()).join(' — '),9);}else textPdf(line,10);}
pdf.addPage();y=52;textPdf('Screen-by-screen module reference',17,'bold',[31,78,120]);textPdf('Real application captures from the isolated example-data environment.',10);
for (const [slug,label] of gallery) figurePdf(`output/user-manual/screens/${slug}.png`, label);
const pages=pdf.getNumberOfPages();for(let p=1;p<=pages;p++){pdf.setPage(p);pdf.setFontSize(8);pdf.setTextColor(100,100,100);pdf.text(`MBU SmartCampus AI | Page ${p} of ${pages}`,pw/2,ph-24,{align:'center'});}pdf.save(pdfPath);
console.log(JSON.stringify({docx:docxPath,pdf:pdfPath,figures:media.length}));
