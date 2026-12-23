import type { Database } from "../../../database.types";

// docs/specs/analytics-mcp.md §11. What the app means by the data, written down once from the code so
// the analytics connector can tell Claude. Typed against database.types.ts: renaming or dropping a
// table or column breaks `npm run tc`, and a new table must get an entry here (D8).
//
// Keep it true: when you change how the app computes or reads something described here, change this
// file in the same commit. Each rule names the file it was taken from.

type PublicTables = Database["public"]["Tables"];
export type TableName = keyof PublicTables & string;

export type TableDoc<T extends TableName> = {
  /** One line: what a row is, or "Internal: …" for plumbing. */
  purpose: string;
  /** Only columns whose meaning is not obvious from the name. */
  columns?: Partial<Record<keyof PublicTables[T]["Row"] & string, string>>;
};

export type DataDictionary = { [T in TableName]: TableDoc<T> };

export type BusinessRule = { topic: string; rule: string; source: string };

const INTERNAL = "Internal app plumbing — ignore for business questions.";

export const BUSINESS_RULES: BusinessRule[] = [
  // --- General conventions ---
  {
    topic: "Money",
    rule: "Columns ending in _cents are integer cents: divide by 100. Exceptions: DriverPayRanges.rate is dollars (numeric); Events.tax_percent and Drivers.tax_dec are percents (13 = 13%); *_bps is basis points (10000 = 100%).",
    source: "src/features/manageTeam/logic/driverPayRanges.ts",
  },
  {
    topic: "Currency — never add CAD and USD",
    rule: "There are two currencies, CAD and USD. Never add amounts of different currencies together: report one total per currency. Events has no currency column: an event's currency is decided by its sales office (Ontario office = CAD, Florida office = USD) and is copied onto EventLineItems.currency and PaymentInstallments.currency — use those. Events with no sales_office_uuid are older ones (created before quotes moved into the app); the app treats them as USD, but some are Canadian: check Addresses.state_province and say so. Driver pay is in Drivers.pay_currency. Repairs have MaintenanceEvents.currency. Parts have PartsInventory.currency. Bleachers.asset_value_cents is always USD.",
    source:
      "src/features/quotesAndBookings/utils/eventCurrency.ts, supabase/migrations/20261030130000_ar_amount_due.sql, supabase/migrations/20261207140000_parts_inventory_tables.sql",
  },
  {
    topic: "Days and timezone",
    rule: "event_start, event_end, setup_start, teardown_end, WorkTrackers.date and other date columns are plain calendar dates. created_at, booked_at, quote_sent_at, paid_at and other timestamptz columns are UTC instants: the app puts them on a day in America/Toronto, so group with (booked_at AT TIME ZONE 'America/Toronto')::date. Weeks start on Monday.",
    source: "src/lib/useTimezoneStore.ts, src/features/scorecard/util/scorecardAggregation.ts",
  },
  {
    topic: "Soft deletes",
    rule: "Most business tables keep deleted rows. Exclude them unless asked: deleted = false on Events, EventLineItems, Bleachers, BleacherTypes, Companies, Contacts, Venues, SalesOffices, EventTypes, Prices, PriceDurations, TermsAndConditions, StorageLocations, DamageReports, MaintenanceEvents, MaintenanceLineItems, PartsInventory; deleted_at IS NULL on PaymentHistory, ArEventTasks, StripeConnections, EmailTemplates, Roadmap*, ConversationMessages; is_deleted = false on WorkTrackerTypes.",
    source: "src/features/scorecard/hooks/ScorecardStatsContext.tsx",
  },
  {
    topic: "Say which definition you used",
    rule: "Some app numbers have quirks (noted below: tax included, currencies mixed, statuses not filtered). By default match the app's own formula so the answer agrees with the screen, state the caveat in one line, and offer the cleaner number.",
    source: "docs/specs/analytics-mcp.md",
  },
  {
    topic: "What the app does not have",
    rule: "There is no fleet-utilization metric, no revenue-by-zone screen, no 'out of service' flag on bleachers and no maintenance budget-vs-spend page. If asked, compute it from the tables and say it is your own definition, not a number from the app.",
    source: "docs/specs/analytics-mcp.md",
  },

  // --- Sales ---
  {
    topic: "Event status",
    rule: "Events.event_status: draft = 'New', not sent yet; quoted = 'Quote Sent' (sending a draft quote to the client, from the quote form or the quote page, makes it quoted; until December 2026 a send from the quote page left it draft, so an older draft row can have an EventChangeLog field_name = 'email_sent' row and in fact have been sent); booked = 'Quote Signed' (a sale); unsigned_changes = was booked, then the contract was edited after signing (still a sale awaiting re-signature); lost = 'Lost' (lost_reason says why; null on older rows = not recorded). An event never goes back to draft. booked_at is the day the event was first signed: stamped when the status becomes booked and it has none yet (signing again after unsigned_changes or quoted keeps the original day), never cleared by a status change (a booked event that goes back to quoted, unsigned_changes or lost keeps it, and keeps the same day if booked again; older lost events may have a null booked_at, from before this rule). A quoted or lost event can therefore carry a stale booked_at: treat booked_at as a sale only while event_status is booked (or unsigned_changes). quote_sent_at is stamped once, the first time the event leaves draft, and never changes (older rows were backfilled from created_at).",
    source:
      "src/features/quotesAndBookings/utils/statusTransitions.ts, src/features/quotesAndBookings/db/changeQuoteStatus.ts, supabase/migrations/20261216120000_booked_at_keeps_first_signing.sql",
  },
  {
    topic: "Event total and tax",
    rule: "Events.contract_revenue_cents is the event's grand total INCLUDING tax (line items after discounts + tax). Pre-tax subtotal = contract_revenue_cents − tax_amount_cents; when tax_amount_cents is null, back it out: total − total / (1 + tax_percent/100). Line items: line total = value_cents × coalesce(quantity, 1); a discount is a line with negative value_cents; a line with bleacher_type_uuid is a bleacher, otherwise a service. Older events have contract_revenue_cents but no line items.",
    source: "src/features/quotesAndBookings/utils/eventAmounts.ts",
  },
  {
    topic: "Sales scorecard KPIs (the /scorecard page)",
    rule: "All over Events with deleted = false. Quotes Sent = count by quote_sent_at in the period (any status). Value of Quotes = sum contract_revenue_cents by quote_sent_at. Sales (Quotes Signed) = count where event_status = 'booked' by booked_at in the period. Value of Sales = sum contract_revenue_cents where event_status = 'booked' by booked_at. Revenue = sum contract_revenue_cents where event_status = 'booked' by event_start (so unsigned_changes is excluded). Driver Pay = sum WorkTrackers.pay_cents by WorkTrackers.date, no status filter. Gross Margin % = (Revenue − Driver Pay) / Revenue × 100 (0 when Revenue is 0). Caveats: these include tax and add CAD to USD with no conversion. Per account manager: events whose created_by_user_uuid is the manager's Users.id (the quote owner); driver pay of trackers whose Drivers.account_manager_uuid is that manager. Targets are in ScorecardTargets.",
    source:
      "src/features/quotesAndBookings/utils/scorecardTemplates.ts, src/features/scorecard/hooks/accountManager/useAccountManagerScorecard.ts, src/features/scorecard/util/scorecardAggregation.ts",
  },
  {
    topic: "Weekly booked leaderboard",
    rule: "Sum of contract_revenue_cents per quote owner (created_by_user_uuid, who must be an account manager) where event_status = 'booked', contract_revenue_cents > 0 and booked_at falls Monday–Sunday of the week. Quirk: it does not exclude deleted events.",
    source: "src/features/weeklyLeaderboard/hooks/useWeeklyBookedLeaderboard.ts",
  },
  {
    topic: "Event zone",
    rule: "An event's zone is not stored. It is the zone whose ZoneStateProvinces.state_province matches the event address's state_province (else lead_submission->>'state_prov'), compared by name, ignoring case and accents (Québec = Quebec) and with a code read as its name (MT = Montana); no match = 'unknown'. Bleachers.zone_uuid is a bleacher's zone. Account managers own zones through AccountManagerZones, drivers through DriverZones. Sales offices are billing entities (one QuickBooks file and currency each), not regions.",
    source: "src/features/quotesAndBookings/utils/zoneOfEvent.ts",
  },
  {
    topic: "Event dates and seats",
    rule: "event_start..event_end are the event days; setup_start / teardown_end are the delivery and pickup days (null = same day as the event). Rental length for pricing = event_end − event_start + 1 days. lenient = true means the requirement is total_seats in any mix of bleachers; false means the bleacher line items' quantities. seven_row / ten_row / fifteen_row are legacy and no longer used. Bleachers assigned to an event are in BleacherEvents.",
    source:
      "src/features/quotesAndBookings/hooks/usePriceLookup.ts, src/features/alerts/definitions/eventRequirements.ts",
  },
  {
    topic: "Leads",
    rule: "Events.lead_submission not null = an inbound lead from the website form (raw JSON); null = the quote was created in the app.",
    source: "src/features/quotesAndBookings/utils/filterEvents.ts",
  },

  // --- Accounts receivable ---
  {
    topic: "Paid, balance and amount due",
    rule: "Event total for AR = sum of non-deleted line items (value_cents × coalesce(quantity,1)) + coalesce(tax_amount_cents, round(lines × tax_percent/100)); if the event has no lines, contract_revenue_cents. Received = sum PaymentHistory.amount_cents where deleted_at IS NULL, status = 'succeeded' and currency = the event's currency (negative rows are refunds). Balance = max(total − received, 0). The schedule is PaymentInstallments: each is floor(total × percentage_bps / 10000) due on due_date (amount_cents is a deprecated old column). The first installment of a schedule (due_on_signing = true) is due the day the event is first booked: its due_date is empty until the event has been booked, then it is the Toronto day of the event's first signature (any status), or of booked_at if the event was booked by hand and never signed; the database never moves it afterwards, but an admin or an accountant can change it by hand, to any date at any time, so it can differ from the signing day (a date set before the event is booked stays when it is booked). Events that already existed when this rule started (migration 20261128120000, rule by status and event_end, today = the Toronto day it ran): booked or unsigned_changes events that were not finished (event_end after that day) kept the first installment's original due_date, so it can differ from their signing day; booked or unsigned_changes events that were finished were set to the first-signature day (else the booked_at day); draft, quoted and lost events were left with an empty due_date. An event with no schedule is due in full on event_start. Amount due = unpaid installments due on or before today (Toronto). An event has an OVERDUE DEPOSIT (the gold dollar badge on the Dashboard, and the Deposits list of the Collections tab) when something is overdue but less than the whole balance still to be paid; an event whose whole remaining balance is overdue is in the Collections list instead.",
    source:
      "src/features/accountantCollections/utils/depositOverdue.ts, supabase/migrations/20261030130000_ar_amount_due.sql, supabase/migrations/20261111140000_ar_no_schedule_due_on_start_day.sql, supabase/migrations/20261128120000_payment_first_installment_on_signing.sql, src/features/accountantCollections/utils/collectionsBalances.ts",
  },

  {
    topic: "Days to collect (KPI)",
    rule: "The KPI tab of the Accountant page shows two averages, 'Days to collect Deposit' and 'Days to collect Final Payment': whole days from a scheduled payment's due date (PaymentInstallments.due_date) to the day that payment was paid in full. Only events with event_status = 'booked' and deleted = false count. Deposit is the first row of the event's schedule (the due_on_signing row, then by due_date) and counts only when the schedule has two or more rows; Final Payment is the last row (latest due_date), and also the only row of a one-row schedule. An event with no PaymentInstallments counts as one row for the whole event total, due on the Toronto day of its first ContractSignatures.signed_at (any status), else of Events.booked_at; with neither it is skipped. A row counts only when it is paid in full: money fills the rows the way the Billing tab does (PaymentHistory with deleted_at IS NULL, status = 'succeeded', the event's currency; refunds are negative rows), so several payments can add up, and a partial payment does not count. The payment day is the America/Toronto day of the paid_at (else created_at) of the payment after which the row became full for the last time. Days = payment day minus due date in calendar days; a payment made before its due date (negative days) is left out, one on the due day is 0 and counts. A date range filters by the payment day, both ends included. Average = sum of days / number of payments, rounded UP to a whole number. A row not paid yet is in neither the average nor the count. Nothing is stored: editing a schedule or a payment changes past numbers at once.",
    source:
      "src/features/accountantKpi/utils/collectionDays.ts, src/features/accountantKpi/utils/kpiAverages.ts",
  },

  {
    topic: "Bleacher ROI (Accountant ROI tab)",
    rule: "The ROI tab of the Accountant page lists every live bleacher (Bleachers.deleted = false) with Revenue, Costs, Profit, ROI and Margin for a date range, in USD or in CAD as the user chooses (a switch next to the dates, kept in the URL parameter roicur, USD by default). Nothing is stored: it is worked out from the rows as they are now. REVENUE is what each booked event is expected to bring, and it does NOT use payments: no payment is read (PaymentHistory is not used), so a refund, an overpayment, a deleted payment or an unpaid event changes nothing. Every event with event_status 'booked' or 'unsigned_changes' and deleted = false is assumed to be paid in full, and its revenue lands on one day, the event's start date Events.event_start (a plain date with no time zone), however far in the future that date is: an event that has not started yet already counts, and an All time range includes it. Each live bleacher of the event (BleacherEvents, live bleachers) earns the whole price of its type after the discount, without tax, so tax is never revenue. The price of a type is the sum of quantity x value_cents of its bleacher lines divided by their quantity (two lines of one type with different prices give the average); the discount is the negative-amount line (no bleacher type), taken as a percent of all lines that are not discounts, bleachers and services together, and taken off each price. A bleacher whose type has no line in the event earns 0. AN EVENT WITH NO LINE ITEMS (not one non-deleted EventLineItems row, of any kind) but with bleachers attached has no prices, so it is worked out differently: the amount that is shared is its Events.contract_revenue_cents without tax (tax_amount_cents, else the tax backed out of the total with tax_percent, else 0). That amount is shared equally over ALL the bleachers attached to the event in BleacherEvents, deleted bleachers included, whatever their type or seats; the part of a deleted bleacher goes to nobody, and each live bleacher earns its part in full on the start date. Such an event earns nothing when its contract amount is empty, 0 or negative, when no live bleacher is attached, or when the tax leaves nothing to share. An event with even one line (a service line too) follows the line rules above, not this one. An event with no start date earns nothing. The currency of an event is that of its sales office (USD for an office that is not known); an event with NO sales office takes it from the province of its address (Addresses.state_province through Events.address_uuid): a Canadian province or territory gives CAD, anything else or no address gives USD. COSTS are the sum of three sources. (1) WorkTrackers with status 'completed', except those whose type is Repair / Maintenance (WorkTrackerTypes.code 'repair_maintenance': such a tracker only pays the driver for a repair, and that amount is already inside the repair, so it is counted once, in (2)), on the trip's date (not the completion day), for the bleacher the driver confirmed (actual_bleacher_uuid, else bleacher_uuid): pay_cents when it is above 0, else the pay worked out like the work tracker form does (calculateDriverPay: the loaded haul only, in the driver's own unit KM, MI or HR, at the DriverPayRanges band that holds the size, else Drivers.pay_rate_cents); a trip that cannot be worked out (no distance or minutes, or a rate of 0) costs 0, so ROI is too high for drivers whose rates are not filled in. (2) Repairs: every non-deleted MaintenanceEvents row whatever its status, one cost per non-deleted MaintenanceLineItems row of the bleacher (labor_cents + parts_cents + tax_cents + freight_cents + credit_card_fee_cents, in the repair's currency), on the repair's event_start. (3) GPS: $120 a year, $120 / 365 a day in USD, for each bleacher with a linxup_device_id, from the later of the range start and the bleacher's created_at Toronto day (America/Toronto) to the earlier of the range end and today. Not counted: the logistic and custom service lines, certifications, inspections and other services, the bleacher's purchase price, and the driver's tax. EVERY amount is converted at the fixed rate 1 USD = 1.37 CAD, whatever the day, and the tab says so under the dates: a CAD amount is divided by 1.37 to show USD and a USD amount is multiplied by 1.37 to show CAD, GPS ($120 a year, a USD price) included, and an amount already in the shown currency is not changed, so ROI and Margin are the same in both currencies. The tab no longer asks the Frankfurter exchange-rate service. PROFIT = Revenue - Costs. ROI = Profit / Costs x 100 and margin = Profit / Revenue x 100, both in percent; with Costs 0 there is no ROI and with Revenue 0 there is no margin (a dash on the screen, an empty cell in the CSV, no number); with Revenue 0 and Costs above 0 ROI is -100%. Amounts are exact and rounded only for display (whole dollars, two decimals for a percent). A range filters each amount by its own day, both ends included.",
    source:
      "src/features/accountantRoi/utils/bleacherEarnings.ts, src/features/accountantRoi/utils/roiEventCurrency.ts, src/features/accountantRoi/utils/trackerCosts.ts, src/features/accountantRoi/utils/repairCosts.ts, src/features/accountantRoi/utils/gpsCosts.ts, src/features/accountantRoi/utils/roiNumbers.ts, src/features/accountantRoi/hooks/useRoiCostData.ts",
  },

  // --- Drivers ---
  {
    topic: "Trip (work tracker) status",
    rule: "WorkTrackers.status: draft = planned by the office, not visible to the driver; released = offered; accepted; dest_pickup, pickup_inspection, dest_dropoff, dropoff_inspection = in progress; completed = done; cancelled = office called it off; declined = driver never took it; abandoned = driver accepted then handed it back. 'Off' (nobody drives it) = cancelled, declined, abandoned. Completed trips = status 'completed'.",
    source:
      "src/features/workTrackers/util/workTrackerEditPolicy.ts, src/features/workTrackers/constants.ts",
  },
  {
    topic: "Driver pay",
    rule: "What a driver is paid for a trip = WorkTrackers.pay_cents (pre-tax, in Drivers.pay_currency). It equals the sum of its WorkTrackerLineItems (round(qty_decimal × unit_amt_cents); use qty_decimal, not quantity). The exception is a tracker saved before line items existed: it has pay_cents and no lines until somebody saves it again, which adds the pay as one custom line. Every pay screen and the QuickBooks bill sum pay_cents WITHOUT a status filter, so cancelled/declined/draft trackers that still carry pay_cents are included — exclude 'off' statuses for 'pay actually earned' and say so. Tax is added per week, not per trip: round(sum × Drivers.tax_dec / 100) (Drivers.tax is a deprecated rounded copy). Hauling = trip size in Drivers.pay_per_unit (KM, MI or HR) × the one DriverPayRanges band it falls in (rate in dollars, min inclusive, max exclusive; not progressive), else Drivers.pay_rate_cents. Deadhead = same size × deadhead_cents. Setup/teardown = setup_cents / teardown_cents per occurrence.",
    source:
      "src/features/workTrackers/util.ts, src/features/workTrackers/db/workTrackerLineItems.ts",
  },
  {
    topic: "Weekly pay groups",
    rule: "WorkTrackerGroups = one driver's pay for one Monday–Sunday week (auto-created). status tracks the QuickBooks bill (draft, qbo_bill_creating, qbo_bill_created, qbo_bill_error, no_bill_ready_for_payment = 'Ready for Payment' without a bill). Whether the money actually went out is is_paid, set by hand — use is_paid for 'paid'. A week is billed (and ALL its work trackers are locked: nobody edits, deletes, releases or adds to it, except an administrator who unlocks one tracker for one Save with a reason) when qbo_bill_id is set, whatever the status. The one exception is the tracker's own driver, who in the mobile app still changes its status, links inspections, sets the bleacher actually taken and writes the BOL number, so those can change after the bill was made (the bill does not hold them). bill_needs_update = true means such a locked tracker was changed after the bill was made, in a way that touches the bill (or a tracker changed while the bill was being made), and Update Bill has not run since. WorkTrackerLockedEdits records each such unlocked Save. A billed tracker keeps the address it was billed with: when an event's or venue's address it shared is changed, it gets a copy of the old Addresses row, so its pickup/dropoff_address_uuid may then differ from the event's. A billed week whose last tracker was deleted keeps its bill, which Update Bill brings to $0.",
    source:
      "src/features/workTrackers/components/WorkTrackerGroupModal.tsx, src/features/workTrackers/logic/workTrackerBilledWeek.ts, supabase/migrations/20261224130000_work_tracker_billed_week_lock.sql, supabase/migrations/20261224150000_work_tracker_billed_week_driver_status.sql",
  },
  {
    topic: "Employee vs contractor",
    rule: "Drivers.vendor_uuid null = employee ('Internal Driver'); not null = contractor paid through that Vendors company. A driver counts only when Drivers.is_active.",
    source: "src/features/scheduleValidator/utils/driverKind.ts",
  },
  {
    topic: "Auto planner accuracy",
    rule: "Each click of Create work trackers is one AutoWorkTrackerRuns row (settings, totals, app_version, commit_sha). Leave out runs with discarded_at set: those were thrown away to try other settings. Each AutoWorkTrackerRunTrips row is a tracker the run created, with snapshot = its values and line items as the planner wrote them. Judge a trip by its WorkTrackers row now: missing = dispatch deleted it; auto_work_tracker_id still set = untouched; otherwise edited — compare each snapshot->'tracker' field with the row (timestamps as instants; ignore status and auto_work_tracker_id). Reasons people gave are in AutoWorkTrackerFeedback (kind edit, delete or discard), optional and free text.",
    source: "src/features/autoWorkTrackers/utils/runReview.ts",
  },
  {
    topic: "Proof of delivery (GPS)",
    rule: "DeliveryProofs has one row per completed work tracker checked against the hauled bleacher's Linxup GPS. 'Delivered and confirmed' = status 'verified'. Only 'not_found' means the GPS saw the bleacher elsewhere after the driver tapped Complete; 'no_gps' and 'waiting' mean there was no evidence either way, not a failed delivery. Trackers completed more than 7 days before the feature or the cron's last run have no row. Rows with final = false may still change. The app's Proof of Delivery page (Work Trackers → Verify) also calls a work tracker 'overdue' when its date is before today and its status is not completed, cancelled, declined or abandoned; that is derived, not stored.",
    source:
      "src/features/deliveryProof/logic/verdict.ts, src/features/deliveryProof/logic/proofList.ts",
  },
  {
    topic: "Distances and times",
    rule: "WorkTrackers.distance_meters / drive_minutes = the loaded haul, pickup to dropoff (miles = m / 1609.34). deadhead_in_* = empty drive to the pickup (from home or the previous trip); return_home_* = empty drive home after the day's last trip. Each driven km belongs to one tracker. These come from Google (traffic-unaware, so the same addresses give the same numbers); the work tracker modal keeps the saved distance/time, asking Google again only when the pickup or dropoff changes, and recalculates pay_cents only when the trip or the driver changes (not when a driver's rates change later). The deadhead/return columns are only filled by the auto planner.",
    source:
      "supabase/migrations/20261125120000_auto_work_trackers_model_fields.sql, src/features/workTrackers/util/tripRoute.ts",
  },
  {
    topic: "Driver scorecard",
    rule: "DriverScorecardStatsPerDriver is a trigger-maintained sum per driver and year of WorkTrackers (distance, minutes, pay_cents, trip count) over ALL statuses including draft and cancelled. DriverScoreCardStats holds company totals by key (maintenance_cost_per_year = sum MaintenanceEvents.cost_cents by year of event_start, currencies mixed).",
    source: "supabase/migrations/20260603130000_scorecard_triggers_security_definer.sql",
  },
  {
    topic: "Driver survey",
    rule: "Each DriverSurveyResponses row is one answered question; submission_uuid groups one submission. Scores are 1–10 (null for text questions). The app reports the average and NPS: promoters score ≥ 9, detractors ≤ 6, NPS = round((promoters − detractors) / scored × 100).",
    source: "src/features/driverSatisfaction/utils/aggregate.ts",
  },

  // --- Fleet and maintenance ---
  {
    topic: "Damage",
    rule: "A DamageReports row is open while resolved_at IS NULL (and deleted = false). Severity: seat_damage / haul_damage (none, minor, major); if both are none but the legacy is_safe_to_sit / is_safe_to_haul is false, treat it as major. Overall = major if either side is major, else minor if either is minor. fixed_by_driver / fixed_at is a driver's claim, not a resolution. Closest thing to 'out of service' = an open report with major severity.",
    source: "src/lib/damageReportSeverity.ts, src/features/dashboard/util/damageOverlayRanges.ts",
  },
  {
    topic: "Repairs",
    rule: "MaintenanceEvents = one repair = one vendor invoice. status: inbound → triaged → waiting_repair → in_repair → confirm_repair → completed (completed_at stamped). cost_cents = the invoice total = sum of non-deleted MaintenanceLineItems labor + parts + tax + freight + credit card fee (kept by a trigger), in MaintenanceEvents.currency. zone_uuid = the zone the bleacher was in at event_start. MaintenanceBudgets = one budget per year and currency (USD or CAD); Dashboard & Analytics compares the year's budget in USD (see Repair spend).",
    source:
      "src/features/repairs/utils/repairStatus.ts, supabase/migrations/20261123120000_maintenance_schema.sql",
  },
  {
    topic: "Repair spend (Dashboard & Analytics)",
    rule: "The Dashboard & Analytics page reports repair money in USD. It counts non-deleted MaintenanceEvents and their non-deleted MaintenanceLineItems; a repair belongs to the year of its event_start. A CAD repair is converted at the CAD→USD rate (Frankfurter) of its event_start day, or the latest earlier day with a rate; a repair with no rate yet is left out. The Bleachers Ready card is not about repairs: it is the share of live bleachers that have no open major damage report (DamageReports deleted = false, resolved_at empty, photos_uploaded true, severity major by the Damage report severity rule: a seat or haul side is major, or its column says none and its is_safe_to_* flag is not true; a minor column stays minor), as of today whatever the year; a bleacher in an open repair is ready unless it has such a report. The Active Open Work Orders card is not about repairs either: it is the number of different live bleachers with at least one open damage report (DamageReports deleted = false, resolved_at empty, photos_uploaded true), as of today whatever the year, and its caption is the number of those reports. The Welding Spend card adds labor_cents + parts_cents + tax_cents + freight_cents + credit_card_fee_cents of the non-deleted MaintenanceLineItems with welding = true (the Welding checkbox on the service, not the damage category named Welding) of the repairs the page counts, in USD, for the chosen year or all time, with the same CAD conversion and the same left-out repairs as the total spend. Its Show statistics table lists the damage categories (MaintenanceLineItems.damage_category_uuid; a line with none is 'No category') that have at least one welding line: Percent = that category's number of welding lines ÷ all welding lines (a share of the count, not of the money), Sum = their five amounts in USD, converted line by line, so for CAD repairs the sums can differ from the card by a cent. 'Budget used' = the year's total spend ÷ the year's budget in USD. A year's budget is its USD MaintenanceBudgets row plus its CAD row divided by 1.37 (a fixed rate, 1 USD = 1.37 CAD, not the Frankfurter rate); a year with only one of the two uses only that one (a CAD one divided by 1.37); a row of 0 counts as not set; none set = no comparison. For all time it is the sum of the yearly budgets. The Completed Repairs Cost Breakdown block adds up labor_cents, parts_cents, tax_cents, freight_cents and credit_card_fee_cents of the non-deleted MaintenanceLineItems of non-deleted MaintenanceEvents whose status is completed, in the year of event_start (every year for all time), in USD (a CAD repair is converted whole at its event_start rate and left out when it has no rate yet); a completed repair with no line items adds nothing, and repairs in any other status are not counted, so its five numbers differ from the total spend, which counts every status.",
    source:
      "src/features/dashboardAnalytics/utils/buildAnalytics.ts, src/features/dashboardAnalytics/db/analyticsQueries.ts",
  },
  {
    topic: "Annual inspections",
    rule: "A bleacher's current annual inspection is its newest BleacherAnnualInspections row by created_at. From next_due_on: none = unscheduled, past = overdue, ≤ 7 days = critical, ≤ 30 days = warning, else ok.",
    source: "src/features/annualInspections/logic/inspectionStatus.ts",
  },
  {
    topic: "Bleacher GPS locations",
    rule: "Positions are not in the database. Use the bleacher_locations tool (now) and bleacher_location_history (past, up to 7 days per call); both read the Linxup GPS tracker whose IMEI is in Bleachers.linxup_device_id. A bleacher with no linxup_device_id has no GPS. To name the place, compare the coordinates with Addresses.latitude / longitude of events, venues or StorageLocations.",
    source: "src/features/analyticsMcp/server/locationTools.ts",
  },

  // --- Marketing consent ---
  {
    topic: "Marketing email consent",
    rule: "A contact has consented to marketing email (CASL) when MarketingConsents has a row for that contact_uuid whose email equals the contact's current Contacts.email (compared trimmed and in lower case). A row for an older email does not count, and a contact who never ticked has not consented. The box is ticked by the customer on the Approve & Sign tab of the public quote page and is stored when the contract is signed: one row per ticked signing, with the exact text and sender line shown (consent_text, sender_line, language). Rows are never edited or deleted, so editing a contact's email later does not change them, and an unsubscribe (done in the email tool) is not recorded here. The box is not shown to a contact with no email.",
    source:
      "supabase/migrations/20261216130000_marketing_consents.sql, src/features/marketingConsent/logic/offerRule.ts",
  },

  // --- People ---
  {
    topic: "Roles",
    rule: "A user's roles come from: Users.is_admin (admin), Users.is_viewer (viewer), and an is_active = true row in AccountManagers, Drivers, Accountants, Developers or Maintainers. A user can have several. Users.role is legacy — do not use it. Users.status_uuid: 5d314da7-0a1e-4294-b012-ab74f6e07cd6 = active, 75dfeb9e-6c28-4839-a91c-a7333b0921c6 = invited, 7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5 = inactive (deactivated); join UserStatuses for the name.",
    source:
      "src/features/userAccess/logic/determineAccess.ts, src/features/manageTeam/constants.ts",
  },
  {
    topic: "Legacy columns",
    rule: "Seasons are not used by the app any more: Bleachers.summer_/winter_account_manager_uuid, summer_/winter_home_base_uuid, BleacherUsers, UserHomeBases and HomeBases are legacy. Use Bleachers.zone_uuid with AccountManagerZones for 'whose bleacher'. Drivers.account_manager_uuid is deprecated (zones replace it) but the scorecard still uses it for driver pay.",
    source: "supabase/migrations/20260604200000_zone_assignments.sql",
  },
];

export const DATA_DICTIONARY: DataDictionary = {
  // --- Sales and customers ---
  Events: {
    purpose:
      "One quote or booking for one customer event (the central sales table). See the Event status, Event total and Scorecard rules.",
    columns: {
      event_status:
        "draft | quoted | booked | unsigned_changes | lost — see the Event status rule.",
      contract_revenue_cents: "Grand total INCLUDING tax, in the sales office's currency.",
      tax_amount_cents: "Saved tax (may be a manual override, is_tax_overridden).",
      tax_percent: "Tax rate in percent (13 = 13%).",
      booked_at:
        "When it was first booked (signed); never cleared by a status change, so a quoted or lost event may keep it. Null for never-booked events. Count it as a sale only while event_status is booked / unsigned_changes.",
      quote_sent_at: "When the quote was first sent. Never changes after.",
      signing_likelihood:
        "The salesperson's estimate that the client signs, a whole number 0-100 (percent). NULL = not set, the value of every event until someone types one (0 is a real estimate, not 'missing'). Typed by hand on the quote page, and only while the event is draft or quoted; the number is kept, not cleared, when the event later becomes booked or lost, so do not read it as a forecast for booked or lost events.",
      created_by_user_uuid:
        "The quote owner (an account manager's Users.id); can be reassigned. Scorecard attribution.",
      sales_office_uuid: "Decides the currency. Null on older events.",
      setup_start: "Delivery/setup day; null = same day as event_start.",
      teardown_end: "Pickup/teardown day; null = same day as event_end.",
      total_seats: "Seats required when lenient = true.",
      lenient: "true: requirement is total_seats in any bleachers; false: the bleacher line items.",
      seven_row: "Legacy, unused.",
      ten_row: "Legacy, unused.",
      fifteen_row: "Legacy, unused.",
      hsl_hue: "Colour of the event's bar on the scheduling grid.",
      contact_uuid: "Customer contact.",
      finance_contact_uuid: "Billing contact.",
      lead_submission: "Raw website-form JSON; not null = inbound web lead.",
      lost_reason: "Why it was lost (required when lost; null on older lost events).",
      is_qbo:
        "Set by hand once staff entered the event in QuickBooks. A one-time backfill (migration 20261203120000) also set it to true on live booked events that had already ended and had a price of 0 or null, so true does not always mean staff ticked it.",
      qbo_invoice_id: "Invoice created by the QuickBooks integration.",
      qbo_invoice_mismatch:
        "The QuickBooks invoice differs from the quote (reasons in qbo_invoice_mismatch_reasons, JSON).",
      invoice_number: "App-generated unique number.",
      deleted: "Soft delete — filter deleted = false.",
      address_uuid: "Event site; its state_province decides the zone.",
      goodshuffle_url: "Legacy link to the old booking system.",
      conversation_uuid:
        "The event's internal chat (Conversations.id). Always equals Events.id; set when the event is created and never changed.",
    },
  },
  EventLineItems: {
    purpose:
      "Priced lines on a quote: bleachers (bleacher_type_uuid set), services, and discounts (negative value_cents).",
    columns: {
      value_cents: "Unit price in cents; negative = discount.",
      quantity: "Line total = value_cents × coalesce(quantity, 1).",
      currency: "The event's currency — the reliable place to read it.",
      is_template: "Always false; ignore.",
      is_price_overridden: "Price typed by hand instead of from Prices.",
    },
  },
  BleacherEvents: {
    purpose: "Which bleachers are assigned to which event.",
    columns: {
      setup_text: "Setup note for this bleacher at this event.",
      teardown_text: "Teardown note.",
    },
  },
  Blocks: { purpose: "Free-text note on one bleacher for one date on the scheduling grid." },
  EventTypes: { purpose: "Kinds of event (used in pricing)." },
  Prices: {
    purpose: "Price matrix: bleacher type × event type × rental duration × currency.",
    columns: { price_cents: "Price per bleacher for that duration." },
  },
  PriceDurations: { purpose: "Rental-length bands (min_days..max_days) used by Prices." },
  BleacherTypes: {
    purpose:
      "Bleacher types (e.g. '10 Row'): the category that quotes and prices use. Not the model code: that is BleacherModels.",
    columns: { description: "Copied into quote line items." },
  },
  BleacherModels: {
    purpose:
      "Manufacturer model codes of bleachers (TSP15-450, BR7-108). Not the pricing type: that is BleacherTypes.",
    columns: {
      name: "Unique ignoring case, spaces and hyphens ('BR7-100' = 'BR-7-100'). Cannot be renamed or removed from the app.",
    },
  },
  Contacts: {
    purpose: "Customer people; belong to a Company.",
    columns: {
      default_venue_uuid: "Venue pre-filled on new quotes.",
      emails_pulled_address:
        "The address (lowercased) whose past emails the server has saved onto this contact from every company mailbox. When it differs from email (a new contact, a changed email, or not reached yet), the contact's older emails may be missing from ContactEmailMessages; newer ones arrive by themselves either way. Server-written; the app cannot change it.",
      emails_pulled_at: "When emails_pulled_address was last set.",
    },
  },
  Companies: { purpose: "Customer organisations." },
  AlloCommunications: {
    purpose:
      "Calls and texts from Allô, our phone system: one row per call or SMS/MMS, written only by the server: the Allô webhook as calls end and texts are sent or received (and when a call's summary or tags change), and the Allô Backfill in Dev Tools for history. Allô sends no event for other edits or for deletions, so a row can be older than Allô's copy until the Backfill runs, and a call or text deleted in Allô stays here. No link to a contact: match counterparty_e164 to a contact's or company's phone number. Allô's own values are stored as sent, in capitals.",
    columns: {
      allo_id: "Allô's id (cll-… for a call, msg-… for a text). Unique.",
      kind: "CALL or SMS. An MMS is an SMS with message_type MMS. Faxes are not stored.",
      direction: "INBOUND (they reached us) or OUTBOUND (we reached them).",
      occurred_at: "When the call started or the text was sent, UTC.",
      allo_line_e164: "Our Allô line that took or placed it, E.164.",
      counterparty_e164:
        "The customer's (other party's) number, E.164 as Allô sends it. Several contacts sharing an office line all match. A blocked or withheld caller may not have a normal number.",
      handled_by_email: "The Allô user who handled it; match to Users by email.",
      call_result:
        "Calls only. ANSWERED, VOICEMAIL, RECEIVED (missed: no answer, no voicemail), CLOSED (caller hung up while ringing), BLOCKED, FAILED, FAILED_EXTERNAL, TRANSFERRED_AI, TRANSFERRED_EXTERNAL. Count a missed call as RECEIVED or CLOSED. Allô may add new values.",
      duration_seconds: "Calls only. Whole call, ringing included.",
      summary: "Calls only. Allô's AI summary in Markdown; may be regenerated by Allô.",
      transcript:
        'Calls only. JSON [{ source: "USER" (our side) | "EXTERNAL" (them), time, text }].',
      recording_storage_path:
        "Unused, always null: recordings are not copied, the app fetches them from Allô when played.",
      content: "Texts only. The message body; empty for a picture-only MMS.",
      sms_status: "Texts only. Delivery status from Allô, e.g. DELIVERED.",
      raw: "Allô's whole item as received, including fields with no column of their own.",
    },
  },
  AlloCommunicationAttachments: {
    purpose: "Files on an Allô text (MMS pictures and the like), one row per file.",
    columns: {
      storage_path:
        "Unused, always null: files are not copied, the app fetches them from Allô when opened.",
    },
  },
  Venues: { purpose: "Named event locations; picking one copies its address onto the event." },
  Addresses: {
    purpose:
      "Postal addresses with coordinates. An event linked to a venue shares the venue's row on purpose; anything else should have its own (a work tracker editing a shared one gets a copy).",
    columns: {
      state_province: "Full name or code; decides an event's zone.",
      latitude:
        "Null = never geocoded (most rows before 2026-11 had none). Set by the address field, by geocoding website leads on the server, or by the Address Backfill. Exclude nulls from anything distance-based.",
      country: "ISO-2 code (US, CA) when set.",
    },
  },
  AddressBackfillChanges: {
    purpose:
      "Log of the Address Backfill (Dev Tools): one row per address it gave a map position, so a run can be reverted. Not business data.",
    columns: {
      run_uuid: "One press of Run; every change of that run shares it.",
      source: "twin = copied from an identical address; google = Google's confident answer.",
      before:
        "JSON { latitude, longitude, place_id, country } before the change (usually all null).",
      after: "JSON of what the backfill wrote.",
      reverted_at:
        "Set when the change was reverted; the address then holds `before` again, unless someone had edited it since.",
    },
  },
  SalesOffices: {
    purpose:
      "Selling/billing entity: one QuickBooks file and one currency each (Ontario = CAD, Florida LLC = USD). Not a region.",
    columns: {
      quickbook_uuid: "QuickBooks connection (not readable here); decides currency.",
      hst_number:
        "The office's HST registration number (9 digits, 2 letters, 4 digits). Printed as 'HST: ...' in the header of a quote or invoice PDF and of the customer's page, only when the quote is in CAD. Null prints nothing.",
    },
  },
  ContractSignatures: {
    purpose: "Customer signatures; at most one active per event.",
    columns: {
      status:
        "active, or invalidated when the contract changed after signing: a new price, line item, installment percentage or installment due date, or a hand change of the first installment's due date (the day the database writes at the first booking does not count).",
    },
  },
  TermsAndConditions: { purpose: "Contract templates (HTML); is_default marks the default." },
  MarketingConsents: {
    purpose:
      "Proof that a customer ticked the optional marketing-email box (CASL) when signing. One row per ticked box, never edited or deleted. Not a flag on the contact: see the business rule 'Marketing email consent'.",
    columns: {
      email:
        "The contact's email at the time of the tick; later changes of the contact's email do not touch it.",
      contract_signature_uuid:
        "The signing (ContractSignatures) the box was ticked at; the source of the consent. Unique: one row per signing.",
      language: "en or fr: the language of consent_text and sender_line.",
      consent_text: "The checkbox text exactly as the customer saw it.",
      sender_line:
        "The sender line (office name, address, phone, website) exactly as the customer saw it.",
      consented_at: "When the server stored the tick (UTC).",
    },
  },
  EventChangeLog: {
    purpose: "Audit trail of changes to events (field_name, prev_value, next_value, who, when).",
    columns: {
      field_name:
        "With action_type = 'send': 'email_sent' = the quote was emailed to the client (Send to Client); 'rejection_email_sent' = the rejection email offered after marking the quote Lost — not a quote send, so do not count it as one. next_value holds the recipients.",
    },
  },
  ScorecardTargets: {
    purpose: "Per-account-manager goals for the sales scorecard (weekly, quarterly, annual).",
    columns: { gross_margin_percent_weekly: "Target percent, not cents." },
  },
  SubrentalEvents: {
    purpose:
      "Request to lend a bleacher to another zone (requested_zone_uuid) for event_start..event_end. Not a sale; no money.",
    columns: { status: "pending | accepted | denied." },
  },
  BlockedCustomerEmails: { purpose: "Customer email addresses the team blocked." },

  // --- Payments ---
  PaymentInstallments: {
    purpose: "An event's payment schedule.",
    columns: {
      percentage_bps: "Share of the event total, basis points (10000 = 100%).",
      due_date:
        "Day the installment is due. Empty only for the installment due on signing of an event that has never been booked and has not been given a date by hand.",
      due_on_signing:
        "True for the first installment of a schedule: due the day the event is first booked. Its due_date is written once by the database (first signature, else booked_at); after that only an admin or an accountant changes it, by hand, to any date.",
      amount_cents: "Deprecated; null on new rows. Use percentage_bps.",
      currency: "The event's currency.",
    },
  },
  PaymentHistory: {
    purpose: "Ledger of money received (append-only; negative rows are refunds or corrections).",
    columns: {
      status: "Count only 'succeeded'.",
      deleted_at: "Not null = voided; exclude.",
      entry_source: "stripe (online payment) or manual (entered by accounting).",
      installment_id: "Installment it is applied to.",
      intended_installment_id: "Installment the customer meant to pay.",
    },
  },
  ArEventTasks: {
    purpose:
      "Collections follow-up on an overdue booked event; auto-created when money is due, auto-completed when paid or lost.",
  },
  StripeConnections: { purpose: "Connected Stripe accounts per sales office." },

  // --- Trips and drivers ---
  WorkTrackers: {
    purpose:
      "One trip or job for one driver on one date (deliveries, pickups, moves, repairs). See the Trip status and Driver pay rules.",
    columns: {
      status: "See the Trip (work tracker) status rule.",
      pay_cents:
        "Driver pay for this trip, pre-tax, in the driver's currency. Source of truth for pay.",
      bleacher_uuid: "Bleacher the office assigned.",
      actual_bleacher_uuid:
        "Bleacher the driver confirmed at inspection; null = not confirmed yet.",
      pickup_event_uuid: "Event this trip picks up from (set by a trigger); null = from storage.",
      dropoff_event_uuid: "Event this trip delivers to (set by a trigger); null = to storage.",
      distance_meters: "Loaded haul, pickup to dropoff.",
      drive_minutes: "Loaded haul time.",
      deadhead_in_distance_meters: "Empty drive to the pickup (auto planner only).",
      return_home_distance_meters:
        "Empty drive home after the day's last trip (auto planner only).",
      previous_work_tracker_uuid: "Trip this one follows on the same day; null = starts from home.",
      auto_work_tracker_id:
        "Set when the auto planner made it; cleared when someone edits it by hand.",
      pickup_time: "Legacy text; use pickup_time_mode / pickup_time_start / pickup_time_end.",
      dropoff_time: "Legacy text; use dropoff_time_mode / dropoff_time_start / dropoff_time_end.",
      history_json: "Snapshot written when the trip finishes (addresses, line items, inspections).",
      status_changed_at: "When the status last changed.",
      worktracker_group_uuid: "The driver's pay week.",
      work_tracker_type_uuid:
        "Kind of work (WorkTrackerTypes). A repair_maintenance tracker pays a driver for a repair: that amount is already inside the repair (MaintenanceEvents), so the Bleacher ROI does not count it.",
      user_uuid: "Legacy; use driver_uuid.",
    },
  },
  WorkTrackerLineItems: {
    purpose:
      "Pay lines of a trip (hauling, deadhead, setup, teardown, maintenance, per_diem, custom). Their total is WorkTrackers.pay_cents.",
    columns: {
      qty_decimal: "The real quantity. Line total = round(qty_decimal × unit_amt_cents).",
      quantity: "Deprecated rounded copy of qty_decimal.",
      is_automatically_managed: "Setup/teardown line the app adds or removes automatically.",
    },
  },
  WorkTrackerGroups: {
    purpose: "One driver's pay for one Monday–Sunday week.",
    columns: {
      status: "QuickBooks bill state — see the Weekly pay groups rule.",
      is_paid: "Set by hand when the money went out. Use this for 'paid'.",
      qbo_bill_id:
        "The QuickBooks bill of the week. Set = the week is billed and its work trackers are locked.",
      bill_needs_update:
        "True when an administrator changed a locked work tracker after the bill was made, in a way that touches the bill (pay, type, an address, leaving the week, a delete), or a tracker changed while the bill was being made. Cleared only by Update Bill.",
    },
  },
  WorkTrackerLockedEdits: {
    purpose:
      "One row per Save of a work tracker in a week that has a QuickBooks bill, made by an administrator with a reason (the lock is described under Weekly pay groups).",
    columns: {
      work_tracker_uuid:
        "The work tracker that was changed. It may no longer exist: the Save may have deleted it.",
      reason: "Why the administrator unlocked it, in their words.",
      changes:
        "What the database recorded: a list of {table, op, fields (from/to) or row}. Written by the database, not the app. An address is recorded as pickup_address / dropoff_address, its line of text, not as an id.",
      bill_changed: "True when the change touches what the QuickBooks bill holds.",
      closed_at: "Empty while the Save is running.",
      emailed_at:
        "When finance@ was emailed about it. Empty = not emailed yet: the browser could not send it and the daily job has not run or could not send it either. A row left with closed_at empty stops working two minutes after created_at.",
    },
  },
  WorkTrackerTypes: {
    purpose:
      "Kind of work: code trip, repair_maintenance or site_visit_cleaning_other (null code = legacy type).",
  },
  WorkTrackerInspections: {
    purpose:
      "Driver's pre-trip (WorkTrackers.pre_inspection_uuid) or post-trip (post_inspection_uuid) inspection.",
    columns: {
      answers_json:
        "TEXT holding JSON: object keyed per question with question_text, question_type and answer_text / answer_boolean.",
      bleacher_uuid: "Bleacher inspected; null on older rows.",
      issues_found: "The driver reported a problem.",
    },
  },
  InspectionQuestions: { purpose: "The driver inspection checklist." },
  InspectionPhotos: { purpose: "Photos taken during an inspection (files, not data)." },
  Drivers: {
    purpose: "Driver profiles and pay settings, linked to Users. Count only is_active.",
    columns: {
      vendor_uuid: "Null = employee; set = contractor paid through that vendor.",
      pay_rate_cents: "Flat haul rate per pay_per_unit when no DriverPayRanges band matches.",
      pay_per_unit: "KM, MI or HR.",
      deadhead_cents: "Deadhead rate per unit.",
      setup_cents: "Pay per setup.",
      teardown_cents: "Pay per teardown.",
      tax_dec: "Tax rate in percent added to the weekly pay.",
      tax: "Deprecated rounded copy of tax_dec.",
      account_manager_uuid:
        "Deprecated (zones replace it); still used by the scorecard for driver pay.",
      exclude_from_auto_work_trackers: "The auto planner never assigns this driver.",
      address_uuid: "Driver's home.",
      app_version: "Driver app version last reported.",
      bucket_count: "Internal sync diagnostic.",
      sync_version: "Internal sync diagnostic.",
    },
  },
  DriverPayRanges: {
    purpose:
      "Haul pay bands per driver: one rate for the whole trip by trip size (not progressive).",
    columns: {
      rate: "Dollars per unit (NOT cents).",
      min_value: "Inclusive, in the driver's pay_per_unit.",
      max_value: "Exclusive; null = no upper limit.",
    },
  },
  DriverZones: { purpose: "Which zones a driver works in." },
  DriverUnavailability: { purpose: "Dates a driver is not available." },
  DriverDocuments: {
    purpose: "Driver licence, insurance and medical-card photos (files, not data).",
  },
  DriverScorecardStatsPerDriver: {
    purpose: "Trigger-maintained yearly totals per driver from WorkTrackers (all statuses).",
  },
  DriverScoreCardStats: {
    purpose:
      "Trigger-maintained company totals by year and key (maintenance_cost_per_year, cents).",
  },
  DriverSurveys: { purpose: "Driver satisfaction surveys." },
  DriverSurveyQuestions: { purpose: "Questions of a driver survey (kind scale_1_10 or text)." },
  DriverSurveyResponses: {
    purpose: "One answered survey question; submission_uuid groups one submission.",
    columns: { score: "1–10; null for text questions." },
  },
  Vehicles: { purpose: "Drivers' tow vehicles." },
  AutoWorkTrackerSettings: { purpose: "Settings of the auto work-tracker planner (one row)." },
  RouteCache: { purpose: "Internal: cached Google road distances between points for the planner." },
  AutoWorkTrackerRuns: {
    purpose:
      "One run of the auto work-tracker planner (Create work trackers): zone, week, version, settings, totals.",
    columns: {
      auto_work_tracker_id: "The '<zone>|<week start>' key the run stamped on its WorkTrackers.",
      settings: "JSON: the planner settings the run used.",
      result: "JSON: the run's totals (created, unplaced, road-time sources...).",
      discarded_at: "Set when the run's drafts were bulk deleted, e.g. to try other settings.",
    },
  },
  AutoWorkTrackerRunTrips: {
    purpose:
      "Each work tracker a planner run created, as the planner wrote it. Compare with WorkTrackers to see what dispatch changed.",
    columns: {
      work_tracker_uuid:
        "The WorkTrackers row it created (no foreign key: a missing tracker means it was deleted).",
      snapshot:
        "JSON: { tracker: WorkTrackers columns, lineItems: WorkTrackerLineItems rows } as created.",
    },
  },
  DeliveryProofs: {
    purpose:
      "GPS proof of delivery: one row per completed work tracker, written by a daily cron from the bleacher's Linxup GPS.",
    columns: {
      status:
        "verified (within 500 m of the drop-off after Complete), not_found (reported after Complete, never within 500 m), waiting (no report yet), no_gps (no tracker, or nothing before the next move / within 3 days), no_location (drop-off has no coordinates).",
      final: "True once the check is over; false rows are checked again by the next run.",
      bleacher_uuid: "The bleacher actually hauled (actual_bleacher_uuid, else bleacher_uuid).",
      distance_meters: "From the drop-off to the closest GPS stop/position in the window.",
      window_end:
        "When the bleacher's next move began (end of the window); null if it had not moved.",
      evidence_place:
        "Where the GPS saw it: Linxup's geofence name, else the stop's street and city.",
      evidence_until: "When that GPS stop ended; null if still there when checked.",
      gps_last_report_at:
        "The tracker's last report of any kind when checked; an old one means a dead or unplugged tracker.",
    },
  },
  AutoWorkTrackerFeedback: {
    purpose:
      "Why someone edited or deleted a planner-made work tracker, or discarded a run, in their own words.",
    columns: { kind: "edit, delete or discard." },
  },

  // --- Fleet ---
  Bleachers: {
    purpose:
      "The fleet: one mobile bleacher trailer each. People refer to them by bleacher_number.",
    columns: {
      bleacher_number: "The number people use for a bleacher.",
      zone_uuid: "The zone that owns it (authoritative).",
      deleted: "Soft delete — filter deleted = false.",
      model_uuid: "The bleacher's model (BleacherModels.id); null = not set.",
      asset_value_cents: "Asset value, always USD; null = not set, which is not zero.",
      summer_account_manager_uuid: "Legacy, unused.",
      winter_account_manager_uuid: "Legacy, unused.",
      summer_home_base_uuid: "Legacy label.",
      winter_home_base_uuid: "Legacy label.",
      linxup_device_id:
        "IMEI of the Linxup GPS tracker (not unique). Positions come from the bleacher_locations tools.",
      trailer_length_in: "Inches; replaces trailer_length (feet).",
      trailer_height_in: "Inches; replaces height_folded_ft.",
    },
  },
  BleacherAnnualInspections: {
    purpose: "Yearly safety inspections; history kept, the newest row is current.",
  },
  BleacherMaintEvents: {
    purpose: "Which bleachers a repair covers (kept in step with MaintenanceLineItems).",
  },
  BleacherUsers: { purpose: "Legacy seasonal bleacher assignments — not used." },
  StorageLocations: { purpose: "Yards and lots where bleachers are stored." },
  HomeBases: { purpose: "Legacy yard labels — not used." },
  UserHomeBases: { purpose: "Legacy — not used." },
  Zones: {
    purpose: "Sales/operations regions. Bleachers, drivers and account managers belong to zones.",
  },
  ZoneStateProvinces: { purpose: "Which states/provinces belong to which zone (one zone each)." },
  AccountManagerZones: { purpose: "Which zones an account manager owns (is_lead = lead manager)." },
  DamageReports: {
    purpose: "Damage reported on a bleacher. Open while resolved_at IS NULL. See the Damage rule.",
    columns: {
      seat_damage: "none | minor | major.",
      haul_damage: "none | minor | major.",
      is_safe_to_sit: "Legacy; false counts as major.",
      is_safe_to_haul: "Legacy; false counts as major.",
      resolved_at:
        "Closed by a manager: when a linked repair is Completed, or by hand with Mark as Resolved, which needs no repair (maintenance_event_uuid stays empty).",
      fixed_by_driver: "A driver says they fixed it (not a resolution).",
      photos_uploaded:
        "False while the photos are still uploading; the Damage Reports page and the Dashboard & Analytics card hide those reports.",
      maintenance_event_uuid: "The repair that addresses it.",
    },
  },
  DamageReportAcknowledgements: {
    purpose: "A driver confirming an existing damage report ('I saw this too').",
  },
  DamageReportCategories: { purpose: "Categories of a damage report (many per report)." },
  DamageCategories: {
    purpose: "Damage categories (Tires, Wiring, Jacks, …); is_active instead of delete.",
    columns: {
      name: "Unique. Cannot be renamed once a damage report or a repair line refers to the category (the database refuses it).",
      is_active:
        "false = switched off on the Maintenance Settings page: no longer offered for new damage reports and repair lines. Reports and lines that already have the category keep it, so count inactive categories in totals and reports about the past.",
    },
  },
  DamageReportPhotos: { purpose: "Photos of a damage report (files, not data)." },
  MaintenanceEvents: {
    purpose: "One repair = one vendor invoice. See the Repairs rule.",
    columns: {
      cost_cents: "Invoice total, in currency.",
      status: "inbound → triaged → waiting_repair → in_repair → confirm_repair → completed.",
      zone_uuid: "Zone the bleacher was in at event_start.",
    },
  },
  MaintenanceLineItems: {
    purpose:
      "Repair lines: one bleacher and damage category each, with labor, parts, tax, freight and credit card fee cents. The cost of a line is the sum of the five.",
    columns: {
      credit_card_fee_cents:
        "The credit card fee of the line (the Credit Card Fee field of the Add service / Edit service window), in the repair's currency, a plain amount typed by the user (not worked out from the other amounts, and not part of tax_cents). Part of the line's cost like labor, parts, tax and freight; 0 by default, also on every line made before 2026-12-17.",
      welding:
        "true when the line is welding work (the Welding checkbox of the Add service / Edit service window); false by default, also on every line made before 2026-12-11.",
      severity:
        "minor | major | routine, or NULL when whoever entered the repair gave none (optional since 2026-12-04). NULL means 'not stated', not 'minor'; do not count it as minor. Older lines made by the repair backfill carry 'minor' because the column was required then.",
    },
  },
  MaintenanceBudgets: {
    purpose: "Maintenance budget per year and currency.",
    columns: {
      currency:
        "USD or CAD, at most one budget per year and currency. Dashboard & Analytics joins a year's two budgets at 1 USD = 1.37 CAD (see Repair spend).",
      amount_cents: "The yearly budget in cents of its own currency. 0 counts as not set.",
    },
  },
  MaintenancePhotos: { purpose: "Photos of a repair (files, not data)." },
  PartsInventory: {
    purpose:
      "On-hand spare parts: one row is a kind of part held in a zone, by a driver or by nobody. Current stock only, no history. There is no total column: total cost = quantity * unit_cost_cents, empty when the unit cost is empty; sum it per currency.",
    columns: {
      unit_cost_cents:
        "Cost of one piece in the row's currency; null = unknown, which is not zero.",
      currency: "USD or CAD; never add the two.",
      driver_uuid: "Who holds the parts (Drivers.id); null = nobody in particular.",
      deleted: "Exclude deleted = true.",
    },
  },
  PartCategories: {
    purpose:
      "Categories of spare parts (Jacks, Tires) that PartsInventory rows are sorted into. Not damage categories: that is DamageCategories.",
    columns: {
      name: "Unique ignoring case. Never deleted: is_active = false switches a category off for new rows; old rows keep it. The app adds and renames categories; it never switches one off or deletes it, so is_active is false only where a developer set it.",
    },
  },
  Vendors: {
    purpose:
      "Supplier companies: repair shops, parts suppliers, and contractor drivers' companies.",
    columns: {
      status: "verified | caution | under_review | prospect | do_not_use; null on older rows.",
      type: "driver = a company that employs our drivers (paid through QuickBooks bills); repairs = a repair or parts company. Every vendor has exactly one.",
    },
  },

  // --- People ---
  Users: {
    purpose: "Everyone with an app login (staff and drivers). Roles: see the Roles rule.",
    columns: {
      role: "Legacy — do not use. Roles come from is_admin, is_viewer and the role tables.",
      status_uuid: "→ UserStatuses (active, invited, inactive).",
      expo_push_token: "Internal.",
      changelog_announcement_seen:
        "Internal: version of the newest release shown to them in the full-screen window.",
    },
  },
  UserStatuses: { purpose: "active, invited, inactive." },
  UserRoles: { purpose: "Legacy role names for Users.role — do not use." },
  AccountManagers: {
    purpose: "Users who sell. Count only is_active.",
    columns: { default_sales_office_uuid: "Office pre-filled on their new quotes." },
  },
  Accountants: { purpose: "Users with the accountant role (is_active)." },
  Developers: { purpose: "Users with the developer role (is_active)." },
  Maintainers: { purpose: "Users with the maintainer role (is_active)." },

  // --- Alerts and messages ---
  Alerts: {
    purpose:
      "System-computed warnings (scheduling conflict, no transportation, …); deleted when no longer true.",
  },
  UserAlerts: { purpose: "Who sees which alert, and whether they dismissed it." },
  Notifications: { purpose: "Log of push notifications sent to users." },
  Conversations: {
    purpose:
      "One chat thread. kind = 'event': the internal staff chat of the event whose Events.conversation_uuid points here (its id equals the event's id). kind = 'backlog' (since 2026-12): the chat of the backlog or roadmap ticket whose RoadmapTasks.conversation_uuid points here (its id equals the task's id). Never deleted: there is no deleted_at, and a hard-deleted event's or task's conversation is kept as it is.",
  },
  ConversationMessages: {
    purpose:
      "Messages of a conversation (is_system = automatic message, e.g. 'X joined', or a ticket's 'X made changes to the ticket.'; leave is_system rows out when counting what people wrote, and also a ticket's 'X created a ticket.', which is automatic but is_system = false since late 2026-12). Soft-deleted only: exclude deleted_at IS NOT NULL. Join to the event with Events.conversation_uuid = conversation_uuid, or to the ticket with RoadmapTasks.conversation_uuid = conversation_uuid (Conversations.kind says which). A message with a GIF has gif_url set (a link to KLIPY, gif_title says what it shows); one with a GIF only has the body ''.",
  },
  ConversationMessageAttachments: {
    purpose:
      "Files and photos on a conversation's messages, one row per file; the file itself is in storage (storage_path). Exclude rows with deleted_at set. A message with files only has the body ''.",
  },
  ConversationMessageMentions: { purpose: "@mentions in a conversation's messages." },
  ConversationMessageReactions: {
    purpose:
      "Emoji reactions on a conversation's messages: one row per message, person and emoji. Exclude rows with deleted_at set (the person took the reaction back).",
  },
  ConversationMessageReadReceipts: { purpose: INTERNAL },
  ConversationTypingIndicators: { purpose: INTERNAL },
  ConversationSubscriptions: {
    purpose:
      "Which staff follow a conversation (inbox, unread badge, notifications). Not an access list: every account can read every conversation. unread is a flag on top of unread messages: set by Mark as unread, or when someone reacts to that person's message, and cleared when they open the chat. notify is what they hear from the chat: all (default), mentions (mentions of them and replies to them only) or mute.",
  },
  ConversationMissedEmails: { purpose: INTERNAL },
  EventMessages: {
    purpose: "DEPRECATED 2026-12: replaced by ConversationMessages; do not query.",
  },
  EventMessageMentions: {
    purpose: "DEPRECATED 2026-12: replaced by ConversationMessageMentions; do not query.",
  },
  EventMessageReadReceipts: { purpose: INTERNAL },
  EventTypingIndicators: { purpose: INTERNAL },
  EventSubscriptions: {
    purpose: "DEPRECATED 2026-12: replaced by ConversationSubscriptions; do not query.",
  },
  EventAttachments: { purpose: "Files attached to a quote email (files, not data)." },
  EventFiles: { purpose: "Files uploaded to a quote or booking (files, not data)." },
  EventEmailLog: {
    purpose:
      "Each automatic email sent (or failed) for an event. trigger 'quote_sent_client' = the quote emailed to the client; 'quote_lost_client' = the rejection email after the quote was marked Lost (its template can come from an office other than the event's: a quote with no sales office can be sent one, and stays without an office).",
  },
  EmailMessages: {
    purpose:
      "Customer emails synced from Gmail (direction sent/received), plus emails written in the app. status: success = a real email in Gmail; sending = written in the app, being sent; error = could not be sent (error_text says why); draft = still being written, seen only by its writer (draft_owner_uuid). Exclude drafts, sending and error rows when counting emails: only status 'success' (or null, an older row) was really sent or received. Until 2026-12-11 a contact's Pull from Gmail also saved unsent Gmail drafts as direction 'received' (status success), from the mailbox owner; Dev Tools → Email Drafts Cleanup deletes those still drafts in Gmail, so a few may remain until it is run.",
    columns: {
      to_addresses: "Raw header text, e.g. 'Pat <pat@x.com>, …' — match with ILIKE.",
      draft_owner_uuid:
        "Users.id of the writer while the email is a draft; null on every other email. Set exactly when status = 'draft'.",
      draft_text:
        "What the writer has typed so far, on a draft only (bodies of other emails are in EmailMessageDetails).",
      draft_bcc: "A draft's Bcc addresses, comma separated.",
      draft_mode: "What the draft is: reply, replyAll, forward or compose (a new email).",
      draft_signature: "Whether the writer's Gmail signature will be added when the draft is sent.",
    },
  },
  EmailMessageDetails: {
    purpose:
      "Email bodies (text and HTML), one per email, saved by the server: when it saves an email from a Gmail push or the daily sync, when an email is sent, right after a contact's Pull from Gmail (as many as it gets through; the rest on the next pull), by the nightly job (up to about five minutes' worth of the ones still missing, newest first), or the first time an email without one is opened. Written only by the server; read by the app straight from Supabase, not synced. An email with no row here has simply not had its body saved yet. A row with both bodies empty is an email Gmail no longer had.",
    columns: {
      attachments_listed:
        "True when the email's files were saved in EmailMessageAttachments with the body. Null on bodies saved before 2026-12-08, before files were listed; the Email Bodies backfill saves those again.",
    },
  },
  EmailMessageAttachments: {
    purpose:
      "The files on an email (name, type, size), saved by the server with the email's body. Only the list: the files stay in Gmail. An email whose body is not saved yet has no rows, so no rows does not mean no attachments. Also the files a writer attaches to a draft in the app (storage_path set): those are uploaded to the email-draft-attachments storage bucket, seen only by the writer, and replaced by Gmail's own list once the email is sent.",
    columns: {
      storage_path:
        "Where a file attached in the app is stored (bucket email-draft-attachments, '<Users.id>/<email id>/<file id>/<name>'); null for files listed from Gmail.",
      draft_owner_uuid:
        "Users.id of the writer for a file attached in the app (set exactly when storage_path is); null for files listed from Gmail.",
      part_id: "Gmail's partId: where the file sits in the email, used to fetch it from Gmail.",
      is_inline:
        "Marked inline by the email (a logo, a signature picture). Shown inside the body when the body refers to it. Exclude these to count real attachments.",
      content_id: "The cid: the body uses to show an inline picture.",
    },
  },
  ContactEmailMessages: { purpose: "Links emails to contacts." },
  EmailTemplates: { purpose: "Automatic email templates." },
  EmailTemplateAttachments: { purpose: INTERNAL },
  EmailTriggerBindings: { purpose: "Which automatic emails are on, per sales office." },
  GmailMailboxSync: { purpose: INTERNAL },
  // --- Integrations and internal ---
  QboConnections: {
    purpose: "QuickBooks connections — not readable through this connector (credentials).",
  },
  ContactQboCustomers: { purpose: "Internal: contact → QuickBooks customer id." },
  EventTypeQboServices: { purpose: "Internal: event type → QuickBooks product." },
  ProvinceQboTaxCodes: { purpose: "Internal: province → QuickBooks tax code." },
  WorkTrackerTypeQboAccounts: { purpose: "Internal: work type → QuickBooks expense account." },
  ZoneQboClasses: { purpose: "Internal: zone → QuickBooks class." },
  McpQueryLog: {
    purpose: "Log of this connector's queries — not readable through this connector.",
  },
  AppVersionPolicy: { purpose: INTERNAL },
  BlueBook: { purpose: "Reference document links shown in the app." },
  ChangeLog: {
    purpose:
      "One row for each app version, with the day this environment got it (released_at). body_md is the full release notes up to 1.51.0, and only the title and a short description after it.",
  },
  DashboardFilterSettings: { purpose: INTERNAL },
  DevAllowedEmails: { purpose: INTERNAL },
  PerfEvents: { purpose: "Internal: app performance telemetry (kept 30 days)." },
  Tasks: { purpose: "Legacy, unused." },
  RoadmapQuarters: { purpose: "Internal: software development roadmap." },
  RoadmapSprints: { purpose: "Internal: software development roadmap." },
  RoadmapFeatures: { purpose: "Internal: software development roadmap." },
  RoadmapFeatureSprintLabels: { purpose: INTERNAL },
  RoadmapTasks: {
    purpose: "Internal: software development roadmap.",
    columns: {
      conversation_uuid:
        "The task's chat in Conversations (kind 'backlog'); always equal to the task's id. Set by the database when the task is inserted, never changed.",
    },
  },
  RoadmapTaskMessages: {
    purpose:
      "DEPRECATED 2026-12: replaced by ConversationMessages (the ticket's conversation); do not query. Only the driver app still writes here (its ticket notices), and each row is copied into ConversationMessages.",
  },
  RoadmapTaskMessageReadReceipts: { purpose: INTERNAL },
  RoadmapTaskSubscriptions: {
    purpose: "DEPRECATED 2026-12: replaced by ConversationSubscriptions; do not query.",
  },
  RoadmapTaskTypingIndicators: { purpose: INTERNAL },
  RoadmapAttachments: { purpose: INTERNAL },
};
