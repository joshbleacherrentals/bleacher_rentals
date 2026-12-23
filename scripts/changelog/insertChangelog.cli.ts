/**
 * Record in the target environment's ChangeLog table which releases it now has. The text of a release
 * ships with the app; this row says WHEN it got here, for the date on /changelog and the "New" badge.
 * Runs after migrations on merge to develop/staging/main.
 *
 * Idempotent: re-running inserts nothing. Never deletes or rewrites existing
 * rows, so a release already recorded in an environment keeps its
 * original released_at.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { readFileSync } from "node:fs";
import { changelogRows } from "../../src/features/changelog/util/changelogRows";
import { loadReleases } from "./loadReleases";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(2);
}

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
};

async function main() {
  const deployed = JSON.parse(readFileSync("package.json", "utf8")).version as string;

  const res = await fetch(`${url}/rest/v1/ChangeLog?select=version`, { headers });
  if (!res.ok) {
    console.error(`Failed to read ChangeLog: ${res.status} ${await res.text()}`);
    process.exit(1);
  }
  const existing = new Set(((await res.json()) as { version: string }[]).map((r) => r.version));

  const rows = changelogRows(loadReleases(), { deployed, existing });

  if (rows.length === 0) {
    console.log("✔ ChangeLog already up to date — nothing to insert.");
    return;
  }

  // Insert oldest first so released_at ordering matches version ordering.
  for (const row of rows) {
    const insert = await fetch(`${url}/rest/v1/ChangeLog`, {
      method: "POST",
      headers,
      body: JSON.stringify(row),
    });

    if (!insert.ok) {
      console.error(`Failed to insert ${row.version}: ${insert.status} ${await insert.text()}`);
      process.exit(1);
    }
    console.log(`✔ Inserted ${row.version}`);
  }

  console.log(`\nDone — ${rows.length} version(s) added.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
