import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';
import { writeFile } from 'node:fs/promises';

const sourcePath = 'D:/Smart_Campus/Hackathon/outputs/designation-functional-category-mapping-template/D04_Personnel_Designation_Master_source.xlsx';
const templatePath = 'D:/Smart_Campus/Hackathon/outputs/designation-functional-category-mapping-template/Designation_Functional_Category_Mapping_Template_source.xlsx';
const outputPath = 'D:/Smart_Campus/Hackathon/outputs/designation-functional-category-mapping-template/Designation_Functional_Category_Mapping_Template_Filled.xlsx';

const source = await SpreadsheetFile.importXlsx(await FileBlob.load(sourcePath));
const mappingSheet = source.worksheets.getItem('Category_Designation_Mapping');
const [headers, ...rows] = await mappingSheet.getUsedRange().values;
const index = Object.fromEntries(headers.map((header, position) => [String(header).trim(), position]));

const pairs = new Set();
const outputRows = [];
for (const row of rows) {
  const designation = String(row[index.Designation_Name] ?? '').trim();
  const category = String(row[index.Functional_Category] ?? '').trim();
  const pairKey = `${designation.toLocaleLowerCase()}|${category.toLocaleLowerCase()}`;
  if (!designation || !category || pairs.has(pairKey)) continue;
  pairs.add(pairKey);
  // The master does not nominate a primary category or confirm activation.
  outputRows.push([designation, category, 'No', 'Draft']);
}

outputRows.sort((left, right) =>
  left[0].localeCompare(right[0], undefined, { sensitivity: 'base' }) ||
  left[1].localeCompare(right[1], undefined, { sensitivity: 'base' }),
);

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(templatePath));
const sheet = workbook.worksheets.getItem('Template');
sheet.getRange('A2:D5000').clear({ contents: true });
sheet.getRangeByIndexes(1, 0, outputRows.length, 4).values = outputRows;

const dataRange = sheet.getRange(`A2:D${outputRows.length + 1}`);
dataRange.format.verticalAlignment = 'Center';
dataRange.format.rowHeight = 18;
sheet.getRange(`A2:B${outputRows.length + 1}`).format.wrapText = true;
sheet.getRange(`A2:A${outputRows.length + 1}`).format.font = { bold: true, color: '#12355B' };
sheet.getRange('A:A').format.columnWidth = 44;
sheet.getRange('B:B').format.columnWidth = 38;
sheet.getRange('C:C').format.columnWidth = 20;
sheet.getRange('D:D').format.columnWidth = 14;
sheet.getRange(`C2:C${outputRows.length + 1}`).conditionalFormats.addCustom('=C2="No"', { fill: '#F1F5F9', font: { color: '#475569', bold: true } });
sheet.getRange(`D2:D${outputRows.length + 1}`).conditionalFormats.addCustom('=D2="Draft"', { fill: '#FFF4D6', font: { color: '#9A5A00', bold: true } });

workbook.recalculate();
const check = await workbook.inspect({
  kind: 'table',
  range: 'Template!A1:D15',
  include: 'values,formulas',
  tableMaxRows: 15,
  tableMaxCols: 4,
});
console.log(check.ndjson);
console.log(JSON.stringify({ rowsWritten: outputRows.length, uniquePairs: pairs.size }, null, 2));

const preview = await workbook.render({ sheetName: 'Template', range: 'A1:D18', scale: 1.5 });
await writeFile('D:/Smart_Campus/Hackathon/outputs/designation-functional-category-mapping-template/preview.png', Buffer.from(await preview.arrayBuffer()));
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
