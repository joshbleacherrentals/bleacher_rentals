-- Per-user dashboard option: also show deleted bleachers on the grid (read-only).
-- Off by default, so nobody sees deleted bleachers until they ask for them.
ALTER TABLE public."DashboardFilterSettings"
  ADD COLUMN IF NOT EXISTS show_deleted_bleachers boolean NOT NULL DEFAULT false;
