-- ============================================================================
-- The release window: a big release opens over the app once for each person.
-- This remembers the newest one a person got, so that it does not open again on another computer.
--
-- Nothing to backfill: null means none yet, so everyone sees the first announced release.
-- The self-row policy on Users already lets a person write it, like changelog_last_read_at.
-- ============================================================================

alter table public."Users"
  add column changelog_announcement_seen text;

comment on column public."Users".changelog_announcement_seen is
  'Version of the newest release shown to this person in the full-screen window, or opened by them. Null means none yet.';
