import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const sourcePath = 'D:/Smart_Campus/Hackathon/outputs/designation-functional-category-mapping-template/D04_Personnel_Designation_Master_source.xlsx';
const templatePath = 'D:/Smart_Campus/Hackathon/outputs/designation-functional-category-mapping-template/Designation_Functional_Category_Mapping_Template_source.xlsx';

for (const [label, workbookPath] of [['SOURCE', sourcePath], ['TEMPLATE', templatePath]]) {
  const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));
  console.log(label, workbook.worksheets.items.map((sheet) => sheet.name).join(' | '));
  for (const sheet of workbook.worksheets.items) {
    const inspected = await workbook.inspect({
      kind: 'table',
      range: `${sheet.name}!A1:H8`,
      include: 'values',
      tableMaxRows: 8,
      tableMaxCols: 8,
    });
    console.log(inspected.ndjson);
  }
}
