/**
 * Write the JSON of `supabase db query -o json` (read from stdin) as a CSV file, with the columns
 * in the order of the query's quoted aliases. Fails on an empty result: the signed-events sheet is
 * never legitimately empty, so empty means something broke.
 *
 * Run with plain `node` (no npm ci):
 *   supabase db query --linked -o json -f scripts/dbBackup/signedEvents.sql \
 *     | node scripts/dbBackup/queryToCsv.cli.ts scripts/dbBackup/signedEvents.sql out/<stamp>_signed_events.csv
 */
import { readFileSync, writeFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { columnsFromSql, rowsFromQueryJson, rowsToCsv } from "../../src/features/dbBackup/csv.ts";

const [sqlFile, outFile] = process.argv.slice(2);
if (!sqlFile || !outFile) {
  console.error("Usage: <query json on stdin> | node queryToCsv.cli.ts <query.sql> <out.csv>");
  process.exit(2);
}

const rows = rowsFromQueryJson(await text(process.stdin));
writeFileSync(outFile, rowsToCsv(rows, columnsFromSql(readFileSync(sqlFile, "utf8"))));
console.log(`Wrote ${rows.length} rows to ${outFile}.`);
