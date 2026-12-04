/**
 * Move day folders (YYYY-MM-DD) older than BACKUP_KEEP_DAYS to the Shared Drive's trash. Drive
 * empties that trash 30 days later, so a mistake can still be undone until then. Folders with any
 * other name are never touched.
 *
 * Run with plain `node` (no npm ci): node scripts/dbBackup/pruneOldBackups.cli.ts
 * Env: GOOGLE_BACKUP_SA_KEY, BACKUP_DRIVE_ID, BACKUP_TODAY (YYYY-MM-DD), BACKUP_KEEP_DAYS
 */
import { getAccessToken, trashExpiredDayFolders } from "../../src/features/dbBackup/googleDrive.ts";

const rawKey = process.env.GOOGLE_BACKUP_SA_KEY;
const driveId = process.env.BACKUP_DRIVE_ID;
const today = process.env.BACKUP_TODAY;
const keepDays = Number(process.env.BACKUP_KEEP_DAYS);

if (!rawKey || !driveId || !today || !Number.isInteger(keepDays) || keepDays < 7) {
  // At least a week, so a typo (0, empty) can never trash every backup.
  console.error(
    "Usage: GOOGLE_BACKUP_SA_KEY=… BACKUP_DRIVE_ID=… BACKUP_TODAY=YYYY-MM-DD BACKUP_KEEP_DAYS=30 (>= 7) node pruneOldBackups.cli.ts",
  );
  process.exit(2);
}

const accessToken = await getAccessToken(JSON.parse(rawKey));
const trashed = await trashExpiredDayFolders({ accessToken, driveId, today, keepDays });
console.log(
  trashed.length === 0
    ? `No backup folders older than ${keepDays} days.`
    : `Moved ${trashed.length} folder(s) older than ${keepDays} days to the trash: ${trashed.join(", ")}`,
);
