/**
 * Whether a save by this user may run the alert cascade (docs/specs/repair-work-tracker.md §4.7, D17).
 *
 * The cascade writes `Alerts` and `UserAlerts`, and the database lets only an administrator and an
 * account manager do that. A save by anyone else (a maintainer) would have those writes refused and
 * dropped with an error toast, so it skips the cascade; the nightly cron (`/api/cron/alerts`)
 * re-derives every alert from scratch.
 */
export function canWriteAlerts(params: { isAdmin: boolean; isAccountManager: boolean }): boolean {
  return params.isAdmin || params.isAccountManager;
}
