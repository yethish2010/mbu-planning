import fs from 'node:fs/promises';
import { SpreadsheetFile } from '@oai/artifact-tool';

const path = 'outputs/application-role-catalog/Application_Role_Catalog.xlsx';
const workbook = await SpreadsheetFile.importXlsx(await fs.readFile(path));

for (const [sheetName, range, fileName] of [
  ['Application Role Catalog', 'A1:G47', 'application-role-catalog.png'],
  ['Permission Guide', 'A1:E22', 'permission-guide.png'],
  ['START.HERE', 'A1:F13', 'start-here.png'],
]) {
  const image = await workbook.render({ sheetName, range, scale: 1.5 });
  await fs.writeFile(`outputs/application-role-catalog/${fileName}`, Buffer.from(await image.arrayBuffer()));
}

console.log('Rendered all workbook sheets.');
