import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from 'file:///C:/Users/yethi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';

const outputDirectory = 'D:/Smart_Campus/Hackathon/outputs/application-role-template-filled';
const workbookPath = `${outputDirectory}/Application_Role_Template_Filled_Executive_Roles.xlsx`;
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));

const templateCheck = await workbook.inspect({
  kind: 'table',
  range: 'Template!A1:D42',
  include: 'values,formulas',
  tableMaxRows: 42,
  tableMaxCols: 4,
});
console.log(templateCheck.ndjson);

const formulaErrors = await workbook.inspect({
  kind: 'match',
  searchTerm: '#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',
  options: { useRegex: true, maxResults: 100 },
  summary: 'formula error scan',
});
console.log(formulaErrors.ndjson);

const preview = await workbook.render({
  sheetName: 'Template',
  range: 'A1:D42',
  scale: 1,
  format: 'png',
});
await fs.writeFile(`${outputDirectory}/Application_Role_Template_Filled_Executive_Roles_preview.png`, new Uint8Array(await preview.arrayBuffer()));
