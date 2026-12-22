import XLSX from 'xlsx';

const normalizeNameTokens = (value) => (value || '')
  .toString()
  .toLowerCase()
  .replace(/\b(dr|prof|mr|mrs|ms|sri)\.?\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .split(/\s+/)
  .filter(Boolean);

const userWorkbook = XLSX.readFile('D:/MBU_Apps/Smart_Campus_Data/Import_Data/User/User.xlsx', { cellText: false, cellFormula: false });
const sourceWorkbook = XLSX.readFile('D:/MBU_Apps/Smart_Campus_Data/MBU_Department (Responses).xlsx', { cellText: false, cellFormula: false });
const users = XLSX.utils.sheet_to_json(userWorkbook.Sheets.Template, { header: 1, defval: '' }).slice(1).filter(row => row[0]);
const sourceRows = XLSX.utils.sheet_to_json(sourceWorkbook.Sheets['Form Responses 1'], { header: 1, defval: '' }).slice(1).filter(row => row[2]);

for (const row of users) {
  const userTokens = normalizeNameTokens(row[0]);
  const matches = sourceRows.filter(sourceRow => {
    const sourceTokens = normalizeNameTokens(sourceRow[2]);
    return userTokens.length > 0 && sourceTokens.length > 0 && (
      userTokens.every(token => sourceTokens.includes(token)) ||
      sourceTokens.every(token => userTokens.includes(token))
    );
  });
  const existingEmail = (row[3] || '').toString().trim().toLowerCase();
  const emailMatches = existingEmail
    ? sourceRows.filter(sourceRow => (sourceRow[11] || '').toString().trim().toLowerCase() === existingEmail)
    : [];
  const distinctMatches = [...new Map([...matches, ...emailMatches].map(sourceRow => [
    `${sourceRow[4] || ''}|${sourceRow[11] || ''}`,
    sourceRow,
  ])).values()];
  console.log(JSON.stringify({
    name: row[0],
    count: distinctMatches.length,
    matches: distinctMatches.slice(0, 6).map(sourceRow => ({
      name: sourceRow[2], employeeId: sourceRow[4], designation: sourceRow[5],
      school: sourceRow[9], department: sourceRow[10], email: sourceRow[11],
    })),
  }));
}
