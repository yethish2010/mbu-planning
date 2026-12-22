import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const templatePath = 'D:/MBU_Apps/Smart_Campus_Data/Templates/Designation_Catalog/Functional Category_Template.xlsx';
const masterPath = 'C:/Users/yethi/Desktop/Sunil Sir/MBU/D04_Personnel_Designation_Master.xlsx';
const outputPath = 'Functional_Category_Template_Filled.xlsx';

const templateWorkbook = await SpreadsheetFile.importXlsx(await FileBlob.load(templatePath));
const masterWorkbook = await SpreadsheetFile.importXlsx(await FileBlob.load(masterPath));
const templateSheet = templateWorkbook.worksheets.getItem('Template');
const sourceSheet = masterWorkbook.worksheets.getItem('Functional_Category_Master');
const sourceValues = sourceSheet.getUsedRange().values;
const [sourceHeaders, ...sourceRows] = sourceValues;
const idIndex = sourceHeaders.indexOf('FC_ID');
const categoryIndex = sourceHeaders.indexOf('Functional_Category');
const activeIndex = sourceHeaders.indexOf('Is_Active');

if (idIndex < 0 || categoryIndex < 0 || activeIndex < 0) {
  throw new Error('The source master does not contain the expected Functional_Category_Master columns.');
}

const seen = new Set();
const categories = sourceRows
  .filter((row) => row[activeIndex] === true || String(row[activeIndex]).trim().toLowerCase() === 'true')
  .map((row) => ({ id: String(row[idIndex] || '').trim(), name: String(row[categoryIndex] || '').trim() }))
  .filter((item) => item.id && item.name && !seen.has(item.name.toLowerCase()) && seen.add(item.name.toLowerCase()))
  .map((item) => [item.name, 'Active', '']);

if (categories.length === 0) {
  throw new Error('No active functional categories were found in the source master.');
}

const lastRow = categories.length + 1;
templateSheet.getRange('A2:C500').clear({ applyTo: 'contents' });
templateSheet.getRange(`A2:C${lastRow}`).values = categories;
templateSheet.getRange(`A2:C${lastRow}`).format = {
  borders: { preset: 'all', style: 'thin', color: '#D9E2EA' },
  verticalAlignment: 'center',
};
templateSheet.getRange(`A2:A${lastRow}`).format.font = { bold: true, color: '#233B50' };
templateSheet.getRange(`A2:C${lastRow}`).format.rowHeight = 18;
templateSheet.getRange('A:A').format.columnWidth = 40;
templateSheet.getRange('B:B').format.columnWidth = 14;
templateSheet.getRange('C:C').format.columnWidth = 72;
templateSheet.getRange(`B2:B${lastRow}`).conditionalFormats.add('containsText', {
  text: 'Active',
  format: { fill: '#E7F6EC', font: { color: '#166534', bold: true } },
});

templateWorkbook.recalculate();

const check = await templateWorkbook.inspect({
  kind: 'table',
  range: `Template!A1:C${lastRow}`,
  include: 'values,formulas',
  tableMaxRows: 90,
  tableMaxCols: 3,
  maxChars: 18000,
});
console.log(check.ndjson);

const preview = await templateWorkbook.render({
  sheetName: 'Template',
  range: `A1:C${Math.min(lastRow, 25)}`,
  scale: 1,
  format: 'png',
});
await fs.writeFile('functional-category-template-preview.png', new Uint8Array(await preview.arrayBuffer()));

const output = await SpreadsheetFile.exportXlsx(templateWorkbook);
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, categoryCount: categories.length }));
