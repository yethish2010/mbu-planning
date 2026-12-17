import fs from 'node:fs/promises';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const outputDir = 'outputs/application-role-catalog';
const outputPath = `${outputDir}/Application_Role_Catalog.xlsx`;
const font = 'Helvetica Neue';
const colors = {
  primary: '#233B50',
  secondary: '#336B87',
  pale: '#EAF2F7',
  header: '#F2F2F2',
  border: '#D9E2EA',
  text: '#1F2937',
  active: '#E7F6EC',
};

const roles = [
  ['Master Admin', 'Administration', 'Full system control, configuration, master data, security and audit access.', 'Active', 'Global', 'All modules'],
  ['Administrator', 'Administration', 'Daily administrative operations, user administration and master-data maintenance.', 'Active', 'Global', 'All operational modules'],
  ['Application Configuration Admin', 'Technology', 'Configures application settings, catalogs, workflow rules and integrations.', 'Active', 'Global', 'Configuration and catalogs'],
  ['Identity and Access Admin', 'Technology', 'Creates user accounts, assigns access roles, resets passwords and manages access scopes.', 'Active', 'Global', 'User and access administration'],
  ['Audit and Compliance Admin', 'Administration', 'Reviews audit trails, exports compliance evidence and oversees access reviews.', 'Active', 'Global', 'Audit and reports'],
  ['Infrastructure Manager', 'Operations', 'Manages campuses, buildings, blocks, floors, rooms, equipment and maintenance.', 'Active', 'Global', 'Infrastructure and rooms'],
  ['Campus Manager', 'Operations', 'Maintains campus-level infrastructure records within assigned campuses.', 'Active', 'Campus', 'Campus and building data'],
  ['Building Manager', 'Operations', 'Maintains building, block, floor and room data within assigned buildings.', 'Active', 'Building', 'Building and room data'],
  ['Room Manager', 'Operations', 'Manages room records, classifications, capacity, bookability and room status.', 'Active', 'Building', 'Room management'],
  ['Equipment Manager', 'Operations', 'Manages equipment inventory, condition, assignment and maintenance records.', 'Active', 'Building', 'Equipment management'],
  ['Maintenance Manager', 'Operations', 'Plans maintenance work and marks rooms unavailable when required.', 'Active', 'Building', 'Maintenance and room status'],
  ['Security and Surveillance Manager', 'Operations', 'Manages camera-surveillance records and related infrastructure monitoring.', 'Active', 'Campus', 'Camera surveillance'],
  ['Digital Twin Manager', 'Technology', 'Maintains map and digital-twin representation of campus infrastructure.', 'Active', 'Campus', 'Digital twin'],
  ['Academic Operations Manager', 'Academic', 'Oversees academic operations, calendar, allocation, schedules and timetables.', 'Active', 'University', 'Academic operations'],
  ['Academic Calendar Manager', 'Academic', 'Creates and maintains academic years, semesters, exam periods and holidays.', 'Active', 'University', 'Academic calendar'],
  ['Timetable Manager', 'Academic', 'Creates, imports and maintains timetable and schedule records.', 'Active', 'School', 'Schedule and timetable'],
  ['Room Allocation Manager', 'Academic', 'Allocates academic rooms across school, department, batch and semester workflows.', 'Active', 'School', 'Academic room allocation'],
  ['Schedule Coordinator', 'Academic', 'Coordinates departmental schedules and resolves timetable-room conflicts.', 'Active', 'Department', 'Schedule records'],
  ['Planning and Monitoring Dean', 'Leadership', 'Makes final room-allocation and booking workflow decisions.', 'Active', 'University', 'Bookings, planning and allocation'],
  ['Deputy Planning and Monitoring Dean', 'Leadership', 'Supports planning decisions and acts after HOD recommendation where configured.', 'Active', 'University', 'Bookings and planning'],
  ['School Dean', 'Leadership', 'Reviews school-level infrastructure, usage and academic operational information.', 'Active', 'School', 'School reports and operations'],
  ['HOD', 'Academic', 'Reviews department requests, recommends bookings and manages department operational context.', 'Active', 'Department', 'Department rooms and requests'],
  ['Department Room Coordinator', 'Academic', 'Coordinates department room mappings, batch allocations and local room requests.', 'Active', 'Department', 'Department allocation'],
  ['School Administrator', 'Administration', 'Maintains school administration records and school-scoped operational data.', 'Active', 'School', 'School administration'],
  ['Department Administrator', 'Administration', 'Maintains department records and supports departmental operations.', 'Active', 'Department', 'Department administration'],
  ['Examination Officer', 'Academic', 'Maintains examination calendars and coordinates examination room requirements.', 'Active', 'University', 'Calendar and exam operations'],
  ['Event Coordinator', 'Student Services', 'Submits and tracks room requests for approved university events.', 'Active', 'University', 'Room requests'],
  ['Faculty', 'Academic', 'Views permitted academic data and submits room requests.', 'Active', 'Department', 'Room requests and schedules'],
  ['Staff Requester', 'Administration', 'Submits and tracks non-academic room requests.', 'Active', 'Department', 'Room requests'],
  ['Student Requester', 'Student Services', 'Submits approved student-activity room requests when enabled.', 'Active', 'Department', 'Room requests'],
  ['Library Manager', 'Student Services', 'Manages library spaces, digital-library rooms and related facilities.', 'Active', 'Building', 'Library rooms and assets'],
  ['Hostel Manager', 'Student Services', 'Manages hostel buildings, rooms and hostel-specific facilities.', 'Active', 'Building', 'Hostel infrastructure'],
  ['Transport Manager', 'Operations', 'Manages transport-related spaces, depots and operational facility records.', 'Active', 'Campus', 'Transport facilities'],
  ['HR Manager', 'Administration', 'Manages HR operational data and authorized personnel administration processes.', 'Active', 'University', 'HR administration'],
  ['Finance and Procurement Manager', 'Administration', 'Reviews facility-related budget, procurement and asset-support information.', 'Active', 'University', 'Reports and procurement support'],
  ['IT Support Manager', 'Technology', 'Manages technology operations and support records for enabled modules.', 'Active', 'University', 'Technology operations'],
  ['Report Analyst', 'Operations', 'Views and exports authorized utilization, booking and infrastructure reports.', 'Active', 'University', 'Reports and analytics'],
  ['Auditor', 'Administration', 'Read-only access to authorized audit, booking and operational history.', 'Active', 'University', 'Audit and reports'],
  ['Read-only Viewer', 'Other', 'Read-only access to assigned scope with no create, edit, approve or delete rights.', 'Active', 'Assigned scope', 'Configured modules'],
  ['Guest Viewer', 'Other', 'Restricted time-bound read-only access to explicitly assigned dashboards or reports.', 'Inactive', 'Assigned scope', 'Configured reports only'],
  ['API Integration Service', 'Technology', 'Non-human service identity for approved system-to-system integrations.', 'Inactive', 'Configured scope', 'API only'],
];

const permissions = [
  ['Master Admin', 'Full control', 'All modules', 'Create, edit, approve, export and configure'],
  ['Administrator', 'Operational administration', 'All operational modules', 'Create, edit, approve and export within policy'],
  ['Infrastructure Manager', 'Infrastructure control', 'Infrastructure and Rooms', 'Create and manage facility master data'],
  ['Academic Operations Manager', 'Academic operations control', 'Academic Operations', 'Manage calendars, allocations, schedules and timetables'],
  ['Planning and Monitoring Dean', 'Final decision', 'Bookings and planning', 'Assign rooms and approve or reject requests'],
  ['Deputy Planning and Monitoring Dean', 'Delegated decision', 'Bookings and planning', 'Decide after HOD recommendation where configured'],
  ['HOD', 'Department recommendation', 'Department-scoped operations', 'Recommend requests and manage assigned department context'],
  ['Faculty', 'Requester', 'Room Requests', 'Create and track own requests'],
  ['Report Analyst', 'Read and export', 'Planning and Insights', 'View and export authorized reports'],
  ['Auditor', 'Read-only audit', 'Audit and reports', 'View history without modifying records'],
  ['Read-only Viewer', 'Read-only', 'Assigned modules', 'View only'],
];

const workbook = Workbook.create();
const catalog = workbook.worksheets.add('Application Role Catalog');
const guide = workbook.worksheets.add('Permission Guide');
const start = workbook.worksheets.add('START.HERE');

for (const sheet of [catalog, guide, start]) {
  sheet.showGridLines = false;
  sheet.getRange('A1:Z200').format.font = { name: font, size: 10, color: colors.text };
  sheet.getRange('A:A').format.columnWidth = 2.83;
}

catalog.getRange('B2:G2').merge();
catalog.getRange('B2').values = [['Application Role Catalog']];
catalog.getRange('B3:G3').merge();
catalog.getRange('B3').values = [['System-access roles for Smart Campus. University designations belong in the Designation Catalog.']];
catalog.getRange('B2:G2').format = { font: { name: font, size: 14, bold: true, color: colors.primary }, borders: { bottom: { style: 'thin', color: colors.secondary } } };
catalog.getRange('B3:G3').format = { font: { name: font, size: 10, italic: true, color: '#52606D' } };
catalog.getRange('B6:G6').values = [['Role Name', 'Category', 'Description', 'Status', 'Default Access Scope', 'Primary Module Area']];
catalog.getRange(`B7:G${roles.length + 6}`).values = roles;
catalog.getRange(`B6:G${roles.length + 6}`).format.verticalAlignment = 'center';
catalog.getRange('B6:G6').format = { fill: colors.primary, font: { name: font, bold: true, color: '#FFFFFF' }, horizontalAlignment: 'center', borders: { preset: 'outside', style: 'thin', color: colors.primary } };
catalog.getRange(`B7:G${roles.length + 6}`).format = { borders: { preset: 'inside', style: 'thin', color: colors.border }, wrapText: true };
catalog.getRange(`E7:E${roles.length + 6}`).conditionalFormats.add('containsText', { text: 'Active', format: { fill: colors.active, font: { color: '#166534', bold: true } } });
catalog.getRange(`E7:E${roles.length + 6}`).conditionalFormats.add('containsText', { text: 'Inactive', format: { fill: '#FDECEC', font: { color: '#991B1B', bold: true } } });
catalog.getRange(`B7:B${roles.length + 6}`).format.font = { name: font, bold: true, color: colors.primary };
catalog.getRange('B:B').format.columnWidth = 29;
catalog.getRange('C:C').format.columnWidth = 20;
catalog.getRange('D:D').format.columnWidth = 58;
catalog.getRange('E:E').format.columnWidth = 14;
catalog.getRange('F:F').format.columnWidth = 21;
catalog.getRange('G:G').format.columnWidth = 30;
catalog.getRange(`B6:G${roles.length + 6}`).format.rowHeight = 18;
catalog.getRange('D7:D7').format.rowHeight = 34;
catalog.getRange(`D7:D${roles.length + 6}`).format.wrapText = true;
catalog.freezePanes.freezeRows(6);
catalog.freezePanes.freezeColumns(1);
catalog.tables.add(`B6:G${roles.length + 6}`, true, 'ApplicationRoleCatalogTable').style = 'TableStyleMedium2';

guide.getRange('B2:E2').merge();
guide.getRange('B2').values = [['Permission Guide']];
guide.getRange('B3:E3').merge();
guide.getRange('B3').values = [['Use the Application Role Catalog to assign access level. Keep university position assignments in the Designation Catalog and University Officials modules.']];
guide.getRange('B2:E2').format = { font: { name: font, size: 14, bold: true, color: colors.primary }, borders: { bottom: { style: 'thin', color: colors.secondary } } };
guide.getRange('B3:E3').format = { font: { name: font, size: 10, italic: true, color: '#52606D' } };
guide.getRange('B6:E6').values = [['Role', 'Control Level', 'Typical Scope', 'Core Permission Profile']];
guide.getRange(`B7:E${permissions.length + 6}`).values = permissions;
guide.getRange('B6:E6').format = { fill: colors.primary, font: { name: font, bold: true, color: '#FFFFFF' }, horizontalAlignment: 'center' };
guide.getRange(`B7:E${permissions.length + 6}`).format = { borders: { preset: 'inside', style: 'thin', color: colors.border }, wrapText: true, verticalAlignment: 'center' };
guide.getRange('B:B').format.columnWidth = 31;
guide.getRange('C:C').format.columnWidth = 24;
guide.getRange('D:D').format.columnWidth = 30;
guide.getRange('E:E').format.columnWidth = 60;
guide.getRange(`B6:E${permissions.length + 6}`).format.rowHeight = 22;
guide.freezePanes.freezeRows(6);
guide.freezePanes.freezeColumns(1);
guide.tables.add(`B6:E${permissions.length + 6}`, true, 'PermissionGuideTable').style = 'TableStyleMedium2';

start.getRange('B2:F2').merge();
start.getRange('B2').values = [['Start here | For your agent (and you)']];
start.getRange('B3:F3').merge();
start.getRange('B3').values = [['Application roles control software access. Do not use this file to store Chancellor, Vice Chancellor, Dean, Professor or other university designations.']];
start.getRange('B2:F2').format = { font: { name: font, size: 14, bold: true, color: colors.primary }, borders: { bottom: { style: 'thin', color: colors.secondary } } };
start.getRange('B3:F3').format = { font: { name: font, size: 10, italic: true, color: '#52606D' } };
start.getRange('B6:C11').values = [
  ['Step', 'Action'],
  ['1', 'Start with the active core roles that match modules currently enabled in the app.'],
  ['2', 'Create a person in User Management and choose one application access role.'],
  ['3', 'Assign university designation separately through the Designation Catalog and University Officials.'],
  ['4', 'Use department, school, campus or building scope to limit access where required.'],
  ['5', 'Set unused future roles to Inactive rather than deleting them after use.'],
];
start.getRange('B6:C6').format = { fill: colors.primary, font: { name: font, bold: true, color: '#FFFFFF' }, horizontalAlignment: 'center' };
start.getRange('B7:C11').format = { borders: { preset: 'inside', style: 'thin', color: colors.border }, wrapText: true, verticalAlignment: 'center' };
start.getRange('B:B').format.columnWidth = 12;
start.getRange('C:C').format.columnWidth = 90;
start.getRange('B7:B11').format.horizontalAlignment = 'center';
start.getRange('C7:C11').format.rowHeight = 28;

workbook.recalculate();
await fs.mkdir(outputDir, { recursive: true });
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outputPath);

console.log(JSON.stringify({ outputPath, roleCount: roles.length, status: 'created' }));
