// A cell that starts with = + - @ would run as a formula in Excel, and student
// names are typed by students, so such cells are turned into plain text.
const cell = (value) => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
};
/** The BOM makes Excel read Urdu and other non-English names correctly. */
export const toCsv = (head, rows) => `\uFEFF${[head, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")}`;
