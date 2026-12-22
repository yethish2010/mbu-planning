import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from 'file:///C:/Users/yethi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';

const inputPath = 'D:/MBU_Apps/Smart_Campus_Data/Templates/User_Template.xlsx';
const outputDirectory = 'D:/Smart_Campus/Hackathon/outputs/user-template-officials';
const outputPath = `${outputDirectory}/User_Template_Leadership_to_HOD_Review.xlsx`;

// Publicly verified names and designations from the official MBU leadership,
// administration, academic, and telephone-directory pages. Employee IDs and
// non-public email addresses are intentionally left blank for administrator review.
const users = [
  ['Dr. M. Mohan Babu', '', 'Chancellor', '', '', '', '', '', 'Global', 'All', ''],
  ['Vishnu Manchu', '', 'Pro-Chancellor', '', '', '', '', '', 'Global', 'All', ''],
  ['Vinay Maheshwari', '', 'Director', '', '', '', '', '', 'Global', 'All', ''],
  ['Prof. P. V. Ramana', '', 'Vice Chancellor', '', '', '', '', '', 'Global', 'All', ''],
  ['Prof. Basavaraj G. Katageri', '', 'Pro Vice-Chancellor', '', '', '', '', '', 'Global', 'All', ''],
  ['Dr. K. Saradhi', '', 'Registrar', '', '', '', '', '', 'Global', 'All', ''],
  ['Dr. M. Sunil Kumar', '', 'Dean (P&M)', '', '', '', '', '', 'Global', 'All', ''],
  ['Dr. R. L. Krupakaran', '', 'Deputy Dean (P&M)', '', '', '', '', '', 'Global', 'All', ''],
  ['Dr. B. Narendra Kumar Rao', '', 'HOD', '', 'School of Computing', 'School of Computing', 'Department of Artificial Intelligence and Machine Learning', 'Department of Artificial Intelligence and Machine Learning', 'Department', 'Department of Artificial Intelligence and Machine Learning', ''],
  ['Dr. K. Reddy Madhavi', '', 'HOD', '', 'School of Computing', 'School of Computing', 'Department of Data Sciences', 'Department of Data Sciences', 'Department', 'Department of Data Sciences', ''],
  ['Dr. G. Sunitha', '', 'HOD', 'head-cse@mbu.asia', 'School of Computing', 'School of Computing', 'Department of Computer Science and Engineering', 'Department of Computer Science and Engineering', 'Department', 'Department of Computer Science and Engineering', ''],
  ['Dr. M. Sowmya Vani', '', 'HOD', '', 'School of Computing', 'School of Computing', 'Department of Computer Applications', 'Department of Computer Applications', 'Department', 'Department of Computer Applications', ''],
  ['Dr. M. S. Sujatha', '', 'HOD', '', 'School of Engineering', 'School of Engineering', 'Department of Electrical and Electronics Engineering', 'Department of Electrical and Electronics Engineering', 'Department', 'Department of Electrical and Electronics Engineering', ''],
  ['Dr. N. Sudhakar Reddy', '', 'HOD', '', 'School of Engineering', 'School of Engineering', 'Department of Electronics and Communication Engineering', 'Department of Electronics and Communication Engineering', 'Department', 'Department of Electronics and Communication Engineering', ''],
  ['Dr. G. K. Arun Vivek', '', 'HOD', '', 'School of Engineering', 'School of Engineering', 'Department of Civil Engineering', 'Department of Civil Engineering', 'Department', 'Department of Civil Engineering', ''],
  ['Dr. A. R. Ravi Kumar', '', 'HOD', '', 'School of Engineering', 'School of Engineering', 'Department of Mechanical Engineering', 'Department of Mechanical Engineering', 'Department', 'Department of Mechanical Engineering', ''],
  ['Mr. K. Manas Chakravarthy', '', 'HOD', '', 'School of Paramedical Allied & HealthCare Sciences', 'School of Paramedical Allied & HealthCare Sciences', 'Department of Paramedical', 'Department of Paramedical', 'Department', 'Department of Paramedical', ''],
  ['Dr. P. Hemalatha', '', 'HOD', '', 'School of Agriculture', 'School of Agriculture', 'Department of Agriculture', 'Department of Agriculture', 'Department', 'Department of Agriculture', ''],
  ['Dr. Y. B. Kishore Kumar', '', 'HOD', '', 'School of Liberal Arts and Sciences', 'School of Liberal Arts and Sciences', 'Department of Physics', 'Department of Physics', 'Department', 'Department of Physics', ''],
  ['Dr. K. Kumaraswami Naidu', '', 'HOD', '', 'School of Liberal Arts and Sciences', 'School of Liberal Arts and Sciences', 'Department of Mathematics', 'Department of Mathematics', 'Department', 'Department of Mathematics', ''],
  ['Dr. M. Varalakshmi', '', 'HOD', '', 'School of Liberal Arts and Sciences', 'School of Liberal Arts and Sciences', 'Department of Biological and Chemical Sciences', 'Department of Biological and Chemical Sciences', 'Department', 'Department of Biological and Chemical Sciences', ''],
  ['Dr. Karthikayan', '', 'HOD', '', '', '', '', '', 'Department', '', ''],
];

await fs.mkdir(outputDirectory, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(inputPath));
const template = workbook.worksheets.getItem('Template');
const instructions = workbook.worksheets.getItem('Instructions');

template.getRange('A2:K100').clear({ applyTo: 'contents' });
template.getRange(`A2:K${users.length + 1}`).values = users;
template.getRange('A:A').format.columnWidth = 28;
template.getRange('B:B').format.columnWidth = 18;
template.getRange('C:C').format.columnWidth = 24;
template.getRange('D:D').format.columnWidth = 34;
template.getRange('E:H').format.columnWidth = 34;
template.getRange('I:J').format.columnWidth = 18;
template.getRange('K:K').format.columnWidth = 24;
template.getRange(`A2:K${users.length + 1}`).format.wrapText = true;
template.getRange(`A2:K${users.length + 1}`).format.autofitRows();
template.freezePanes.freezeRows(1);

instructions.getRange('A12').values = [[
  'This review template contains publicly verified names and designations. Before import, fill every blank Employee ID and Email Address with the approved internal values. Leave Password / Admin Reset blank to use the system default and force a password change, or enter an approved temporary password.'
]];
instructions.getRange('A12').format.wrapText = true;
instructions.getRange('A:A').format.columnWidth = 140;
instructions.getRange('A12').format.autofitRows();

const exported = await SpreadsheetFile.exportXlsx(workbook);
await exported.save(outputPath);
console.log(outputPath);
