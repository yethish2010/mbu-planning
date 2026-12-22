import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';
import { writeFile } from 'node:fs/promises';

const sourcePath = 'D:/Smart_Campus/Hackathon/outputs/personnel-designation-template/D04_Personnel_Designation_Master_source.xlsx';
const templatePath = 'D:/Smart_Campus/Hackathon/outputs/personnel-designation-template/Personnel_Designation_Template_source.xlsx';
const outputPath = 'D:/Smart_Campus/Hackathon/outputs/personnel-designation-template/Personnel_Designation_Template_Filled.xlsx';

const source = await SpreadsheetFile.importXlsx(await FileBlob.load(sourcePath));
const sourceSheet = source.worksheets.getItem('Designation_Master');
const sourceData = await sourceSheet.getUsedRange().values;
const [headers, ...rows] = sourceData;
const index = Object.fromEntries(headers.map((header, position) => [String(header).trim(), position]));

const seen = new Set();
const outputRows = [];
const reviewCounts = new Map();
for (const row of rows) {
  const designation = String(row[index.Designation_Name] ?? '').trim();
  const isActive = String(row[index.Is_Active] ?? '').trim().toLowerCase() === 'true';
  if (!designation || !isActive || seen.has(designation.toLowerCase())) continue;
  seen.add(designation.toLowerCase());
  const roleNature = String(row[index.Role_Nature] ?? '').trim();
  const reviewStatus = String(row[index.Review_Status] ?? '').trim();
  reviewCounts.set(reviewStatus || '(blank)', (reviewCounts.get(reviewStatus || '(blank)') ?? 0) + 1);
  const reviewedAndApproved = /^(approved|accepted|confirmed)$/i.test(reviewStatus);
  outputRows.push([designation, roleNature, reviewedAndApproved ? 'Active' : 'Draft', '']);
}

outputRows.sort((left, right) => left[0].localeCompare(right[0], undefined, { sensitivity: 'base' }));

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(templatePath));
const sheet = workbook.worksheets.getItem('Template');
sheet.getRange('A2:D5000').clear({ contents: true });
sheet.getRangeByIndexes(1, 0, outputRows.length, 4).values = outputRows;

const dataRange = sheet.getRange(`A2:D${outputRows.length + 1}`);
dataRange.format.verticalAlignment = 'Center';
dataRange.format.rowHeight = 18;
sheet.getRange(`A2:A${outputRows.length + 1}`).format.font = { bold: true, color: '#12355B' };
sheet.getRange(`B2:B${outputRows.length + 1}`).format.wrapText = true;
sheet.getRange(`D2:D${outputRows.length + 1}`).format.wrapText = true;
sheet.getRange('A:A').format.columnWidth = 44;
sheet.getRange('B:B').format.columnWidth = 28;
sheet.getRange('C:C').format.columnWidth = 14;
sheet.getRange('D:D').format.columnWidth = 72;
sheet.getRange(`C2:C${outputRows.length + 1}`).conditionalFormats.addCustom('=C2="Draft"', { fill: '#FFF4D6', font: { color: '#9A5A00', bold: true } });
sheet.getRange(`C2:C${outputRows.length + 1}`).conditionalFormats.addCustom('=C2="Active"', { fill: '#DCFCE7', font: { color: '#166534', bold: true } });

workbook.recalculate();
const check = await workbook.inspect({
  kind: 'table',
  range: 'Template!A1:D15',
  include: 'values,formulas',
  tableMaxRows: 15,
  tableMaxCols: 4,
});
console.log(check.ndjson);
console.log(JSON.stringify({ rowsWritten: outputRows.length, reviewCounts: Object.fromEntries(reviewCounts) }, null, 2));

const preview = await workbook.render({ sheetName: 'Template', range: 'A1:D18', scale: 1.5 });
await writeFile('D:/Smart_Campus/Hackathon/outputs/personnel-designation-template/preview.png', Buffer.from(await preview.arrayBuffer()));
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
