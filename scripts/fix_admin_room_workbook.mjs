import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const inputPath = 'D:/MBU_Apps/Smart_Campus_Data/Import_Data/MBU_Adminstrative_Biulding.xlsx';
const outputDir = 'outputs/admin-room-import-fix';
const outputPath = `${outputDir}/MBU_Adminstrative_Biulding_fixed.xlsx`;

await fs.mkdir(outputDir, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(inputPath));
const template = workbook.worksheets.getItem('Template');

// Parent-room rows: parent-specific columns must be blank.
for (const row of [2, 4, 9]) {
  template.getRange(`K${row}:M${row}`).values = [[null, null, null]];
  template.getRange(`T${row}`).values = [[null]];
}

// Attached restroom child rows: a child only owns its sub-room fields.
for (const row of [3, 5, 10]) {
  template.getRange(`C${row}`).values = [[null]];
  template.getRange(`J${row}`).values = [[null]];
  template.getRange(`T${row}`).values = [['Private / Attached']];
}

// ADM-ROOM-26 is a Workshop: it needs a bookable status and its stated capacity.
template.getRange('J13:P13').values = [['Workshop', null, null, null, null, null, 5]];
template.getRange('J28:P28').values = [['Examination', '-', '-', null, 'office', 'No', '-']];
template.getRange('J29:P29').values = [['Workshop', '-', '-', null, 'Lab Work', 'Yes', 5]];

workbook.recalculate();

const check = await workbook.inspect({
  kind: 'table',
  range: 'Template!A1:T29',
  include: 'values,formulas',
  tableMaxRows: 30,
  tableMaxCols: 20,
  maxChars: 12000,
});
console.log(check.ndjson);

const preview = await workbook.render({
  sheetName: 'Template',
  range: 'A1:T29',
  scale: 1,
  format: 'png',
});
await fs.writeFile(`${outputDir}/fixed-preview.png`, new Uint8Array(await preview.arrayBuffer()));

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(`Saved ${outputPath}`);
