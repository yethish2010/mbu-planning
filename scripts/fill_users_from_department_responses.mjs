import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from 'file:///C:/Users/yethi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';

const inputPath = 'D:/MBU_Apps/Smart_Campus_Data/Import_Data/User/User.xlsx';
const outputDirectory = 'D:/Smart_Campus/Hackathon/outputs/user-template-filled-from-responses';
const outputPath = `${outputDirectory}/User_Filled_from_Department_Responses.xlsx`;

// Each entry was matched unambiguously against Full Name in the supplied
// MBU Department Responses workbook. Only Employee ID and a previously blank
// official email are updated; school, department, role, and access values stay unchanged.
const verifiedValues = new Map([
  ['dr r l krupakaran', { employeeId: '00273', email: 'krupakaran.rl@mbu.asia' }],
  ['dr k reddy madhavi', { employeeId: '00367' }],
  ['dr m s sujatha', { employeeId: '00131' }],
  ['dr n sudhakar reddy', { employeeId: '01328' }],
  ['dr manugula santhi swarup', { employeeId: '04216' }],
  ['dr m varalakshmi', { employeeId: '00457', email: 'm.varalakshmi@mbu.asia' }],
  ['dr karthikayan', { employeeId: '03688', email: 'karthikayan.s@mbu.asia' }],
  ['dr chandra kant sharma', { employeeId: '03815' }],
  ['dr babu devasenapati', { employeeId: '03829' }],
]);

const normalizeName = (value) => (value || '')
  .toString()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .replace(/\s+/g, ' ');

await fs.mkdir(outputDirectory, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(inputPath));
const template = workbook.worksheets.getItem('Template');
let updatedIds = 0;
let updatedEmails = 0;

for (let row = 2; row <= 27; row += 1) {
  const fullNameCell = template.getRange(`A${row}`);
  const fullName = fullNameCell.values?.[0]?.[0];
  const match = verifiedValues.get(normalizeName(fullName));
  if (!match) continue;

  const employeeIdCell = template.getRange(`B${row}`);
  const emailCell = template.getRange(`D${row}`);
  const existingEmployeeId = employeeIdCell.values?.[0]?.[0];
  const existingEmail = emailCell.values?.[0]?.[0];
  if (!existingEmployeeId && match.employeeId) {
    employeeIdCell.values = [[match.employeeId]];
    updatedIds += 1;
  }
  if (!existingEmail && match.email) {
    emailCell.values = [[match.email]];
    updatedEmails += 1;
  }
}

const instructions = workbook.worksheets.getItem('Instructions');
instructions.getRange('A12').values = [[
  `Verified values from MBU Department Responses have been filled: ${updatedIds} Employee ID(s) and ${updatedEmails} official email address(es). Remaining blank Employee ID or Email Address fields require approved internal values before import.`
]];
instructions.getRange('A12').format.wrapText = true;
instructions.getRange('A:A').format.columnWidth = 140;
instructions.getRange('A12').format.autofitRows();

const exported = await SpreadsheetFile.exportXlsx(workbook);
await exported.save(outputPath);
console.log(JSON.stringify({ outputPath, updatedIds, updatedEmails }));
