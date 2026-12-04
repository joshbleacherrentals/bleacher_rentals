/**
 * Turn query rows into CSV for the backup's Google Sheets. Node built-ins only, like the rest of
 * this folder (the backup job never runs npm ci).
 */

export type Row = Record<string, unknown>;

/**
 * The rows of a `supabase db query -o json` result: a bare array for --linked, { rows } for
 * --local.
 */
export function rowsFromQueryJson(json: string): Row[] {
  const parsed = JSON.parse(json) as Row[] | { rows?: Row[] };
  const rows = Array.isArray(parsed) ? parsed : parsed.rows;
  if (!Array.isArray(rows)) throw new Error("Query JSON has no rows.");
  return rows;
}

const FORMULA_START = /^[=+\-@\t\r]/;
const NUMBER = /^-?\d+(\.\d+)?$/;

/**
 * One cell. Text that starts like a formula (= + - @) gets a leading apostrophe, which Sheets hides
 * and which keeps it text: a contact named "=HYPERLINK(…)" must not run as a formula in the sheet.
 * Negative numbers stay numbers.
 */
function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (typeof value === "string" && FORMULA_START.test(text) && !NUMBER.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The column names of a query, in order: its quoted aliases (`as "Event start"`). The CLI's JSON
 * sorts keys alphabetically, so the order has to come from the SQL itself.
 */
export function columnsFromSql(sql: string): string[] {
  const withoutComments = sql.replace(/--.*$/gm, "");
  return [...withoutComments.matchAll(/\bas\s+"([^"]+)"/gi)].map((match) => match[1]);
}

/**
 * CSV with a header row. The columns are `columns` in that order (else the first row's keys);
 * every row must have exactly those keys, so a renamed or added column fails loudly.
 */
export function rowsToCsv(rows: Row[], columns: string[] = Object.keys(rows[0] ?? {})): string {
  if (rows.length === 0) throw new Error("No rows to write.");
  const expected = [...columns].sort().join("|");
  const actual = Object.keys(rows[0]).sort().join("|");
  if (expected !== actual) {
    throw new Error(`Columns do not match the rows: expected ${columns.join(", ")}`);
  }
  const lines = [columns.map(cell).join(",")];
  for (const row of rows) lines.push(columns.map((column) => cell(row[column])).join(","));
  return lines.join("\r\n") + "\r\n";
}
