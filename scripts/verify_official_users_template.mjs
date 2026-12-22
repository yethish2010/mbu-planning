import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from 'file:///C:/Users/yethi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';

const outputDirectory = 'D:/Smart_Campus/Hackathon/outputs/user-template-officials';
const workbookPath = `${outputDirectory}/User_Template_Leadership_to_HOD_Review.xlsx`;
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));

const values = await workbook.inspect({
  kind: 'table',
  range: 'Template!A1:K23',
  include: 'values,formulas',
  tableMaxRows: 23,
  tableMaxCols: 11,
});
console.log(values.ndjson);

const errors = await workbook.inspect({
  kind: 'match',
  searchTerm: '#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',
  options: { useRegex: true, maxResults: 100 },
  summary: 'formula error scan',
});
console.log(errors.ndjson);

const preview = await workbook.render({ sheetName: 'Template', range: 'A1:K23', scale: 1, format: 'png' });
await fs.writeFile(`${outputDirectory}/User_Template_Leadership_to_HOD_Review_preview.png`, new Uint8Array(await preview.arrayBuffer()));
