import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const templatePath = 'D:/MBU_Apps/Smart_Campus_Data/Templates/Official_Template.xlsx';
const sourcePath = 'D:/MBU_Apps/Smart_Campus_Data/Import_Data/User/User_SOC.xlsx';
const outputDir = 'D:/Smart_Campus/Hackathon/outputs/official-template-filled';
const outputPath = `${outputDir}/Official_Template_Filled_from_User_SOC.xlsx`;

const template = await SpreadsheetFile.importXlsx(await FileBlob.load(templatePath));
const source = await SpreadsheetFile.importXlsx(await FileBlob.load(sourcePath));

const normalize = (value) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const clean = (value) => String(value ?? '').trim();
const sourceSheet = source.worksheets.getItem('Template');
const sourceRows = sourceSheet.getUsedRange(true).values;
const sourceHeaders = sourceRows[0].map(clean);
const sourceIndex = (header) => sourceHeaders.findIndex((candidate) => normalize(candidate) === normalize(header));
const getSourceValue = (row, header) => {
  const index = sourceIndex(header);
  return index >= 0 ? clean(row[index]) : '';
};

const slug = (value) => clean(value)
  .toUpperCase()
  .replace(/\bDR\.?\s*/g, '')
  .replace(/[^A-Z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .replace(/-+/g, '-');

const roleCode = (role, employeeId) => {
  const normalizedRole = normalize(role);
  const roleMap = new Map([
    ['chancellor', 'CHANCELLOR'],
    ['pro-chancellor', 'PRO-CHANCELLOR'],
    ['director', 'DIRECTOR'],
    ['vice chancellor', 'VC'],
    ['pro vice-chancellor', 'PRO-VC'],
    ['registrar', 'REGISTRAR'],
    ['dean (p&m)', 'DEAN-PM'],
    ['deputy dean (p&m)', 'DEPUTY-DEAN-PM'],
    ['hod', 'HOD'],
    ['dean', 'DEAN'],
  ]);
  return roleMap.get(normalizedRole) || slug(role || employeeId || 'OFFICIAL');
};

const scopeRemark = (role, row) => {
  const primarySchool = getSourceValue(row, 'Primary School');
  const primaryDepartment = getSourceValue(row, 'Primary Department');
  if (primaryDepartment) return `${role}; ${primaryDepartment}.`;
  if (primarySchool) return `${role}; ${primarySchool}.`;
  return role || 'University official.';
};

const officials = sourceRows.slice(1)
  .filter((row) => clean(getSourceValue(row, 'Full Name')))
  .map((row, index) => {
    const fullName = getSourceValue(row, 'Full Name');
    const employeeId = getSourceValue(row, 'Employee ID');
    const role = getSourceValue(row, 'Role');
    const email = getSourceValue(row, 'Email Address');
    const duplicateSuffix = String(index + 1).padStart(3, '0');
    return [
      `OFF-${roleCode(role, employeeId)}-${duplicateSuffix}`,
      fullName,
      employeeId,
      email,
      email,
      'Active',
      scopeRemark(role, row),
    ];
  });

const templateSheet = template.worksheets.getItem('Template');
const headers = templateSheet.getRange('A1:G1').values[0];
if (headers.map(normalize).join('|') !== ['official id', 'full name', 'employee id', 'official email', 'linked user account', 'status', 'remarks'].join('|')) {
  throw new Error('Official template headers do not match the expected Official Directory import layout.');
}

// Preserve the supplied workbook layout and the example-row styling while replacing
// only the import data in the Template sheet.
templateSheet.getRange('A2:G200').clear({ applyTo: 'contents' });
if (officials.length > 1) {
  templateSheet.getRange('A2:G2').copyTo(templateSheet.getRange(`A3:G${officials.length + 1}`), 'all');
}
// Official IDs, employee IDs, emails, and linked-account values are identifiers,
// not quantities. Apply text formatting after extending the template row so
// leading zeros from the source file remain unchanged.
templateSheet.getRange('A2:E200').setNumberFormat('@');
templateSheet.getRange(`A2:G${officials.length + 1}`).values = officials;
templateSheet.getRange(`A2:G${officials.length + 1}`).format.wrapText = true;
templateSheet.getRange(`A1:G${officials.length + 1}`).format.verticalAlignment = 'center';
templateSheet.getRange('A:A').format.columnWidth = 24;
templateSheet.getRange('B:B').format.columnWidth = 30;
templateSheet.getRange('C:C').format.columnWidth = 16;
templateSheet.getRange('D:E').format.columnWidth = 30;
templateSheet.getRange('F:F').format.columnWidth = 12;
templateSheet.getRange('G:G').format.columnWidth = 44;
templateSheet.freezePanes.freezeRows(1);
template.recalculate();

const verification = await template.inspect({
  kind: 'table',
  range: `Template!A1:G${officials.length + 1}`,
  include: 'values,formulas',
  tableMaxRows: 30,
  tableMaxCols: 7,
});
console.log(verification.ndjson);

const formulaErrors = await template.inspect({
  kind: 'match',
  searchTerm: '#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',
  options: { useRegex: true, maxResults: 100 },
  summary: 'formula error scan',
});
console.log(formulaErrors.ndjson);

await fs.mkdir(outputDir, { recursive: true });
const output = await SpreadsheetFile.exportXlsx(template);
await output.save(outputPath);

const savedWorkbook = await SpreadsheetFile.importXlsx(await FileBlob.load(outputPath));
const savedValues = savedWorkbook.worksheets.getItem('Template').getRange(`A1:G${officials.length + 1}`).values;
const savedEmployeeIds = savedValues.slice(1).map((row) => row[2]);
if (savedEmployeeIds.join('|') !== officials.map((row) => row[2]).join('|')) {
  throw new Error('Saved Employee ID values do not match the source values.');
}

const preview = await template.render({ sheetName: 'Template', range: `A1:G${officials.length + 1}`, scale: 1.4, format: 'png' });
await fs.writeFile(`${outputDir}/Official_Template_Filled_from_User_SOC_preview.png`, new Uint8Array(await preview.arrayBuffer()));
console.log(JSON.stringify({ outputPath, officialCount: officials.length, savedEmployeeIdsVerified: true }));
