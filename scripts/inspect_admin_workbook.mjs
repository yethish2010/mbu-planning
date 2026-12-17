import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const inputPath = 'D:/MBU_Apps/Smart_Campus_Data/Import_Data/MBU_Adminstrative_Biulding.xlsx';
const input = await FileBlob.load(inputPath);
const workbook = await SpreadsheetFile.importXlsx(input);

const summary = await workbook.inspect({
  kind: 'workbook,sheet,table',
  maxChars: 12000,
  tableMaxRows: 45,
  tableMaxCols: 40,
  tableMaxCellChars: 100,
});
console.log(summary.ndjson);

const preview = await workbook.render({
  sheetName: 'Template',
  range: 'A1:T29',
  scale: 1,
  format: 'png',
});
await (await import('node:fs/promises')).writeFile(
  'outputs/admin-room-import-fix/source-preview.png',
  new Uint8Array(await preview.arrayBuffer()),
);

for (const sheet of workbook.worksheets.items) {
  const usedRange = sheet.getUsedRange();
  console.log(`SHEET:${sheet.name}`);
  console.log(JSON.stringify(usedRange.values));
}
