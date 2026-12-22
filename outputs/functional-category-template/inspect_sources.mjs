import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const templatePath = 'D:/MBU_Apps/Smart_Campus_Data/Templates/Designation_Catalog/Functional Category_Template.xlsx';
const masterPath = 'C:/Users/yethi/Desktop/Sunil Sir/MBU/D04_Personnel_Designation_Master.xlsx';

for (const [label, filePath] of [['TEMPLATE', templatePath], ['MASTER', masterPath]]) {
  const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(filePath));
  console.log(label);
  for (const sheet of workbook.worksheets.items) {
    const usedRange = sheet.getUsedRange();
    console.log(sheet.name, JSON.stringify(usedRange?.values?.slice(0, 8) || []));
  }
}
