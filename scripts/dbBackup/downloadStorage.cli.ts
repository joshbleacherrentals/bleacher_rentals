/**
 * Copy every Supabase Storage file into a folder, for the nightly backup.
 *
 * Run with plain `node` (no npm ci): node scripts/dbBackup/downloadStorage.cli.ts <outDir>
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { backupAllStorage } from "../../src/features/dbBackup/supabaseStorage.ts";

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const outDir = process.argv[2];

if (!url || !serviceRoleKey || !outDir) {
  console.error(
    "Usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node downloadStorage.cli.ts <outDir>",
  );
  process.exit(2);
}

const result = await backupAllStorage({ url, serviceRoleKey }, outDir);
console.log(
  `Storage: ${result.files} files from ${result.buckets} buckets, ${(result.bytes / 1e6).toFixed(1)} MB.`,
);
// Not fatal: one odd file must not stop the backup of every other one. GitHub shows these
// "::warning::" lines on the run's page.
if (result.skipped.length > 0) {
  console.warn(
    `::warning::Skipped ${result.skipped.length} file(s) with unsafe names: ${result.skipped.join(", ")}`,
  );
}
if (result.failed.length > 0) {
  // An annotation shows one line only, so the list follows it in the log.
  console.warn(`::warning::${result.failed.length} Storage file(s) could not be downloaded.`);
  console.warn(result.failed.join("\n"));
}
// Nothing at all downloaded while files exist means something is wrong with access, not a file.
if (result.files === 0 && result.failed.length > 0) {
  console.error("Every Storage download failed.");
  process.exit(1);
}
