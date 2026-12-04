/**
 * Upload backup files into one day's folder of the backup Google Shared Drive.
 *
 * Run with plain `node` (no npm ci): node scripts/dbBackup/uploadToDrive.cli.ts <file>...
 * Each file keeps its own name, except a .csv, which becomes a Google Sheet without the
 * extension. The folder (BACKUP_FOLDER, YYYY-MM-DD) is created when missing.
 * Env: GOOGLE_BACKUP_SA_KEY (the service account's JSON key), BACKUP_DRIVE_ID, BACKUP_FOLDER
 */
import { basename } from "node:path";
import {
  findOrCreateDayFolder,
  getAccessToken,
  uploadToSharedDrive,
} from "../../src/features/dbBackup/googleDrive.ts";

const rawKey = process.env.GOOGLE_BACKUP_SA_KEY;
const driveId = process.env.BACKUP_DRIVE_ID;
const folder = process.env.BACKUP_FOLDER;
const files = process.argv.slice(2);

if (!rawKey || !driveId || !folder || files.length === 0) {
  console.error(
    "Usage: GOOGLE_BACKUP_SA_KEY=… BACKUP_DRIVE_ID=… BACKUP_FOLDER=YYYY-MM-DD node uploadToDrive.cli.ts <file>...",
  );
  process.exit(2);
}

const accessToken = await getAccessToken(JSON.parse(rawKey));
const parentId = await findOrCreateDayFolder({ accessToken, driveId, name: folder });
for (const filePath of files) {
  // A .csv becomes a Google Sheet, named without the extension.
  const asGoogleSheet = filePath.endsWith(".csv");
  const uploaded = await uploadToSharedDrive({
    accessToken,
    parentId,
    filePath,
    name: asGoogleSheet ? basename(filePath, ".csv") : basename(filePath),
    asGoogleSheet,
  });
  console.log(
    `Uploaded ${folder}/${uploaded.name}: ${(uploaded.size / 1e6).toFixed(1)} MB (Drive id ${uploaded.id}).`,
  );
}
