import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { BUSINESS_RULES, DATA_DICTIONARY } from "./dataDictionary";

// docs/specs/analytics-mcp.md §11.5. That every table has an entry is checked by tsc (D8).
describe("DATA_DICTIONARY", () => {
  it("gives every table a purpose", () => {
    for (const [table, doc] of Object.entries(DATA_DICTIONARY)) {
      expect(doc.purpose.trim(), table).not.toBe("");
    }
  });

  it("has no empty column note", () => {
    for (const [table, doc] of Object.entries(DATA_DICTIONARY)) {
      for (const [column, note] of Object.entries(doc.columns ?? {})) {
        expect((note as string).trim(), `${table}.${column}`).not.toBe("");
      }
    }
  });
});

describe("BUSINESS_RULES", () => {
  it("each rule has a topic, a rule and a source", () => {
    for (const r of BUSINESS_RULES) {
      expect(r.topic.trim()).not.toBe("");
      expect(r.rule.trim(), r.topic).not.toBe("");
      expect(r.source.trim(), r.topic).not.toBe("");
    }
  });

  it("names source files that exist, so a rule can be checked against its code", () => {
    const root = resolve(__dirname, "../../..");
    for (const r of BUSINESS_RULES) {
      for (const path of r.source.split(",").map((s) => s.trim())) {
        expect(existsSync(resolve(root, path)), `${r.topic}: ${path}`).toBe(true);
      }
    }
  });

  // docs/specs/accountant-kpi.md §5: staff ask Claude about the KPI tab's numbers.
  it("explains the Days to collect KPI: what counts, the day, the range and the rounding", () => {
    const rule = BUSINESS_RULES.find((r) => r.topic === "Days to collect (KPI)");
    expect(rule).toBeDefined();
    for (const part of [
      "Days to collect Deposit",
      "Days to collect Final Payment",
      "event_status = 'booked'",
      "paid in full",
      "America/Toronto",
      "negative days",
      "rounded UP",
      "no PaymentInstallments",
    ]) {
      expect(rule!.rule, part).toContain(part);
    }
    expect(rule!.source).toContain("src/features/accountantKpi/utils/collectionDays.ts");
    expect(rule!.source).toContain("src/features/accountantKpi/utils/kpiAverages.ts");
  });

  // docs/specs/accountant-roi-05-tab.md §6: staff ask Claude about the ROI tab's numbers.
  it("explains the Bleacher ROI: which events make revenue and on which day, how costs are worked out, USD, ROI and margin and when they are empty", () => {
    const rule = BUSINESS_RULES.find((r) => r.topic === "Bleacher ROI (Accountant ROI tab)");
    expect(rule).toBeDefined();
    for (const part of [
      "event_status",
      "booked",
      "unsigned_changes",
      "PaymentHistory",
      "paid in full",
      "Events.event_start",
      "an All time range includes it",
      "America/Toronto",
      "tax",
      "discount",
      "WorkTrackers",
      "completed",
      "actual_bleacher_uuid",
      "pay_cents",
      "calculateDriverPay",
      "MaintenanceLineItems",
      "event_start",
      "linxup_device_id",
      "$120 a year",
      "1.37",
      "roicur",
      "in USD or in CAD",
      "divided by 1.37",
      "multiplied by 1.37",
      "no longer asks the Frankfurter",
      "Addresses.state_province",
      "Canadian province or territory",
      "USD",
      "ROI",
      "margin",
      "no number",
    ]) {
      expect(rule!.rule, part).toContain(part);
    }
    for (const file of [
      "src/features/accountantRoi/utils/bleacherEarnings.ts",
      "src/features/accountantRoi/utils/roiEventCurrency.ts",
      "src/features/accountantRoi/utils/trackerCosts.ts",
      "src/features/accountantRoi/utils/repairCosts.ts",
      "src/features/accountantRoi/utils/gpsCosts.ts",
      "src/features/accountantRoi/utils/roiNumbers.ts",
    ]) {
      expect(rule!.source, file).toContain(file);
    }
  });

  // docs/specs/repair-work-tracker.md §4.8 (D6): a Repair / Maintenance work tracker pays a driver for a
  // repair, and that amount is already inside the repair, so the ROI counts it once.
  it("says the Bleacher ROI does not count the work trackers of the type Repair / Maintenance, and why", () => {
    const rule = BUSINESS_RULES.find((r) => r.topic === "Bleacher ROI (Accountant ROI tab)");
    expect(rule!.rule).toContain("except those whose type is Repair / Maintenance");
    expect(rule!.rule).toContain("repair_maintenance");
    expect(rule!.rule).toContain("already inside the repair");
    expect(rule!.source).toContain("src/features/accountantRoi/hooks/useRoiCostData.ts");
    expect(DATA_DICTIONARY.WorkTrackers.columns?.work_tracker_type_uuid).toContain(
      "repair_maintenance",
    );
  });

  // docs/specs/accountant-roi-06-events-without-lines.md §6 (D26 to D29): the rule of an event with
  // no line items.
  it("explains the Bleacher ROI of an event with no line items: the contract amount without tax, shared equally over all attached bleachers, earned in full on the start date", () => {
    const rule = BUSINESS_RULES.find((r) => r.topic === "Bleacher ROI (Accountant ROI tab)");
    expect(rule).toBeDefined();
    for (const part of [
      "NO LINE ITEMS",
      "EventLineItems",
      "contract_revenue_cents",
      "without tax",
      "tax_amount_cents",
      "tax_percent",
      "equally",
      "BleacherEvents",
      "deleted bleachers included",
      "goes to nobody",
      "in full on the start date",
      "earns nothing",
    ]) {
      expect(rule!.rule, part).toContain(part);
    }
  });

  it("has unique topics", () => {
    const topics = BUSINESS_RULES.map((r) => r.topic);
    expect(new Set(topics).size).toBe(topics.length);
  });
});

// docs/specs/parts-inventory-tables.md §9: the two tables of the Parts Inventory page.
describe("the parts inventory tables", () => {
  it("explains PartsInventory: a row, current stock only, and that there is no total column", () => {
    const doc = DATA_DICTIONARY.PartsInventory;
    expect(doc.purpose).toContain("On-hand spare parts");
    expect(doc.purpose).toContain("Current stock only, no history");
    expect(doc.purpose).toContain("There is no total column");
    expect(doc.purpose).toContain("total cost = quantity * unit_cost_cents");
    expect(doc.purpose).toContain("sum it per currency");
  });

  it("explains the non-obvious columns of PartsInventory", () => {
    const columns = DATA_DICTIONARY.PartsInventory.columns ?? {};
    expect(columns.unit_cost_cents).toContain("null = unknown, which is not zero");
    expect(columns.currency).toContain("never add the two");
    expect(columns.driver_uuid).toContain("null = nobody in particular");
    expect(columns.deleted).toContain("Exclude deleted = true");
  });

  it("explains PartCategories as switched off, never deleted, and not the damage categories", () => {
    const doc = DATA_DICTIONARY.PartCategories;
    expect(doc.purpose).toContain("Categories of spare parts");
    expect(doc.purpose).toContain("DamageCategories");
    expect(doc.columns?.name).toContain("Unique ignoring case");
    expect(doc.columns?.name).toContain("is_active = false switches a category off");
    // docs/specs/parts-inventory-page.md §7: the page adds and renames, and never switches one off.
    expect(doc.columns?.name).toContain(
      "The app adds and renames categories; it never switches one off or deletes it, so is_active is false only where a developer set it.",
    );
  });

  it("names PartsInventory in the rule on soft deletes, and its currency in the currency rule", () => {
    const softDeletes = BUSINESS_RULES.find((r) => r.topic === "Soft deletes");
    expect(softDeletes?.rule).toContain("deleted = false on");
    expect(softDeletes?.rule).toContain("PartsInventory");
    const currency = BUSINESS_RULES.find((r) => r.topic.startsWith("Currency"));
    expect(currency?.rule).toContain("Parts have PartsInventory.currency.");
  });
});
