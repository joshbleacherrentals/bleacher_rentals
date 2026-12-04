# Backups and how to restore them

`.github/workflows/db-backup.yaml` writes backups to the **DB Backups** Google Shared
Drive. This guide is also copied into every database backup as `RESTORE.md`, so it is there even if
GitHub is not.

## What is backed up

| File                     | When        | Holds                                                                             |
| ------------------------ | ----------- | --------------------------------------------------------------------------------- |
| `<date>_database.tar.gz` | every night | `roles.sql`, `schema.sql`, `data.sql`, `cron_jobs.sql`, `migrations/`, this guide |
| `<date>_storage.tar.gz`  | Sundays     | every file in Supabase Storage, as `<bucket>/<path>`                              |
| `<date>_code.bundle`     | Sundays     | the whole git repository, every branch and commit                                 |

`data.sql` holds the `public`, `auth` and `storage` schemas (storage = the file list, not the
files). Logins live in Clerk, not here: `Users.clerk_user_id` links each row back to its Clerk user.

**Not in any backup — keep these in the password manager:** the environment variables in Vercel,
Clerk, Stripe, QuickBooks, Google Cloud and PowerSync settings, and the Supabase Vault secrets
(`vault` schema, left out of the dump on purpose).

## Not encrypted, on purpose

The files are plain archives (decided Dec 2026): an encryption key that nobody touches for months
gets lost, and then every backup is unreadable. They hold every customer's details and every
driver's pay, so they are only as safe as the Shared Drive: keep its members to the owners, all on
passkeys.

## Unpack

```bash
mkdir restore storage
tar -xzf 2026-12-04_0717_database.tar.gz -C restore/
tar -xzf 2026-12-04_0717_storage.tar.gz -C storage/
git clone 2026-12-04_0717_code.bundle bleacher_rentals
```

## Restore the database into a new Supabase project

1. Create a new project in Supabase. Copy its **session pooler** connection string
   (Project Settings → Database → Connect).
2. Load everything in one transaction, with triggers off while the data goes in:

   ```bash
   psql "$NEW_DB_URL" --single-transaction --variable ON_ERROR_STOP=1 \
     --file restore/roles.sql \
     --file restore/schema.sql \
     --command 'SET session_replication_role = replica' \
     --file restore/data.sql
   psql "$NEW_DB_URL" --file restore/cron_jobs.sql
   ```

3. Tell the Supabase CLI the migrations are already applied, so `db push` does not rerun them:

   ```bash
   supabase link --project-ref <new-ref>
   supabase migration list   # then, for each one:
   supabase migration repair --status applied <version>
   ```

4. Recreate the Storage buckets (`supabase seed buckets --linked`), then upload the folders from
   `storage/` back into their buckets.
5. Point the app at the new project: update the Supabase URL and keys in Vercel and PowerSync, and
   the Clerk JWT template if it names the project.

## Test a restore every quarter

A backup nobody has restored is a guess. Each quarter, do steps 1–2 into a throwaway project and
check that a recent event is there, then delete the project. Delete old backups from the Drive at
the same time: the backup account can add files but cannot delete them, on purpose.
