import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const outputPath = 'outputs/admin-room-import-fix/MBU_Adminstrative_Biulding_fixed.xlsx';
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(outputPath));
const template = workbook.worksheets.getItem('Template');

for (const range of ['C2:T5', 'C9:T10', 'J13:P13', 'J24:P29']) {
  const cells = template.getRange(range);
  console.log(range);
  console.log(JSON.stringify({ values: cells.values, formulas: cells.formulas }));
}

const preview = await workbook.render({
  sheetName: 'Template',
  range: 'A1:T29',
  scale: 1,
  format: 'png',
});
await (await import('node:fs/promises')).writeFile(
  'outputs/admin-room-import-fix/final-preview.png',
  new Uint8Array(await preview.arrayBuffer()),
);
