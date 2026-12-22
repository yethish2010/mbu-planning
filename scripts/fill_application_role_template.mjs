import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from 'file:///C:/Users/yethi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';

const inputPath = 'D:/MBU_Apps/Smart_Campus_Data/Templates/Application Role_Template.xlsx';
const outputDirectory = 'D:/Smart_Campus/Hackathon/outputs/application-role-template-filled';
const outputPath = `${outputDirectory}/Application_Role_Template_Filled_Executive_Roles.xlsx`;

const roles = [
  ['Master Admin', 'Administration', 'Full system administration, configuration, user management, and catalogue management.', 'Active'],
  ['Administrator', 'Administration', 'Manages university operations, users, and approved configuration within assigned authority.', 'Active'],
  ['Admin', 'Administration', 'Supports approved administrative operations and user management within assigned authority.', 'Active'],
  ['Infrastructure Manager', 'Operations', 'Manages campus, building, room, equipment, and maintenance records within assigned scope.', 'Active'],
  ['Maintenance Staff', 'Operations', 'Views assigned maintenance work, updates work status, and reports completion evidence.', 'Active'],
  ['Chancellor', 'Leadership', 'Future executive view-access role for the Chancellor. Activate only after executive access is approved.', 'Inactive'],
  ['Pro-Chancellor', 'Leadership', 'Future executive view-access role for the Pro-Chancellor. Activate only after executive access is approved.', 'Inactive'],
  ['Vice Chancellor', 'Leadership', 'Future executive view-access role for the Vice-Chancellor. Activate only after executive access is approved.', 'Inactive'],
  ['Pro Vice-Chancellor', 'Leadership', 'Future executive view-access role for the Pro Vice-Chancellor. Activate only after executive access is approved.', 'Inactive'],
  ['Registrar', 'Administration', 'Future role for university-wide administrative governance and approved executive view access. Activate only after responsibilities and access are approved.', 'Inactive'],
  ['Deputy Registrar', 'Administration', 'Future role supporting university-wide administrative governance under approved Registrar responsibilities. Activate only after responsibilities and access are approved.', 'Inactive'],
  ['Dean', 'Academic', 'Views and manages approved school-level academic operations and room-allocation work.', 'Active'],
  ['Dean (P&M)', 'Academic', 'Manages approved planning, monitoring, academic operations, and room-allocation decisions.', 'Active'],
  ['Deputy Dean (P&M)', 'Academic', 'Supports approved planning, monitoring, academic operations, and room-allocation decisions.', 'Active'],
  ['HOD', 'Academic', 'Manages approved department-level academic operations, allocations, requests, and schedules.', 'Active'],
  ['Faculty', 'Academic', 'Views schedules and availability and submits eligible room booking or maintenance requests.', 'Active'],
  ['Timetable Coordinator', 'Academic', 'Creates and maintains approved timetable and academic room-allocation records within assigned scope.', 'Active'],
  ['Event Coordinator', 'Academic', 'Submits eligible event room requests and views approved event allocations.', 'Active'],
  ['Campus Administrator', 'Administration', 'Future role for campus-bound operational administration.', 'Inactive'],
  ['School Administrator', 'Academic', 'Future role for school-level operational administration.', 'Inactive'],
  ['Department Administrator', 'Academic', 'Future role for department-level operational administration.', 'Inactive'],
  ['Building Administrator', 'Operations', 'Future role for building-level inventory and operational administration.', 'Inactive'],
  ['Floor Administrator', 'Operations', 'Future role for floor-level inventory and operational administration.', 'Inactive'],
  ['Room Administrator', 'Operations', 'Future role for explicit room-level administration.', 'Inactive'],
  ['Room In-Charge', 'Operations', 'Future role for a person responsible for an assigned room or laboratory.', 'Inactive'],
  ['Room Custodian', 'Operations', 'Future role for asset custody and discrepancy reporting in an assigned room.', 'Inactive'],
  ['Inventory Administrator', 'Operations', 'Future role for inventory change submission and administration.', 'Inactive'],
  ['Inventory Data Entry Operator', 'Operations', 'Future role for entering and submitting inventory records.', 'Inactive'],
  ['Inventory Verifier', 'Operations', 'Future role for independent physical inventory verification.', 'Inactive'],
  ['Inventory Approver', 'Operations', 'Future role for approving independently verified inventory changes.', 'Inactive'],
  ['Booking Administrator', 'Operations', 'Future role for managing booking workflow and scheduling proposals.', 'Inactive'],
  ['Booking Approver', 'Operations', 'Future role for approving or rejecting eligible room booking requests.', 'Inactive'],
  ['Maintenance Administrator', 'Operations', 'Future role for managing maintenance work orders and closure review.', 'Inactive'],
  ['Maintenance Requester', 'Operations', 'Future role for submitting maintenance requests for approved spaces or assets.', 'Inactive'],
  ['Report Administrator', 'Administration', 'Future role for managing approved report definitions.', 'Inactive'],
  ['Report Viewer', 'Administration', 'Future role for viewing approved reports within an assigned scope.', 'Inactive'],
  ['Data Export Operator', 'Operations', 'Future role for executing approved data exports.', 'Inactive'],
  ['Auditor', 'Administration', 'Future role for viewing scoped and approved audit evidence.', 'Inactive'],
  ['Authorized User', 'Other', 'Future role for self-service requests and eligible directory or availability views.', 'Inactive'],
  ['Read-Only User', 'Other', 'Future role for read-only access to approved non-sensitive operational information.', 'Inactive'],
  ['Guest User', 'Other', 'Future role for time-limited access to published public information only.', 'Inactive'],
];

await fs.mkdir(outputDirectory, { recursive: true });
const input = await FileBlob.load(inputPath);
const workbook = await SpreadsheetFile.importXlsx(input);
const sheet = workbook.worksheets.getItem('Template');

sheet.getRange('A2:D100').clear({ applyTo: 'contents' });
sheet.getRange(`A2:D${roles.length + 1}`).values = roles;
sheet.getRange('A:A').format.columnWidth = 28;
sheet.getRange('B:B').format.columnWidth = 18;
sheet.getRange('C:C').format.columnWidth = 72;
sheet.getRange('D:D').format.columnWidth = 14;
sheet.getRange(`A2:D${roles.length + 1}`).format.wrapText = true;
sheet.getRange(`A2:D${roles.length + 1}`).format.autofitRows();
sheet.freezePanes.freezeRows(1);

const exported = await SpreadsheetFile.exportXlsx(workbook);
await exported.save(outputPath);
console.log(outputPath);
