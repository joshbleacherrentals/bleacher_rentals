import { column, Schema, Table } from "@powersync/web";
import { PowerSyncColsFor } from "./types";

export const ACCOUNT_MANAGERS_TABLE = "AccountManagers";
export const DASHBOARD_FILTER_SETTINGS_TABLE = "DashboardFilterSettings";
export const DRIVERS_TABLE = "Drivers";
export const USERS_TABLE = "Users";
export const WORK_TRACKERS_TABLE = "WorkTrackers";

const AccountManagersCols = {
  created_at: column.text,
  default_sales_office_uuid: column.text,
  is_active: column.integer,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"AccountManagers">;
const AccountManagers = new Table(AccountManagersCols, { indexes: { user_uuid: ["user_uuid"] } });

const MaintainersCols = {
  created_at: column.text,
  user_uuid: column.text,
  is_active: column.integer,
} satisfies PowerSyncColsFor<"Maintainers">;
const Maintainers = new Table(MaintainersCols, { indexes: { user_uuid: ["user_uuid"] } });

const AccountantsCols = {
  created_at: column.text,
  is_active: column.integer,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"Accountants">;
const Accountants = new Table(AccountantsCols, { indexes: { user_uuid: ["user_uuid"] } });

const DevelopersCols = {
  created_at: column.text,
  is_active: column.integer,
  user_uuid: column.text,
  auto_subscribe_to_new_tickets: column.integer,
} satisfies PowerSyncColsFor<"Developers">;
const Developers = new Table(DevelopersCols, { indexes: { user_uuid: ["user_uuid"] } });

const AddressesCols = {
  created_at: column.text,
  street: column.text,
  city: column.text,
  state_province: column.text,
  zip_postal: column.text,
  latitude: column.real,
  longitude: column.real,
  country: column.text,
  place_id: column.text,
} satisfies PowerSyncColsFor<"Addresses">;
const Addresses = new Table(AddressesCols);

const VenuesCols = {
  created_at: column.text,
  name: column.text,
  address_uuid: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
} satisfies PowerSyncColsFor<"Venues">;
const Venues = new Table(VenuesCols, {
  indexes: { address_uuid: ["address_uuid"] },
});

const BleachersCols = {
  created_at: column.text,
  bleacher_number: column.integer,
  bleacher_rows: column.integer,
  bleacher_seats: column.integer,
  bleacher_type_uuid: column.text,
  created_by: column.text,
  updated_at: column.text,
  updated_by: column.text,
  linxup_device_id: column.text,
  summer_account_manager_uuid: column.text,
  winter_account_manager_uuid: column.text,
  summer_home_base_uuid: column.text,
  winter_home_base_uuid: column.text,
  hitch_type: column.text,
  vin_number: column.text,
  tag_number: column.text,
  manufacturer: column.text,
  height_folded_ft: column.integer,
  gvwr: column.integer,
  trailer_length: column.integer,
  trailer_height_in: column.integer,
  trailer_length_in: column.integer,
  opening_direction: column.text,
  deleted: column.integer,
  nvis_pdf_path: column.text,
  zone_uuid: column.text,
  storage_location_uuid: column.text,
  model_uuid: column.text,
  asset_value_cents: column.integer,
} satisfies PowerSyncColsFor<"Bleachers">;
const Bleachers = new Table(BleachersCols, {
  indexes: {
    summer_account_manager_uuid: ["summer_account_manager_uuid"],
    winter_account_manager_uuid: ["winter_account_manager_uuid"],
    summer_home_base_uuid: ["summer_home_base_uuid"],
    winter_home_base_uuid: ["winter_home_base_uuid"],
    zone_uuid: ["zone_uuid"],
    storage_location_uuid: ["storage_location_uuid"],
  },
});

const BleacherAnnualInspectionsCols = {
  created_at: column.text,
  created_by: column.text,
  bleacher_uuid: column.text,
  inspected_on: column.text,
  next_due_on: column.text,
  document_path: column.text,
  notes: column.text,
} satisfies PowerSyncColsFor<"BleacherAnnualInspections">;
const BleacherAnnualInspections = new Table(BleacherAnnualInspectionsCols, {
  indexes: {
    bleacher_uuid: ["bleacher_uuid"],
    next_due_on: ["next_due_on"],
  },
});

const StorageLocationsCols = {
  created_at: column.text,
  name: column.text,
  address_uuid: column.text,
  contact_phone_number: column.text,
  gate_code: column.text,
  notes: column.text,
  deleted: column.integer,
} satisfies PowerSyncColsFor<"StorageLocations">;
const StorageLocations = new Table(StorageLocationsCols, {
  indexes: { address_uuid: ["address_uuid"] },
});

// Boolean status columns are declared as integer because PowerSync/SQLite has
// no boolean type -- they arrive as 0/1. They are only ever WRITTEN server-side
// (OAuth callback / status refresh) and read here, so the client never uploads
// an int into a Postgres boolean. The only column the client writes is
// `deleted_at` (soft delete), which is a nullable timestamp text.
const StripeConnectionsCols = {
  created_at: column.text,
  deleted_at: column.text,
  stripe_account_id: column.text,
  details_submitted: column.integer,
  charges_enabled: column.integer,
  payouts_enabled: column.integer,
  livemode: column.integer,
  stripe_business_name: column.text,
} satisfies PowerSyncColsFor<"StripeConnections">;
const StripeConnections = new Table(StripeConnectionsCols, {
  indexes: { stripe_account_id: ["stripe_account_id"] },
});

const ZonesCols = {
  created_at: column.text,
  display_name: column.text,
  description: column.text,
  photo_path: column.text,
} satisfies PowerSyncColsFor<"Zones">;
const Zones = new Table(ZonesCols);

const ZoneStateProvincesCols = {
  created_at: column.text,
  state_province: column.text,
  zone_uuid: column.text,
} satisfies PowerSyncColsFor<"ZoneStateProvinces">;
const ZoneStateProvinces = new Table(ZoneStateProvincesCols, {
  indexes: { zone_uuid: ["zone_uuid"] },
});

const AccountManagerZonesCols = {
  created_at: column.text,
  account_manager_uuid: column.text,
  zone_uuid: column.text,
  is_lead: column.integer,
} satisfies PowerSyncColsFor<"AccountManagerZones">;
const AccountManagerZones = new Table(AccountManagerZonesCols, {
  indexes: {
    account_manager_uuid: ["account_manager_uuid"],
    zone_uuid: ["zone_uuid"],
  },
});

const DriverZonesCols = {
  created_at: column.text,
  driver_uuid: column.text,
  zone_uuid: column.text,
} satisfies PowerSyncColsFor<"DriverZones">;
const DriverZones = new Table(DriverZonesCols, {
  indexes: {
    driver_uuid: ["driver_uuid"],
    zone_uuid: ["zone_uuid"],
  },
});

const BleacherEventsCols = {
  created_at: column.text,
  setup_text: column.text,
  setup_confirmed: column.integer,
  teardown_text: column.text,
  teardown_confirmed: column.integer,
  bleacher_uuid: column.text,
  event_uuid: column.text,
} satisfies PowerSyncColsFor<"BleacherEvents">;
const BleacherEvents = new Table(BleacherEventsCols, {
  indexes: {
    bleacher_uuid: ["bleacher_uuid"],
    event_uuid: ["event_uuid"],
  },
});

const BlocksCols = {
  created_at: column.text,
  text: column.text,
  date: column.text,
  bleacher_uuid: column.text,
  created_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"Blocks">;
const Blocks = new Table(BlocksCols, { indexes: { bleacher_uuid: ["bleacher_uuid"] } });

const EventsCols = {
  created_at: column.text,
  event_name: column.text,
  setup_start: column.text,
  event_start: column.text,
  event_end: column.text,
  teardown_end: column.text,
  total_seats: column.integer,
  seven_row: column.integer,
  ten_row: column.integer,
  fifteen_row: column.integer,
  lenient: column.integer,
  notes: column.text,
  must_be_clean: column.integer,
  hsl_hue: column.integer,
  goodshuffle_url: column.text,
  address_uuid: column.text,
  created_by_user_uuid: column.text,
  event_status: column.text,
  lost_reason: column.text,
  lost_reason_note: column.text,
  contract_revenue_cents: column.integer,
  booked_at: column.text,
  quote_sent_at: column.text,
  event_type_uuid: column.text,
  contact_uuid: column.text,
  internal_notes: column.text,
  // The website form submission the quote was created from (jsonb on the server, JSON text here).
  lead_submission: column.text,
  hide_lead_alert: column.integer,
  external_notes: column.text,
  sales_office_uuid: column.text,
  deleted: column.integer,
  invoice_number: column.integer,
  is_qbo: column.integer,
  // The salesperson's estimate that the client signs, a whole number 0-100; null = not set.
  signing_likelihood: column.integer,
  po_number: column.text,
  quote_valid_till: column.text,
  terms_and_conditions_uuid: column.text,
  tax_percent: column.real,
  tax_amount_cents: column.integer,
  is_tax_overridden: column.integer,
  finance_contact_uuid: column.text,
  // Written by the server (service role). The two timestamps are text locally.
  qbo_invoice_id: column.text,
  qbo_invoice_mismatch: column.integer,
  qbo_invoice_mismatch_reasons: column.text,
  qbo_invoice_checked_at: column.text,
  qbo_invoice_check_failed_at: column.text,
  content_hash: column.text,
  contract_hash: column.text,
  venue_uuid: column.text,
  pickup_instructions: column.text,
  dropoff_instructions: column.text,
  conversation_uuid: column.text,
} satisfies PowerSyncColsFor<"Events">;
const Events = new Table(EventsCols, {
  indexes: {
    created_by_user_uuid: ["created_by_user_uuid"],
    address_uuid: ["address_uuid"],
    venue_uuid: ["venue_uuid"],
  },
});

const HomeBasesCols = {
  created_at: column.text,
  home_base_name: column.text,
} satisfies PowerSyncColsFor<"HomeBases">;
const HomeBases = new Table(HomeBasesCols);

/**
 * The Sync Health columns of Drivers. Office roles get them on Drivers.* like
 * any other column; a developer with no office role syncs no Drivers rows at
 * all and gets them on `DriverSyncHealth` (br_powersync/config/sync_rules.yaml).
 */
type SyncHealthDriverColumn = "bucket_count" | "sync_version" | "bucket_count_reported_at";

const DriversCols = {
  created_at: column.text,
  /** @deprecated Whole-percent mirror of `tax_dec`, kept for shipped br_driver builds. */
  tax: column.integer,
  /** Tax rate in percent with 3 decimals (Quebec is 14.975). Postgres `numeric` -> SQLite real. */
  tax_dec: column.real,
  pay_rate_cents: column.integer,
  deadhead_cents: column.integer,
  setup_cents: column.integer,
  teardown_cents: column.integer,
  pay_currency: column.text,
  pay_per_unit: column.text,
  is_active: column.integer,
  account_manager_uuid: column.text,
  user_uuid: column.text,
  phone_number: column.text,
  address_uuid: column.text,
  license_photo_path: column.text,
  insurance_photo_path: column.text,
  medical_card_photo_path: column.text,
  vehicle_uuid: column.text,
  vendor_uuid: column.text,
  app_platform: column.text,
  app_version: column.text,
  app_version_reported_at: column.text,
  insurance_expires_on: column.text,
  license_expires_on: column.text,
  medical_card_expires_on: column.text,
  /** 1 when the Auto Work Trackers model must never give this driver a trip (Driver Data). */
  exclude_from_auto_work_trackers: column.integer,
  bucket_count: column.integer,
  sync_version: column.integer,
  bucket_count_reported_at: column.text,
} satisfies PowerSyncColsFor<"Drivers">;
const Drivers = new Table(DriversCols, {
  indexes: {
    account_manager_uuid: ["account_manager_uuid"],
    user_uuid: ["user_uuid"],
    address_uuid: ["address_uuid"],
    vehicle_uuid: ["vehicle_uuid"],
  },
});

const DriverPayRangesCols = {
  created_at: column.text,
  driver_uuid: column.text,
  min_value: column.integer,
  max_value: column.integer,
  rate: column.real, // numeric(10,2), dollars
} satisfies PowerSyncColsFor<"DriverPayRanges">;
const DriverPayRanges = new Table(DriverPayRangesCols, {
  indexes: { driver_uuid: ["driver_uuid"] },
});

// Sync Health (/dev-tools/sync-health). Client-side names for rows of "Drivers"
// and "Users" that the sync rules send to developers under an alias: a
// developer with no office role syncs neither table otherwise, and the alias
// keeps a developer who IS an office role from getting the same row twice with
// different columns. Read-only on the web.
const DriverSyncHealthCols = {
  user_uuid: column.text,
  app_version: column.text,
  app_platform: column.text,
  bucket_count: column.integer,
  sync_version: column.integer,
  bucket_count_reported_at: column.text,
} satisfies Pick<
  PowerSyncColsFor<"Drivers">,
  "user_uuid" | "app_version" | "app_platform" | SyncHealthDriverColumn
>;
const DriverSyncHealth = new Table(DriverSyncHealthCols);

const DriverSyncHealthUsersCols = {
  first_name: column.text,
  last_name: column.text,
} satisfies Pick<PowerSyncColsFor<"Users">, "first_name" | "last_name">;
const DriverSyncHealthUsers = new Table(DriverSyncHealthUsersCols);

const DashboardFilterSettingsCols = {
  created_at: column.text,
  updated_at: column.text,
  user_uuid: column.text,
  y_axis: column.text,
  summer_home_base_uuids: column.text,
  winter_home_base_uuids: column.text,
  rows: column.text,
  state_provinces: column.text,
  only_show_my_events: column.integer,
  optimization_mode: column.integer,
  show_address_tooltip: column.integer,
  show_distance_tooltip: column.integer,
  season: column.text,
  account_manager_uuid: column.text,
  rows_quick_filter: column.integer,
  zone_uuids: column.text,
  show_unassigned_zone: column.integer,
  hide_all_subrentals: column.integer,
  show_deleted_bleachers: column.integer,
} satisfies PowerSyncColsFor<"DashboardFilterSettings">;
const DashboardFilterSettings = new Table(DashboardFilterSettingsCols, {
  indexes: {
    user_uuid: ["user_uuid"],
    account_manager_uuid: ["account_manager_uuid"],
  },
});

const TasksCols = {
  created_at: column.text,
  name: column.text,
  description: column.text,
  type: column.text,
  status: column.text,
  created_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"Tasks">;
const Tasks = new Table(TasksCols, {
  indexes: {
    created_by_user_uuid: ["created_by_user_uuid"],
    type: ["type"],
    status: ["status"],
  },
});

const UsersCols = {
  first_name: column.text,
  last_name: column.text,
  email: column.text,
  phone: column.text,
  clerk_user_id: column.text,
  status_uuid: column.text,
  role: column.integer,
  avatar_image_url: column.text,
  is_admin: column.integer,
  is_viewer: column.integer,
  created_at: column.text,
  expo_push_token: column.text,
  changelog_last_read_at: column.text,
  changelog_announcement_seen: column.text,
  inspection_queue_last_seen_at: column.text,
} satisfies PowerSyncColsFor<"Users">;

const ChangeLogCols = {
  version: column.text,
  released_at: column.text,
  body_md: column.text,
} satisfies PowerSyncColsFor<"ChangeLog">;
const ChangeLog = new Table(ChangeLogCols);
const Users = new Table(UsersCols, { indexes: { status_uuid: ["status_uuid"] } });

const UserStatusesCols = {
  created_at: column.text,
  status: column.text,
} satisfies PowerSyncColsFor<"UserStatuses">;
const UserStatuses = new Table(UserStatusesCols);

const WorkTrackersCols = {
  created_at: column.text,
  date: column.text,
  // pickup_time/dropoff_time: legacy free-text columns, still required here because
  // PowerSyncColsFor is generated from the live Postgres schema and the column hasn't
  // been dropped yet. The web app no longer reads or writes them anywhere — only the
  // driver app still depends on them (kept in sync by the sync_work_tracker_time_text()
  // DB trigger). Safe to remove once that Postgres column is actually dropped.
  pickup_time: column.text,
  pickup_poc: column.text,
  pickup_poc_contact_uuid: column.text,
  dropoff_time: column.text,
  dropoff_poc: column.text,
  dropoff_poc_contact_uuid: column.text,
  pay_cents: column.integer,
  notes: column.text,
  internal_notes: column.text,
  pickup_address_uuid: column.text,
  dropoff_address_uuid: column.text,
  bleacher_uuid: column.text,
  actual_bleacher_uuid: column.text,
  bleacher_change_reason: column.text,
  // Snapshot of a finished trip (addresses, line items, inspections) as JSON
  // text, written by Postgres triggers for the driver app's Trip History —
  // see br_driver/docs/specs/sync-bucket-limit.md. Listed so the column map
  // stays exhaustive; the web app reads the live tables, not this.
  history_json: column.text,
  driver_uuid: column.text,
  user_uuid: column.text,
  status: column.text,
  released_at: column.text,
  accepted_at: column.text,
  started_at: column.text,
  completed_at: column.text,
  updated_at: column.text,
  pre_inspection_uuid: column.text,
  post_inspection_uuid: column.text,
  worktracker_group_uuid: column.text,
  work_tracker_type_uuid: column.text,
  distance_meters: column.integer,
  drive_minutes: column.integer,
  teardown_required: column.integer,
  pickup_instructions: column.text,
  setup_required: column.integer,
  dropoff_instructions: column.text,
  project_number: column.text,
  bol_number: column.text,
  created_by_user_uuid: column.text,
  pickup_time_mode: column.text,
  pickup_time_start: column.text,
  pickup_time_end: column.text,
  dropoff_time_mode: column.text,
  dropoff_time_start: column.text,
  dropoff_time_end: column.text,
  declined_at: column.text,
  abandoned_at: column.text,
  // Maintained by Postgres triggers, never written from the web app. The
  // driver app reads them for its event roster (br_driver spec
  // event-bleacher-roster.md).
  status_changed_at: column.text,
  dropoff_event_uuid: column.text,
  pickup_event_uuid: column.text,
  // A driver's day as a chain of trips (Auto Work Trackers). Null previous: starts from home.
  previous_work_tracker_uuid: column.text,
  planned_pickup_at: column.text,
  planned_dropoff_at: column.text,
  deadhead_in_distance_meters: column.integer,
  deadhead_in_drive_minutes: column.integer,
  return_home_distance_meters: column.integer,
  return_home_drive_minutes: column.integer,
  // "<zone uuid>|<week start>" when the Auto Work Trackers model made it; cleared on a modal save.
  auto_work_tracker_id: column.text,
  build_work_tracker_history: column.text,
  is_work_tracker_finished: column.integer,
} satisfies PowerSyncColsFor<"WorkTrackers">;
const WorkTrackers = new Table(WorkTrackersCols, {
  indexes: {
    pickup_address_uuid: ["pickup_address_uuid"],
    dropoff_address_uuid: ["dropoff_address_uuid"],
    bleacher_uuid: ["bleacher_uuid"],
    driver_uuid: ["driver_uuid"],
    previous_work_tracker_uuid: ["previous_work_tracker_uuid"],
    auto_work_tracker_id: ["auto_work_tracker_id"],
    user_uuid: ["user_uuid"],
    pre_inspection_uuid: ["pre_inspection_uuid"],
    post_inspection_uuid: ["post_inspection_uuid"],
    worktracker_group_uuid: ["worktracker_group_uuid"],
  },
});

const WorkTrackerGroupsCols = {
  created_at: column.text,
  week_start: column.text,
  week_end: column.text,
  driver_uuid: column.text,
  qbo_bill_id: column.text,
  status: column.text,
  is_paid: column.integer,
  bill_needs_update: column.integer,
} satisfies PowerSyncColsFor<"WorkTrackerGroups">;
const WorkTrackerGroups = new Table(WorkTrackerGroupsCols, {
  indexes: {
    driver_uuid: ["driver_uuid"],
    week_start: ["week_start"],
    status: ["status"],
  },
});

/**
 * One row per Save of a work tracker in a week that has a QuickBooks bill, made by an administrator
 * with a reason (docs/specs/work-tracker-billed-week-lock.md). The app writes the row open before
 * the Save and closes it after; `changes` and `bill_changed` are written by the database, and
 * `emailed_at` by the server. Nothing in the app reads it, so it is not in the sync rules.
 */
const WorkTrackerLockedEditsCols = {
  created_at: column.text,
  work_tracker_uuid: column.text,
  worktracker_group_uuid: column.text,
  edited_by_user_uuid: column.text,
  reason: column.text,
  changes: column.text,
  bill_changed: column.integer,
  closed_at: column.text,
  emailed_at: column.text,
} satisfies PowerSyncColsFor<"WorkTrackerLockedEdits">;
const WorkTrackerLockedEdits = new Table(WorkTrackerLockedEditsCols);

const WorkTrackerTypesCols = {
  created_at: column.text,
  display_name: column.text,
  is_deleted: column.integer,
  sort_order: column.integer,
  code: column.text,
} satisfies PowerSyncColsFor<"WorkTrackerTypes">;
const WorkTrackerTypes = new Table(WorkTrackerTypesCols);

const WorkTrackerLineItemsCols = {
  created_at: column.text,
  work_tracker_uuid: column.text,
  type: column.text,
  /** DEPRECATED - whole-unit mirror of qty_decimal, maintained by a Postgres trigger. */
  quantity: column.integer,
  /** SQLite has no DECIMAL; PowerSync casts the Postgres numeric(10,1) into a real. */
  qty_decimal: column.real,
  unit_amt_cents: column.integer,
  description: column.text,
  is_automatically_managed: column.integer,
} satisfies PowerSyncColsFor<"WorkTrackerLineItems">;
const WorkTrackerLineItems = new Table(WorkTrackerLineItemsCols, {
  indexes: { work_tracker_uuid: ["work_tracker_uuid"] },
});

const NotificationsCols = {
  created_at: column.text,
  user_id: column.text,
  title: column.text,
  body: column.text,
} satisfies PowerSyncColsFor<"Notifications">;
const Notifications = new Table(NotificationsCols, { indexes: { user_id: ["user_id"] } });

const ScorecardTargetsCols = {
  created_at: column.text,
  updated_at: column.text,
  account_manager_uuid: column.text,
  quotes_weekly: column.integer,
  quotes_quarterly: column.integer,
  quotes_annually: column.integer,
  sales_weekly: column.integer,
  sales_quarterly: column.integer,
  sales_annually: column.integer,
  value_of_sales_weekly_cents: column.integer,
  value_of_sales_quarterly_cents: column.integer,
  value_of_sales_annually_cents: column.integer,
  value_of_revenue_weekly_cents: column.integer,
  value_of_revenue_quarterly_cents: column.integer,
  value_of_revenue_annually_cents: column.integer,
  gross_margin_percent_weekly: column.integer,
  gross_margin_percent_quarterly: column.integer,
  gross_margin_percent_annually: column.integer,
} satisfies PowerSyncColsFor<"ScorecardTargets">;
const ScorecardTargets = new Table(ScorecardTargetsCols, {
  indexes: { account_manager_uuid: ["account_manager_uuid"] },
});

// The Auto Work Trackers model's settings: one row (id 'global'); null = the app's default.
const AutoWorkTrackerSettingsCols = {
  objective: column.text,
  employee_priority: column.text,
  employee_priority_minutes: column.integer,
  max_day_minutes: column.integer,
  setup_minutes: column.integer,
  teardown_minutes: column.integer,
  day_start_hour: column.integer,
  search_seconds: column.integer,
  updated_at: column.text,
  updated_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"AutoWorkTrackerSettings">;
const AutoWorkTrackerSettings = new Table(AutoWorkTrackerSettingsCols);

// The Auto Work Trackers run log: each Create run, each trip it planned (snapshot JSON as text),
// and the optional reasons people give for changing them.
const AutoWorkTrackerRunsCols = {
  created_at: column.text,
  created_by_user_uuid: column.text,
  zone_uuid: column.text,
  week_start: column.text,
  auto_work_tracker_id: column.text,
  app_version: column.text,
  commit_sha: column.text,
  settings: column.text,
  result: column.text,
  trips_created: column.integer,
  discarded_at: column.text,
  discarded_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"AutoWorkTrackerRuns">;
const AutoWorkTrackerRuns = new Table(AutoWorkTrackerRunsCols, {
  indexes: { auto_work_tracker_id: ["auto_work_tracker_id"] },
});

const AutoWorkTrackerRunTripsCols = {
  created_at: column.text,
  run_uuid: column.text,
  work_tracker_uuid: column.text,
  snapshot: column.text,
} satisfies PowerSyncColsFor<"AutoWorkTrackerRunTrips">;
const AutoWorkTrackerRunTrips = new Table(AutoWorkTrackerRunTripsCols, {
  indexes: { run_uuid: ["run_uuid"], work_tracker_uuid: ["work_tracker_uuid"] },
});

const AutoWorkTrackerFeedbackCols = {
  created_at: column.text,
  created_by_user_uuid: column.text,
  run_uuid: column.text,
  run_trip_uuid: column.text,
  work_tracker_uuid: column.text,
  kind: column.text,
  reason: column.text,
} satisfies PowerSyncColsFor<"AutoWorkTrackerFeedback">;
const AutoWorkTrackerFeedback = new Table(AutoWorkTrackerFeedbackCols, {
  indexes: { run_uuid: ["run_uuid"] },
});

// GPS proof of delivery per completed work tracker; written by the daily cron, read-only in the app.
const DeliveryProofsCols = {
  work_tracker_uuid: column.text,
  status: column.text,
  final: column.integer,
  checked_at: column.text,
  attempts: column.integer,
  bleacher_uuid: column.text,
  imei: column.text,
  dropoff_latitude: column.real,
  dropoff_longitude: column.real,
  evidence_kind: column.text,
  evidence_at: column.text,
  evidence_latitude: column.real,
  evidence_longitude: column.real,
  distance_meters: column.integer,
  evidence_place: column.text,
  evidence_until: column.text,
  gps_last_report_at: column.text,
  window_end: column.text,
} satisfies PowerSyncColsFor<"DeliveryProofs">;
const DeliveryProofs = new Table(DeliveryProofsCols, {
  indexes: { work_tracker_uuid: ["work_tracker_uuid"] },
});

// Address Backfill change log (admins): before/after of each address the backfill wrote, to revert a run.
const AddressBackfillChangesCols = {
  created_at: column.text,
  created_by_user_uuid: column.text,
  run_uuid: column.text,
  address_uuid: column.text,
  source: column.text,
  google_answer: column.text,
  before: column.text,
  after: column.text,
  reverted_at: column.text,
  reverted_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"AddressBackfillChanges">;
const AddressBackfillChanges = new Table(AddressBackfillChangesCols, {
  indexes: { run_uuid: ["run_uuid"], address_uuid: ["address_uuid"] },
});

const VendorsCols = {
  created_at: column.text,
  qbo_vendor_id: column.text,
  qbo_connection_uuid: column.text,
  display_name: column.text,
  is_active: column.integer,
  logo_url: column.text,
  ein: column.text,
  hst: column.text,
  address_uuid: column.text,
  phone: column.text,
  contact_name: column.text,
  contact_email: column.text,
  does_trailer_repair: column.integer,
  does_aluminum_welding: column.integer,
  does_mobile_repair: column.integer,
  is_parts_supplier: column.integer,
  status: column.text,
  notes: column.text,
  type: column.text,
} satisfies PowerSyncColsFor<"Vendors">;
const Vendors = new Table(VendorsCols, { indexes: { address_uuid: ["address_uuid"] } });

const BleacherUsersCols = {
  created_at: column.text,
  season: column.text,
  bleacher_uuid: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"BleacherUsers">;
const BleacherUsers = new Table(BleacherUsersCols, {
  indexes: { bleacher_uuid: ["bleacher_uuid"], user_uuid: ["user_uuid"] },
});

const AlertsCols = {
  created_at: column.text,
  entity_uuid: column.text,
  entity_type: column.text,
  title: column.text,
  message: column.text,
  entity_description: column.text,
} satisfies PowerSyncColsFor<"Alerts">;
const Alerts = new Table(AlertsCols, {
  indexes: { entity_uuid: ["entity_uuid"] },
});

const UserAlertsCols = {
  created_at: column.text,
  user_uuid: column.text,
  alert_uuid: column.text,
  dismissed: column.integer,
  dismissed_until: column.text,
} satisfies PowerSyncColsFor<"UserAlerts">;
const UserAlerts = new Table(UserAlertsCols, {
  indexes: { user_uuid: ["user_uuid"], alert_uuid: ["alert_uuid"] },
});

// BlueBook
const BlueBookCols = {
  name: column.text,
  link: column.text,
  document_path: column.text,
  description: column.text,
  is_active: column.integer,
  region: column.text,
  sort_order: column.integer,
  created_at: column.text,
  updated_at: column.text,
} satisfies PowerSyncColsFor<"BlueBook">;
const BlueBook = new Table(BlueBookCols);

const DriverUnavailabilityCols = {
  driver_uuid: column.text,
  date_unavailable: column.text,
  updated_at: column.text,
} satisfies PowerSyncColsFor<"DriverUnavailability">;
const DriverUnavailability = new Table(DriverUnavailabilityCols, {
  indexes: { driver_uuid: ["driver_uuid"] },
});

const WorkTrackerInspectionsCols = {
  created_at: column.text,
  bleacher_uuid: column.text,
  walk_around_complete: column.integer,
  issues_found: column.integer,
  issue_description: column.text,
  answers_json: column.text,
} satisfies PowerSyncColsFor<"WorkTrackerInspections">;
const WorkTrackerInspections = new Table(WorkTrackerInspectionsCols);

const InspectionQuestionsCols = {
  question_text: column.text,
  required: column.integer,
  question_type: column.text,
  is_active: column.integer,
  sort_order: column.integer,
} satisfies PowerSyncColsFor<"InspectionQuestions">;
const InspectionQuestions = new Table(InspectionQuestionsCols, {
  indexes: { sort_order: ["sort_order"] },
});

const DamageReportsCols = {
  inspection_uuid: column.text,
  bleacher_uuid: column.text,
  is_safe_to_sit: column.integer,
  is_safe_to_haul: column.integer,
  seat_damage: column.text,
  haul_damage: column.text,
  note: column.text,
  created_at: column.text,
  resolved_at: column.text,
  maintenance_event_uuid: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  photos_uploaded: column.integer,
  // A driver's claim that the damage is gone. Not a resolve — the report stays
  // open until someone here closes it (see the Mark as Resolved button on the
  // damage reports page).
  fixed_by_driver: column.integer,
  fixed_at: column.text,
  fixed_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"DamageReports">;
const DamageReports = new Table(DamageReportsCols, {
  indexes: { bleacher_uuid: ["bleacher_uuid"], maintenance_event_uuid: ["maintenance_event_uuid"] },
});

const DamageReportAcknowledgementsCols = {
  damage_report_uuid: column.text,
  inspection_uuid: column.text,
  work_tracker_uuid: column.text,
  acknowledged_by_user_uuid: column.text,
  created_at: column.text,
  deleted: column.integer,
  report_resolved_at: column.text,
} satisfies PowerSyncColsFor<"DamageReportAcknowledgements">;
const DamageReportAcknowledgements = new Table(DamageReportAcknowledgementsCols, {
  indexes: { damage_report_uuid: ["damage_report_uuid"] },
});

const DamageReportPhotosCols = {
  created_at: column.text,
  damage_report_uuid: column.text,
  photo_path: column.text,
  thumbnail: column.text,
  upload_status: column.text,
} satisfies PowerSyncColsFor<"DamageReportPhotos">;
const DamageReportPhotos = new Table(DamageReportPhotosCols, {
  indexes: { damage_report_uuid: ["damage_report_uuid"] },
});

const MaintenanceEventsCols = {
  event_name: column.text,
  event_start: column.text,
  event_end: column.text,
  cost_cents: column.integer,
  address_uuid: column.text,
  notes: column.text,
  created_by_user_uuid: column.text,
  created_at: column.text,
  deleted: column.integer,
  vendor_uuid: column.text,
  invoice_number: column.text,
  status: column.text,
  completed_at: column.text,
  currency: column.text,
  zone_uuid: column.text,
} satisfies PowerSyncColsFor<"MaintenanceEvents">;
const MaintenanceEvents = new Table(MaintenanceEventsCols, {
  indexes: {
    address_uuid: ["address_uuid"],
    created_by_user_uuid: ["created_by_user_uuid"],
    vendor_uuid: ["vendor_uuid"],
    zone_uuid: ["zone_uuid"],
  },
});

const MaintenanceLineItemsCols = {
  created_at: column.text,
  maintenance_event_uuid: column.text,
  bleacher_uuid: column.text,
  damage_category_uuid: column.text,
  severity: column.text,
  description: column.text,
  labor_cents: column.integer,
  parts_cents: column.integer,
  tax_cents: column.integer,
  freight_cents: column.integer,
  credit_card_fee_cents: column.integer,
  welding: column.integer,
  deleted: column.integer,
} satisfies PowerSyncColsFor<"MaintenanceLineItems">;
const MaintenanceLineItems = new Table(MaintenanceLineItemsCols, {
  indexes: {
    maintenance_event_uuid: ["maintenance_event_uuid"],
    bleacher_uuid: ["bleacher_uuid"],
    damage_category_uuid: ["damage_category_uuid"],
  },
});

const MaintenanceBudgetsCols = {
  created_at: column.text,
  year: column.integer,
  currency: column.text,
  amount_cents: column.integer,
} satisfies PowerSyncColsFor<"MaintenanceBudgets">;
const MaintenanceBudgets = new Table(MaintenanceBudgetsCols);

// docs/specs/parts-inventory-tables.md: the categories of spare parts and the on-hand parts.
// Synced to admin and maintainer only; there is no column for a total (D1).
const PartCategoriesCols = {
  created_at: column.text,
  name: column.text,
  is_active: column.integer,
} satisfies PowerSyncColsFor<"PartCategories">;
const PartCategories = new Table(PartCategoriesCols);

const PartsInventoryCols = {
  created_at: column.text,
  zone_uuid: column.text,
  driver_uuid: column.text,
  part_category_uuid: column.text,
  part_description: column.text,
  quantity: column.integer,
  unit_cost_cents: column.integer,
  currency: column.text,
  notes: column.text,
  deleted: column.integer,
} satisfies PowerSyncColsFor<"PartsInventory">;
const PartsInventory = new Table(PartsInventoryCols);

const DamageCategoriesCols = {
  created_at: column.text,
  name: column.text,
  is_active: column.integer,
} satisfies PowerSyncColsFor<"DamageCategories">;
const DamageCategories = new Table(DamageCategoriesCols);

const DamageReportCategoriesCols = {
  created_at: column.text,
  damage_report_uuid: column.text,
  damage_category_uuid: column.text,
  report_resolved_at: column.text,
} satisfies PowerSyncColsFor<"DamageReportCategories">;
const DamageReportCategories = new Table(DamageReportCategoriesCols, {
  indexes: {
    damage_report_uuid: ["damage_report_uuid"],
    damage_category_uuid: ["damage_category_uuid"],
  },
});

const BleacherMaintEventsCols = {
  bleacher_uuid: column.text,
  maintenance_event_uuid: column.text,
  created_at: column.text,
} satisfies PowerSyncColsFor<"BleacherMaintEvents">;
const BleacherMaintEvents = new Table(BleacherMaintEventsCols, {
  indexes: { bleacher_uuid: ["bleacher_uuid"], maintenance_event_uuid: ["maintenance_event_uuid"] },
});

const DriverScorecardStatsPerDriverCols = {
  driver_uuid: column.text,
  year: column.integer,
  distance_meters: column.integer,
  drive_minutes: column.integer,
  pay_cents: column.integer,
  trip_count: column.integer,
  last_updated: column.text,
} satisfies PowerSyncColsFor<"DriverScorecardStatsPerDriver">;
const DriverScorecardStatsPerDriver = new Table(DriverScorecardStatsPerDriverCols, {
  indexes: { driver_uuid: ["driver_uuid"], year: ["year"] },
});

const DriverScoreCardStatsCols = {
  year: column.integer,
  key: column.text,
  value: column.integer,
  last_updated: column.text,
} satisfies PowerSyncColsFor<"DriverScoreCardStats">;
const DriverScoreCardStats = new Table(DriverScoreCardStatsCols, {
  indexes: { key: ["key"], year: ["year"] },
});

// =====================
// Roadmap
// =====================
const RoadmapQuartersCols = {
  created_at: column.text,
  year: column.integer,
  quarter: column.integer,
} satisfies PowerSyncColsFor<"RoadmapQuarters">;
const RoadmapQuarters = new Table(RoadmapQuartersCols, {
  indexes: { year: ["year"] },
});

const RoadmapSprintsCols = {
  created_at: column.text,
  quarter_id: column.text,
  sprint_number: column.integer,
  start_date: column.text,
  end_date: column.text,
} satisfies PowerSyncColsFor<"RoadmapSprints">;
const RoadmapSprints = new Table(RoadmapSprintsCols, {
  indexes: {
    quarter_id: ["quarter_id"],
    start_date: ["start_date"],
  },
});

const RoadmapFeaturesCols = {
  created_at: column.text,
  completed_at: column.text,
  deleted_at: column.text,
  quarter_id: column.text,
  title: column.text,
  description: column.text,
  status: column.text,
  sort_order: column.integer,
} satisfies PowerSyncColsFor<"RoadmapFeatures">;
const RoadmapFeatures = new Table(RoadmapFeaturesCols, {
  indexes: {
    quarter_id: ["quarter_id"],
    status: ["status"],
    deleted_at: ["deleted_at"],
  },
});

const RoadmapFeatureSprintLabelsCols = {
  created_at: column.text,
  feature_id: column.text,
  sprint_id: column.text,
} satisfies PowerSyncColsFor<"RoadmapFeatureSprintLabels">;
const RoadmapFeatureSprintLabels = new Table(RoadmapFeatureSprintLabelsCols, {
  indexes: {
    feature_id: ["feature_id"],
    sprint_id: ["sprint_id"],
  },
});

const RoadmapTasksCols = {
  created_at: column.text,
  completed_at: column.text,
  deleted_at: column.text,
  sprint_id: column.text,
  feature_id: column.text,
  title: column.text,
  description: column.text,
  status: column.text,
  sort_order: column.integer,
  created_by_user_uuid: column.text,
  is_backlog: column.integer,
  developer_uuid: column.text,
  conversation_uuid: column.text,
} satisfies PowerSyncColsFor<"RoadmapTasks">;
const RoadmapTasks = new Table(RoadmapTasksCols, {
  indexes: {
    sprint_id: ["sprint_id"],
    feature_id: ["feature_id"],
    status: ["status"],
  },
});

const RoadmapAttachmentsCols = {
  created_at: column.text,
  parent_type: column.text,
  parent_id: column.text,
  storage_bucket: column.text,
  storage_path: column.text,
  file_name: column.text,
  mime_type: column.text,
  file_size_bytes: column.integer,
  uploaded_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"RoadmapAttachments">;
const RoadmapAttachments = new Table(RoadmapAttachmentsCols, {
  indexes: {
    parent: ["parent_type", "parent_id"],
  },
});

const RoadmapTaskSubscriptionsCols = {
  task_id: column.text,
  user_uuid: column.text,
  created_at: column.text,
} satisfies PowerSyncColsFor<"RoadmapTaskSubscriptions">;
const RoadmapTaskSubscriptions = new Table(RoadmapTaskSubscriptionsCols, {
  indexes: {
    task_id: ["task_id"],
    user_uuid: ["user_uuid"],
  },
});

const RoadmapTaskMessagesCols = {
  task_id: column.text,
  user_uuid: column.text,
  body: column.text,
  created_at: column.text,
  is_system: column.integer,
} satisfies PowerSyncColsFor<"RoadmapTaskMessages">;
const RoadmapTaskMessages = new Table(RoadmapTaskMessagesCols, {
  indexes: {
    task_id: ["task_id"],
  },
});

const RoadmapTaskMessageReadReceiptsCols = {
  message_id: column.text,
  user_uuid: column.text,
  read_at: column.text,
} satisfies PowerSyncColsFor<"RoadmapTaskMessageReadReceipts">;
const RoadmapTaskMessageReadReceipts = new Table(RoadmapTaskMessageReadReceiptsCols, {
  indexes: {
    message_id: ["message_id"],
    user_uuid: ["user_uuid"],
  },
});

const RoadmapTaskTypingIndicatorsCols = {
  task_id: column.text,
  user_uuid: column.text,
  is_typing: column.integer,
  updated_at: column.text,
} satisfies PowerSyncColsFor<"RoadmapTaskTypingIndicators">;
const RoadmapTaskTypingIndicators = new Table(RoadmapTaskTypingIndicatorsCols, {
  indexes: {
    task_id: ["task_id"],
  },
});

// =====================
// Send Quotes
// =====================
const BleacherModelsCols = {
  created_at: column.text,
  name: column.text,
} satisfies PowerSyncColsFor<"BleacherModels">;
const BleacherModels = new Table(BleacherModelsCols);

const BleacherTypesCols = {
  created_at: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  description: column.text,
  name: column.text,
  roof_type: column.text,
  row_count: column.integer,
} satisfies PowerSyncColsFor<"BleacherTypes">;
const BleacherTypes = new Table(BleacherTypesCols);

const CompaniesCols = {
  billing_address_uuid: column.text,
  company_name: column.text,
  created_at: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  email: column.text,
  notes: column.text,
  phone: column.text,
  shipping_address_uuid: column.text,
} satisfies PowerSyncColsFor<"Companies">;
const Companies = new Table(CompaniesCols, {
  indexes: {
    billing_address_uuid: ["billing_address_uuid"],
    shipping_address_uuid: ["shipping_address_uuid"],
  },
});

const ContactsCols = {
  company_uuid: column.text,
  created_at: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  email: column.text,
  first_name: column.text,
  last_name: column.text,
  notes: column.text,
  phone: column.text,
  preferred_language: column.text,
  default_venue_uuid: column.text,
  // Which address's Gmail history the server has saved (see 20261209120000). Server-written only.
  emails_pulled_address: column.text,
  emails_pulled_at: column.text,
} satisfies PowerSyncColsFor<"Contacts">;
const Contacts = new Table(ContactsCols, {
  indexes: { company_uuid: ["company_uuid"], default_venue_uuid: ["default_venue_uuid"] },
});

// Calls and texts from Allô, written only by the server (see 20261207120000). Read-only here.
const AlloCommunicationsCols = {
  created_at: column.text,
  updated_at: column.text,
  allo_id: column.text,
  kind: column.text,
  direction: column.text,
  occurred_at: column.text,
  allo_line_e164: column.text,
  counterparty_e164: column.text,
  handled_by_allo_user_id: column.text,
  handled_by_name: column.text,
  handled_by_email: column.text,
  call_result: column.text,
  duration_seconds: column.integer,
  recording_duration_seconds: column.integer,
  summary: column.text,
  transcript: column.text, // jsonb, arrives as JSON text
  recording_storage_path: column.text,
  content: column.text,
  sms_status: column.text,
  message_type: column.text,
  raw: column.text, // jsonb, arrives as JSON text
} satisfies PowerSyncColsFor<"AlloCommunications">;
const AlloCommunications = new Table(AlloCommunicationsCols, {
  indexes: { counterparty: ["counterparty_e164", "occurred_at"] },
});

const AlloCommunicationAttachmentsCols = {
  created_at: column.text,
  allo_communication_uuid: column.text,
  file_name: column.text,
  content_type: column.text,
  file_size_bytes: column.integer,
  storage_path: column.text,
} satisfies PowerSyncColsFor<"AlloCommunicationAttachments">;
const AlloCommunicationAttachments = new Table(AlloCommunicationAttachmentsCols, {
  indexes: { allo_communication_uuid: ["allo_communication_uuid"] },
});

const EmailMessagesCols = {
  created_at: column.text,
  mailbox: column.text,
  google_message_id: column.text,
  google_id: column.text,
  google_thread_id: column.text,
  google_in_reply_to: column.text,
  google_references: column.text,
  from_address: column.text,
  to_addresses: column.text,
  cc_addresses: column.text,
  subject: column.text,
  date: column.text,
  snippet: column.text,
  direction: column.text,
  status: column.text,
  error_text: column.text,
  email_message_details_uuid: column.text,
  // A draft (status 'draft'): its writer, and what the box holds that the columns above do not.
  // Only the writer's own drafts sync to them; nobody else's ever do.
  draft_owner_uuid: column.text,
  draft_text: column.text,
  draft_bcc: column.text,
  draft_mode: column.text,
  draft_signature: column.integer,
} satisfies PowerSyncColsFor<"EmailMessages">;
const EmailMessages = new Table(EmailMessagesCols, {
  indexes: { google_message_id: ["google_message_id"], google_id: ["google_id"] },
});

const ContactEmailMessagesCols = {
  created_at: column.text,
  contact_uuid: column.text,
  email_message_uuid: column.text,
} satisfies PowerSyncColsFor<"ContactEmailMessages">;
const ContactEmailMessages = new Table(ContactEmailMessagesCols, {
  indexes: { contact_uuid: ["contact_uuid"], email_message_uuid: ["email_message_uuid"] },
});

// EmailMessageDetails (an email's body) is not synced: bodies are big and would grow every
// browser's database without end. It is read straight from Supabase (useEmailBody).

const EmailMessageAttachmentsCols = {
  created_at: column.text,
  email_message_uuid: column.text,
  part_id: column.text,
  file_name: column.text,
  content_type: column.text,
  size_bytes: column.integer,
  content_id: column.text,
  is_inline: column.integer,
  // A file uploaded for a draft: where it is stored, and its writer (the only one it syncs to).
  storage_path: column.text,
  draft_owner_uuid: column.text,
} satisfies PowerSyncColsFor<"EmailMessageAttachments">;
const EmailMessageAttachments = new Table(EmailMessageAttachmentsCols, {
  indexes: { email_message_uuid: ["email_message_uuid"] },
});

const BlockedCustomerEmailsCols = {
  created_at: column.text,
  updated_at: column.text,
  created_by_user_uuid: column.text,
  email: column.text,
} satisfies PowerSyncColsFor<"BlockedCustomerEmails">;
const BlockedCustomerEmails = new Table(BlockedCustomerEmailsCols);

const EventAttachmentsCols = {
  created_at: column.text,
  event_uuid: column.text,
  file_name: column.text,
  storage_path: column.text,
  uploaded_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"EventAttachments">;
const EventAttachments = new Table(EventAttachmentsCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

const EventChangeLogCols = {
  action_type: column.text,
  changed_at: column.text,
  changed_by_user_uuid: column.text,
  event_uuid: column.text,
  field_name: column.text,
  next_value: column.text,
  prev_value: column.text,
} satisfies PowerSyncColsFor<"EventChangeLog">;
const EventChangeLog = new Table(EventChangeLogCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

const EventLineItemsCols = {
  bleacher_type_uuid: column.text,
  created_at: column.text,
  created_by_user_uuid: column.text,
  currency: column.text,
  deleted: column.integer,
  description: column.text,
  event_uuid: column.text,
  header: column.text,
  is_price_overridden: column.integer,
  is_template: column.integer,
  quantity: column.integer,
  value_cents: column.integer,
} satisfies PowerSyncColsFor<"EventLineItems">;
const EventLineItems = new Table(EventLineItemsCols, {
  indexes: { event_uuid: ["event_uuid"], bleacher_type_uuid: ["bleacher_type_uuid"] },
});

const EventMessageReadReceiptsCols = {
  message_id: column.text,
  read_at: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"EventMessageReadReceipts">;
const EventMessageReadReceipts = new Table(EventMessageReadReceiptsCols, {
  indexes: { message_id: ["message_id"], user_uuid: ["user_uuid"] },
});

const EventMessageMentionsCols = {
  created_at: column.text,
  mentioned_user_uuid: column.text,
  message_id: column.text,
} satisfies PowerSyncColsFor<"EventMessageMentions">;
const EventMessageMentions = new Table(EventMessageMentionsCols, {
  indexes: { message_id: ["message_id"], mentioned_user_uuid: ["mentioned_user_uuid"] },
});

const EventMessagesCols = {
  body: column.text,
  created_at: column.text,
  edited_at: column.text,
  event_uuid: column.text,
  is_system: column.integer,
  reply_to_message_id: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"EventMessages">;
const EventMessages = new Table(EventMessagesCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

const EventSubscriptionsCols = {
  created_at: column.text,
  event_uuid: column.text,
  unread: column.integer,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"EventSubscriptions">;
const EventSubscriptions = new Table(EventSubscriptionsCols, {
  indexes: { event_uuid: ["event_uuid"], user_uuid: ["user_uuid"] },
});

const EventTypesCols = {
  created_at: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  name: column.text,
} satisfies PowerSyncColsFor<"EventTypes">;
const EventTypes = new Table(EventTypesCols);

const EventTypingIndicatorsCols = {
  event_uuid: column.text,
  is_typing: column.integer,
  updated_at: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"EventTypingIndicators">;
const EventTypingIndicators = new Table(EventTypingIndicatorsCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

// Conversations (docs/specs/conversations-01-internal-chat.md). An event's conversation has the
// event's id. Conversations and messages are soft-deleted only (deleted_at).
const ConversationsCols = {
  created_at: column.text,
  kind: column.text,
} satisfies PowerSyncColsFor<"Conversations">;
const Conversations = new Table(ConversationsCols);

const ConversationMessagesCols = {
  body: column.text,
  conversation_uuid: column.text,
  created_at: column.text,
  deleted_at: column.text,
  edited_at: column.text,
  gif_height: column.integer,
  gif_slug: column.text,
  gif_title: column.text,
  gif_url: column.text,
  gif_width: column.integer,
  is_system: column.integer,
  reply_to_message_id: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"ConversationMessages">;
const ConversationMessages = new Table(ConversationMessagesCols, {
  indexes: { conversation_uuid: ["conversation_uuid"] },
});

const ConversationMessageAttachmentsCols = {
  content_type: column.text,
  created_at: column.text,
  deleted_at: column.text,
  file_name: column.text,
  height: column.integer,
  message_id: column.text,
  size_bytes: column.integer,
  storage_path: column.text,
  user_uuid: column.text,
  width: column.integer,
} satisfies PowerSyncColsFor<"ConversationMessageAttachments">;
const ConversationMessageAttachments = new Table(ConversationMessageAttachmentsCols, {
  indexes: { message_id: ["message_id"] },
});

const ConversationMessageMentionsCols = {
  created_at: column.text,
  mentioned_user_uuid: column.text,
  message_id: column.text,
} satisfies PowerSyncColsFor<"ConversationMessageMentions">;
const ConversationMessageMentions = new Table(ConversationMessageMentionsCols, {
  indexes: { message_id: ["message_id"], mentioned_user_uuid: ["mentioned_user_uuid"] },
});

const ConversationMessageReactionsCols = {
  created_at: column.text,
  deleted_at: column.text,
  emoji: column.text,
  message_id: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"ConversationMessageReactions">;
const ConversationMessageReactions = new Table(ConversationMessageReactionsCols, {
  indexes: { message_id: ["message_id"] },
});

const ConversationMessageReadReceiptsCols = {
  message_id: column.text,
  read_at: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"ConversationMessageReadReceipts">;
const ConversationMessageReadReceipts = new Table(ConversationMessageReadReceiptsCols, {
  indexes: { message_id: ["message_id"], user_uuid: ["user_uuid"] },
});

const ConversationSubscriptionsCols = {
  conversation_uuid: column.text,
  created_at: column.text,
  notify: column.text,
  unread: column.integer,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"ConversationSubscriptions">;
const ConversationSubscriptions = new Table(ConversationSubscriptionsCols, {
  indexes: { conversation_uuid: ["conversation_uuid"], user_uuid: ["user_uuid"] },
});

const ConversationTypingIndicatorsCols = {
  conversation_uuid: column.text,
  is_typing: column.integer,
  updated_at: column.text,
  user_uuid: column.text,
} satisfies PowerSyncColsFor<"ConversationTypingIndicators">;
const ConversationTypingIndicators = new Table(ConversationTypingIndicatorsCols, {
  indexes: { conversation_uuid: ["conversation_uuid"] },
});

const PaymentInstallmentsCols = {
  amount_cents: column.integer,
  percentage_bps: column.integer,
  created_at: column.text,
  currency: column.text,
  due_date: column.text,
  due_on_signing: column.integer,
  event_uuid: column.text,
} satisfies PowerSyncColsFor<"PaymentInstallments">;
const PaymentInstallments = new Table(PaymentInstallmentsCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

const PriceDurationsCols = {
  created_at: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  max_days: column.integer,
  min_days: column.integer,
  name: column.text,
} satisfies PowerSyncColsFor<"PriceDurations">;
const PriceDurations = new Table(PriceDurationsCols);

const PricesCols = {
  bleacher_type_uuid: column.text,
  created_at: column.text,
  created_by_user_uuid: column.text,
  currency: column.text,
  deleted: column.integer,
  event_type_uuid: column.text,
  price_cents: column.integer,
  price_duration_uuid: column.text,
} satisfies PowerSyncColsFor<"Prices">;
const Prices = new Table(PricesCols, {
  indexes: {
    bleacher_type_uuid: ["bleacher_type_uuid"],
    event_type_uuid: ["event_type_uuid"],
    price_duration_uuid: ["price_duration_uuid"],
  },
});

const TermsAndConditionsCols = {
  name: column.text,
  html_content: column.text,
  created_at: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  is_default: column.integer,
} satisfies PowerSyncColsFor<"TermsAndConditions">;
const TermsAndConditions = new Table(TermsAndConditionsCols);

const PaymentHistoryCols = {
  event_uuid: column.text,
  installment_id: column.text,
  // What the client was paying for, as of the payment. Historical: unlike
  // installment_id it is never re-pointed when a schedule is rebuilt.
  intended_installment_id: column.text,
  amount_cents: column.integer,
  currency: column.text,
  status: column.text,
  stripe_payment_intent_id: column.text,
  stripe_checkout_session_id: column.text,
  stripe_connection_uuid: column.text,
  stripe_receipt_url: column.text,
  payment_method_type: column.text,
  payer_name: column.text,
  payer_email: column.text,
  notes: column.text,
  paid_at: column.text,
  created_at: column.text,
  // Who wrote the row — the webhook or a person. Not inferred from
  // payment_method_type, which says "card" on every legacy Stripe row.
  entry_source: column.text,
  recorded_by_user_uuid: column.text,
  // Check number, ACH trace, terminal auth code; for Stripe rows, the method
  // Stripe reported.
  reference: column.text,
  // Soft delete (docs/specs/accountant-quotes-07-payments-soft-delete-db.md): a row is
  // deleted when deleted_at is set. Only a manual row can be, with its author and a reason,
  // and a deleted row is frozen. Nothing reads these before specs 08 and 09.
  deleted_at: column.text,
  deleted_by_user_uuid: column.text,
  delete_reason: column.text,
} satisfies PowerSyncColsFor<"PaymentHistory">;
const PaymentHistory = new Table(PaymentHistoryCols, {
  indexes: { event_uuid: ["event_uuid"], installment_id: ["installment_id"] },
});

const ContractSignaturesCols = {
  event_uuid: column.text,
  terms_and_conditions_uuid: column.text,
  signer_name: column.text,
  signed_at: column.text,
  signed_pdf_path: column.text,
  status: column.text,
  invalidated_at: column.text,
  created_at: column.text,
  signed_contract_hash: column.text,
} satisfies PowerSyncColsFor<"ContractSignatures">;
const ContractSignatures = new Table(ContractSignaturesCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

const EventFilesCols = {
  event_uuid: column.text,
  file_name: column.text,
  storage_path: column.text,
  mime_type: column.text,
  file_size_bytes: column.integer,
  source: column.text,
  uploaded_by: column.text,
  created_at: column.text,
} satisfies PowerSyncColsFor<"EventFiles">;
const EventFiles = new Table(EventFilesCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

const SalesOfficesCols = {
  address_uuid: column.text,
  created_at: column.text,
  created_by_user_uuid: column.text,
  deleted: column.integer,
  hst_number: column.text,
  name: column.text,
  payment_info: column.text,
  phone: column.text,
  quickbook_uuid: column.text,
  stripe_connection_uuid: column.text,
} satisfies PowerSyncColsFor<"SalesOffices">;
const SalesOffices = new Table(SalesOfficesCols, {
  indexes: {
    address_uuid: ["address_uuid"],
    stripe_connection_uuid: ["stripe_connection_uuid"],
  },
});

const EmailTemplatesCols = {
  name: column.text,
  subject: column.text,
  html_body: column.text,
  trigger_uuid: column.text,
  is_active: column.integer,
  created_at: column.text,
  created_by_user_uuid: column.text,
  updated_at: column.text,
  edited_by_user_uuid: column.text,
  deleted_at: column.text,
  error_message: column.text,
} satisfies PowerSyncColsFor<"EmailTemplates">;
const EmailTemplates = new Table(EmailTemplatesCols);

const EmailTemplateAttachmentsCols = {
  template_id: column.text,
  file_name: column.text,
  storage_path: column.text,
  mime_type: column.text,
  file_size_bytes: column.integer,
  created_at: column.text,
  created_by_user_uuid: column.text,
} satisfies PowerSyncColsFor<"EmailTemplateAttachments">;
const EmailTemplateAttachments = new Table(EmailTemplateAttachmentsCols, {
  indexes: { template_id: ["template_id"] },
});

const EmailTriggerBindingsCols = {
  sales_office_uuid: column.text,
  trigger: column.text,
  created_at: column.text,
  updated_at: column.text,
} satisfies PowerSyncColsFor<"EmailTriggerBindings">;
const EmailTriggerBindings = new Table(EmailTriggerBindingsCols, {
  indexes: { sales_office_uuid: ["sales_office_uuid"] },
});

const DevAllowedEmailsCols = {
  email: column.text,
  created_at: column.text,
} satisfies PowerSyncColsFor<"DevAllowedEmails">;
const DevAllowedEmails = new Table(DevAllowedEmailsCols);

// Collections follow-up tasks (docs/specs/accountant-collections-01-backend.md). Open while
// completed = 0; an event has at most one open task.
const ArEventTasksCols = {
  created_at: column.text,
  due_date: column.text,
  completed: column.integer,
  note: column.text,
  event_uuid: column.text,
  finished_at: column.text,
  deleted_at: column.text,
} satisfies PowerSyncColsFor<"ArEventTasks">;
const ArEventTasks = new Table(ArEventTasksCols, { indexes: { event_uuid: ["event_uuid"] } });

const EventEmailLogCols = {
  event_uuid: column.text,
  trigger: column.text,
  status: column.text,
  reason: column.text,
  to_email: column.text,
  cc_emails: column.text,
  bcc_emails: column.text,
  subject: column.text,
  attachment_names: column.text,
  template_id: column.text,
  fired_at: column.text,
} satisfies PowerSyncColsFor<"EventEmailLog">;
const EventEmailLog = new Table(EventEmailLogCols, {
  indexes: { event_uuid: ["event_uuid"] },
});

const SubrentalEventsCols = {
  created_at: column.text,
  event_start: column.text,
  event_end: column.text,
  notes: column.text,
  created_by_user_uuid: column.text,
  status: column.text,
  requested_zone_uuid: column.text,
  bleacher_uuid: column.text,
  reviewed_by_user_uuid: column.text,
  reviewed_at: column.text,
} satisfies PowerSyncColsFor<"SubrentalEvents">;
const SubrentalEvents = new Table(SubrentalEventsCols, {
  indexes: {
    bleacher_uuid: ["bleacher_uuid"],
    requested_zone_uuid: ["requested_zone_uuid"],
    created_by_user_uuid: ["created_by_user_uuid"],
    status: ["status"],
  },
});

// ── Driver Satisfaction Score ───────────────────────────────────────────────
//
// The survey the driver app forces on a driver every `interval_days` (30 today,
// 7 from next quarter). Read-only on this side: the web app reports on it, and
// — from next quarter — edits the questions. Nothing here is written by a
// driver's browser, because drivers do not have one.
const DriverSurveysCols = {
  title: column.text,
  interval_days: column.integer,
  is_active: column.integer,
  sort_order: column.integer,
  created_at: column.text,
  updated_at: column.text,
} satisfies PowerSyncColsFor<"DriverSurveys">;
const DriverSurveys = new Table(DriverSurveysCols, {
  indexes: { is_active: ["is_active"] },
});

const DriverSurveyQuestionsCols = {
  survey_uuid: column.text,
  prompt: column.text,
  kind: column.text,
  follow_up_max_score: column.integer,
  follow_up_prompt: column.text,
  is_required: column.integer,
  is_active: column.integer,
  sort_order: column.integer,
  created_at: column.text,
  updated_at: column.text,
} satisfies PowerSyncColsFor<"DriverSurveyQuestions">;
const DriverSurveyQuestions = new Table(DriverSurveyQuestionsCols, {
  indexes: { survey_uuid: ["survey_uuid"] },
});

// One row per question answered, grouped by `submission_uuid`. There is no
// submission parent table — see the migration header — so every column the
// report needs is already on the row and the page reads it with a single join
// to Drivers/Users for the name.
//
// Report on `prompt_snapshot`, never on a join to DriverSurveyQuestions: once
// the questions are editable, a join would silently re-label every historical
// answer with a question that was never asked.
const DriverSurveyResponsesCols = {
  submission_uuid: column.text,
  survey_uuid: column.text,
  question_uuid: column.text,
  driver_uuid: column.text,
  user_uuid: column.text,
  score: column.integer,
  reason_text: column.text,
  prompt_snapshot: column.text,
  submitted_at: column.text,
  app_version: column.text,
  app_platform: column.text,
  created_at: column.text,
} satisfies PowerSyncColsFor<"DriverSurveyResponses">;
const DriverSurveyResponses = new Table(DriverSurveyResponsesCols, {
  indexes: {
    driver_uuid: ["driver_uuid"],
    submitted_at: ["submitted_at"],
  },
});

export const AppSchema = new Schema({
  Addresses,
  AutoWorkTrackerSettings,
  AutoWorkTrackerRuns,
  AutoWorkTrackerRunTrips,
  AutoWorkTrackerFeedback,
  DeliveryProofs,
  AddressBackfillChanges,
  Venues,
  AccountManagers,
  AccountManagerZones,
  ChangeLog,
  Zones,
  ZoneStateProvinces,
  Developers,
  DashboardFilterSettings,
  DriverUnavailability,
  Tasks,
  Bleachers,
  BleacherAnnualInspections,
  Maintainers,
  Accountants,
  BleacherEvents,
  BleacherUsers,
  Blocks,
  BlueBook,
  Events,
  HomeBases,
  Drivers,
  DriverPayRanges,
  DriverSyncHealth,
  DriverSyncHealthUsers,
  DriverZones,
  DamageReports,
  DamageReportPhotos,
  DamageReportAcknowledgements,
  DamageCategories,
  DamageReportCategories,
  InspectionQuestions,
  MaintenanceEvents,
  MaintenanceLineItems,
  MaintenanceBudgets,
  PartCategories,
  PartsInventory,
  BleacherMaintEvents,
  ScorecardTargets,
  Users,
  UserStatuses,
  Vendors,
  WorkTrackers,
  WorkTrackerGroups,
  WorkTrackerLockedEdits,
  WorkTrackerTypes,
  WorkTrackerLineItems,
  Notifications,
  WorkTrackerInspections,
  DriverScorecardStatsPerDriver,
  DriverScoreCardStats,
  DriverSurveys,
  DriverSurveyQuestions,
  DriverSurveyResponses,
  RoadmapQuarters,
  RoadmapSprints,
  RoadmapFeatures,
  RoadmapFeatureSprintLabels,
  RoadmapTasks,
  RoadmapAttachments,
  RoadmapTaskSubscriptions,
  RoadmapTaskMessages,
  RoadmapTaskMessageReadReceipts,
  RoadmapTaskTypingIndicators,
  Alerts,
  UserAlerts,
  BleacherModels,
  BleacherTypes,
  Companies,
  Contacts,
  AlloCommunications,
  AlloCommunicationAttachments,
  EmailMessages,
  ContactEmailMessages,
  EmailMessageAttachments,
  BlockedCustomerEmails,
  EventAttachments,
  EventChangeLog,
  EventLineItems,
  EventMessageMentions,
  EventMessageReadReceipts,
  EventMessages,
  EventSubscriptions,
  EventTypes,
  EventTypingIndicators,
  Conversations,
  ConversationMessages,
  ConversationMessageMentions,
  ConversationMessageAttachments,
  ConversationMessageReactions,
  ConversationMessageReadReceipts,
  ConversationSubscriptions,
  ConversationTypingIndicators,
  PaymentHistory,
  PaymentInstallments,
  PriceDurations,
  Prices,
  SalesOffices,
  TermsAndConditions,
  ContractSignatures,
  EventFiles,
  SubrentalEvents,
  StorageLocations,
  StripeConnections,
  EmailTemplateAttachments,
  EmailTemplates,
  EmailTriggerBindings,
  EventEmailLog,
  DevAllowedEmails,
  ArEventTasks,
});

export type PowerSyncDB = (typeof AppSchema)["types"];
export type BlocksRecord = PowerSyncDB["Blocks"];
export type AddressRecord = PowerSyncDB["Addresses"];
export type AccountManagerRecord = PowerSyncDB["AccountManagers"];
export type AccountManagerZonesRecord = PowerSyncDB["AccountManagerZones"];
export type ZonesRecord = PowerSyncDB["Zones"];
export type DeveloperRecord = PowerSyncDB["Developers"];
export type DashboardFilterSettingsRecord = PowerSyncDB["DashboardFilterSettings"];
export type TaskRecord = PowerSyncDB["Tasks"];
export type DriverRecord = PowerSyncDB["Drivers"];
export type DriverZonesRecord = PowerSyncDB["DriverZones"];
export type UserRecord = PowerSyncDB["Users"];
export type UserStatusRecord = PowerSyncDB["UserStatuses"];
export type HomeBasesRecord = PowerSyncDB["HomeBases"];
export type BleachersRecord = PowerSyncDB["Bleachers"];
export type BleacherUsersRecord = PowerSyncDB["BleacherUsers"];
export type BleacherEventsRecord = PowerSyncDB["BleacherEvents"];
export type EventsRecord = PowerSyncDB["Events"];
export type ScorecardTargetsRecord = PowerSyncDB["ScorecardTargets"];
export type VendorRecord = PowerSyncDB["Vendors"];
export type WorkTrackerRecord = PowerSyncDB["WorkTrackers"];
export type WorkTrackerGroupRecord = PowerSyncDB["WorkTrackerGroups"];
export type WorkTrackerTypeRecord = PowerSyncDB["WorkTrackerTypes"];
export type WorkTrackerLineItemRecord = PowerSyncDB["WorkTrackerLineItems"];
export type NotificationRecord = PowerSyncDB["Notifications"];
export type DriverUnavailabilityRecord = PowerSyncDB["DriverUnavailability"];
export type WorkTrackerInspectionsRecord = PowerSyncDB["WorkTrackerInspections"];
export type InspectionQuestionsRecord = PowerSyncDB["InspectionQuestions"];
export type BleacherAnnualInspectionsRecord = PowerSyncDB["BleacherAnnualInspections"];
export type MaintainersRecord = PowerSyncDB["Maintainers"];
export type AccountantsRecord = PowerSyncDB["Accountants"];
export type DamageReportsRecord = PowerSyncDB["DamageReports"];
export type DamageReportPhotosRecord = PowerSyncDB["DamageReportPhotos"];
export type MaintenanceEventsRecord = PowerSyncDB["MaintenanceEvents"];
export type MaintenanceLineItemsRecord = PowerSyncDB["MaintenanceLineItems"];
export type MaintenanceBudgetsRecord = PowerSyncDB["MaintenanceBudgets"];
export type PartCategoriesRecord = PowerSyncDB["PartCategories"];
export type PartsInventoryRecord = PowerSyncDB["PartsInventory"];
export type DamageCategoriesRecord = PowerSyncDB["DamageCategories"];
export type DamageReportCategoriesRecord = PowerSyncDB["DamageReportCategories"];
export type SubrentalEventsRecord = PowerSyncDB["SubrentalEvents"];
export type StorageLocationsRecord = PowerSyncDB["StorageLocations"];
export type BleacherMaintEventsRecord = PowerSyncDB["BleacherMaintEvents"];
export type DriverScorecardStatsPerDriverRecord = PowerSyncDB["DriverScorecardStatsPerDriver"];
export type DriverScoreCardStatsRecord = PowerSyncDB["DriverScoreCardStats"];
export type RoadmapQuarterRecord = PowerSyncDB["RoadmapQuarters"];
export type RoadmapSprintRecord = PowerSyncDB["RoadmapSprints"];
export type RoadmapFeatureRecord = PowerSyncDB["RoadmapFeatures"];
export type RoadmapFeatureSprintLabelRecord = PowerSyncDB["RoadmapFeatureSprintLabels"];
export type RoadmapTaskRecord = PowerSyncDB["RoadmapTasks"];
export type RoadmapAttachmentRecord = PowerSyncDB["RoadmapAttachments"];
export type RoadmapTaskSubscriptionRecord = PowerSyncDB["RoadmapTaskSubscriptions"];
export type RoadmapTaskMessageRecord = PowerSyncDB["RoadmapTaskMessages"];
export type RoadmapTaskMessageReadReceiptRecord = PowerSyncDB["RoadmapTaskMessageReadReceipts"];
export type RoadmapTaskTypingIndicatorRecord = PowerSyncDB["RoadmapTaskTypingIndicators"];
export type BleacherModelsRecord = PowerSyncDB["BleacherModels"];
export type BleacherTypesRecord = PowerSyncDB["BleacherTypes"];
export type CompaniesRecord = PowerSyncDB["Companies"];
export type ContactsRecord = PowerSyncDB["Contacts"];
export type AlloCommunicationsRecord = PowerSyncDB["AlloCommunications"];
export type AlloCommunicationAttachmentsRecord = PowerSyncDB["AlloCommunicationAttachments"];
export type EventAttachmentsRecord = PowerSyncDB["EventAttachments"];
export type EventChangeLogRecord = PowerSyncDB["EventChangeLog"];
export type EventLineItemsRecord = PowerSyncDB["EventLineItems"];
export type EventMessageMentionsRecord = PowerSyncDB["EventMessageMentions"];
export type EventMessageReadReceiptsRecord = PowerSyncDB["EventMessageReadReceipts"];
export type EventMessagesRecord = PowerSyncDB["EventMessages"];
export type EventSubscriptionsRecord = PowerSyncDB["EventSubscriptions"];
export type EventTypesRecord = PowerSyncDB["EventTypes"];
export type EventTypingIndicatorsRecord = PowerSyncDB["EventTypingIndicators"];
export type PaymentHistoryRecord = PowerSyncDB["PaymentHistory"];
export type PaymentInstallmentsRecord = PowerSyncDB["PaymentInstallments"];
export type PriceDurationsRecord = PowerSyncDB["PriceDurations"];
export type PricesRecord = PowerSyncDB["Prices"];
export type SalesOfficesRecord = PowerSyncDB["SalesOffices"];
export type TermsAndConditionsRecord = PowerSyncDB["TermsAndConditions"];
export type ContractSignaturesRecord = PowerSyncDB["ContractSignatures"];
export type EventFilesRecord = PowerSyncDB["EventFiles"];
export type ChangeLogRecord = PowerSyncDB["ChangeLog"];
export type DriverSurveyRecord = PowerSyncDB["DriverSurveys"];
export type DriverSurveyQuestionRecord = PowerSyncDB["DriverSurveyQuestions"];
export type DriverSurveyResponseRecord = PowerSyncDB["DriverSurveyResponses"];
export type ArEventTasksRecord = PowerSyncDB["ArEventTasks"];
