import { Database } from "../../../database.types";
import { AddressData } from "../eventConfiguration/state/useCurrentEventStore";

export type EventStatus = "quoted" | "booked" | "unsigned_changes" | "lost" | "draft";

export type EditBlock = {
  key: string;
  blockUuid: string | null;
  bleacherUuid: string;
  date: string;
  text: string;
  workTrackerUuid: string | null;
};

export type SetupTeardownBlock = {
  bleacherEventUuid: string;
  bleacherUuid: string;
  text: string;
  confirmed: boolean;
  type: "setup" | "teardown";
};

export type Bleacher = {
  bleacherUuid: string;
  bleacherNumber: number;
  bleacherRows: number;
  bleacherSeats: number;
  summerHomeBase: { name: string; homeBaseUuid: string } | null;
  winterHomeBase: { name: string; homeBaseUuid: string } | null;
  bleacherEvents: BleacherEvent[];
  blocks: BleacherBlock[];
  workTrackers: BleacherWorkTracker[];
  maintenanceEvents: BleacherMaintenanceEvent[];
  subrentalEvents: BleacherSubrentalEvent[];
  damageReports: BleacherDamageReport[];
  linxupDeviceId: string | null;

  summerAccountManagerUuid: string | null;
  winterAccountManagerUuid: string | null;
  zoneUuid: string | null;
  zoneName: string | null;
  /** Storage location name (full); cell renders the first 15 chars. */
  storageLocationName: string | null;
  /** For subrental rows: the zone the bleacher normally belongs to */
  originalZoneName?: string | null;
  /** Pre-computed once during data assembly — avoids per-cell store lookups */
  isAccessible: boolean;
  /** True for a deleted bleacher, shown only when "Show deleted bleachers" is on. Read-only. */
  isDeleted?: boolean;
  /** True for virtual rows representing a bleacher borrowed into another zone via subrental */
  isSubrentalRow?: boolean;
  /**
   * Accepted subrental date ranges on the ORIGINAL row — these cols are fully blocked (subrented out).
   * Stored as ISO date strings; renderer converts to column indices once.
   */
  acceptedSubrentalBlocks?: { eventStart: string; eventEnd: string }[];
  /**
   * Accepted subrental date ranges on the GHOST row — only these cols are accessible.
   * All other cols on this row are inaccessible regardless of user role.
   */
  acceptedSubrentalAccess?: { eventStart: string; eventEnd: string }[];
};

export type BleacherEvent = {
  eventUuid: string;
  bleacherEventUuid: string;
  eventName: string;
  address: string;
  eventStart: string;
  eventEnd: string;
  hslHue: number | null;
  booked: boolean;
  goodshuffleUrl: string | null;
  isMaintenance?: boolean;
  isSubrental?: boolean;
  alertCount?: number;
  /**
   * Days the event's deposit has been overdue, set only for the roles that read money and only
   * when the event is in the Deposits list of Collections. Absent: no coin.
   */
  depositOverdueDays?: number;
  /**
   * Set on the preview of the open event: the saved place of the event on this bleacher, whose
   * alerts the badge counts and its tooltip lists. The preview's own `bleacherEventUuid` is "-1".
   */
  alertBleacherEventUuid?: string;
  // Mark spans injected from current selection (not yet persisted)
  isSelected?: boolean;
};

export type BleacherBlock = {
  blockUuid: string;
  text: string;
  date: string;
  /** Who wrote the note; null for notes that predate the column. */
  createdByUserUuid: string | null;
};

export type BleacherWorkTracker = {
  workTrackerUuid: string;
  date: string;
  status: Database["public"]["Enums"]["worktracker_status"];
  pickupTime: string | null;
  dropoffTime: string | null;
  driverUuid: string | null;
  driverFirstName: string | null;
  driverLastName: string | null;
  dropoffAddress: string | null;
};

export type DashboardBleacher = {
  bleacherUuid: string;
  bleacherNumber: number;
  bleacherRows: number;
  bleacherSeats: number;
  summerHomeBase: {
    homeBaseUuid: string;
    homeBaseName: string;
  };
  winterHomeBase: {
    homeBaseUuid: string;
    homeBaseName: string;
  };
  events: DashboardEvent[];
  blocks: DashboardBlock[];
  relatedWorkTrackers: { workTrackerUuid: string; date: string }[];
};

export type DashboardBlock = {
  blockUuid: string;
  text: string;
  date: string;
  /** Who wrote the note; null for notes that predate the column. */
  createdByUserUuid: string | null;
};

export type DashboardEvent = {
  eventUuid: string;
  bleacherEventUuid: string;
  eventName: string;
  addressData: AddressData | null;
  seats: number | null;
  sevenRow: number | null;
  tenRow: number | null;
  fifteenRow: number | null;
  bleacherRequirements: { bleacherTypeUuid: string; quantity: number }[];
  setupStart: string;
  setupText: string | null;
  setupConfirmed: boolean;
  sameDaySetup: boolean;
  eventStart: string;
  eventEnd: string;
  teardownEnd: string;
  teardownText: string | null;
  teardownConfirmed: boolean;
  sameDayTeardown: boolean;
  lenient: boolean;
  token: string;
  selectedStatus: EventStatus;
  notes: string;
  numDays: number; // this is inserted into the css propery 2 days should be "200%"
  status: EventStatus;
  hslHue: number | null;
  alerts: string[];
  mustBeClean: boolean;
  bleacherUuids: string[];
  goodshuffleUrl: string | null;
  ownerUserUuid: string | null;
};

export type BleacherMaintenanceEvent = {
  maintenanceEventUuid: string;
  bleacherMaintEventUuid: string;
  eventName: string;
  eventStart: string;
  eventEnd: string;
  costCents: number | null;
  address: string;
};

export type BleacherSubrentalEvent = {
  subrentalEventUuid: string;
  eventStart: string;
  eventEnd: string;
  status: string;
  requestedZoneUuid: string | null;
  notes: string | null;
};

export type DamageSeverity = "none" | "minor" | "major";

export type BleacherDamageReport = {
  damageReportUuid: string;
  bleacherUuid: string;
  inspectionUuid: string | null;
  isSafeToSit: boolean;
  isSafeToHaul: boolean;
  seatDamage: DamageSeverity;
  haulDamage: DamageSeverity;
  note: string | null;
  createdAt: string;
  resolvedAt: string | null;
  maintenanceEventUuid: string | null;
  workTrackerDate: string | null;
};
