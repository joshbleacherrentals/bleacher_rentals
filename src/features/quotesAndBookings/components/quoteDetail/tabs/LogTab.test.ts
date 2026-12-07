import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FIELD_LABELS } from "../../../db/logEventChanges";
import {
  ChangeDetailModal,
  FILE_ADD_DETAIL,
  isClientEvent,
  getClientTitle,
  getTitle as logTitle,
  getDetail as logDetail,
} from "./LogTab";

type LogRow = {
  id: string;
  action_type: string | null;
  field_name: string | null;
  prev_value: string | null;
  next_value: string | null;
  changed_at: string | null;
  changed_by_user_uuid: string | null;
  first_name: string | null;
  last_name: string | null;
};

const ACTION_CONFIG: Record<string, { label: string }> = {
  create: { label: "Created" },
  update: { label: "Updated" },
  sign: { label: "Signed" },
  send: { label: "Sent" },
  status_change: { label: "Status Changed" },
  line_item_add: { label: "Added" },
  line_item_remove: { label: "Removed" },
  line_item_change: { label: "Changed" },
};

function getTitle(row: LogRow): string {
  const config = ACTION_CONFIG[row.action_type ?? "update"] ?? ACTION_CONFIG.update;
  const fieldLabel = FIELD_LABELS[row.field_name ?? ""] ?? row.field_name ?? "";

  if (row.action_type === "create") return "Project Created";
  if (row.action_type === "sign") return "Contract Signed";
  if (row.action_type === "send") return `Quote Sent to ${row.next_value ?? "client"}`;
  if (row.action_type === "line_item_add") return "Line Item Added";
  if (row.action_type === "line_item_remove") return "Line Item Removed";
  if (row.action_type === "line_item_change") return "Line Item Changed";
  return `${config.label}: ${fieldLabel}`;
}

function formatValue(val: string | null): string {
  if (val === null || val === undefined) return "—";
  try {
    const parsed = JSON.parse(val);
    if (typeof parsed === "object" && parsed !== null) {
      return JSON.stringify(parsed, null, 2);
    }
    return String(parsed);
  } catch {
    return val;
  }
}

function makeLog(overrides: Partial<LogRow> = {}): LogRow {
  return {
    id: "log-1",
    action_type: "update",
    field_name: "event_name",
    prev_value: "Old",
    next_value: "New",
    changed_at: "2026-06-12T10:00:00Z",
    changed_by_user_uuid: "user-1",
    first_name: "John",
    last_name: "Doe",
    ...overrides,
  };
}

describe("getTitle", () => {
  it("returns 'Project Created' for create action", () => {
    expect(getTitle(makeLog({ action_type: "create" }))).toBe("Project Created");
  });

  it("returns 'Contract Signed' for sign action", () => {
    expect(getTitle(makeLog({ action_type: "sign" }))).toBe("Contract Signed");
  });

  it("returns 'Quote Sent to <email>' for send action", () => {
    expect(getTitle(makeLog({ action_type: "send", next_value: "test@example.com" }))).toBe(
      "Quote Sent to test@example.com",
    );
  });

  it("returns 'Quote Sent to client' when no next_value", () => {
    expect(getTitle(makeLog({ action_type: "send", next_value: null }))).toBe(
      "Quote Sent to client",
    );
  });

  it("returns 'Updated: Event Name' for field update", () => {
    expect(getTitle(makeLog({ action_type: "update", field_name: "event_name" }))).toBe(
      "Updated: Event Name",
    );
  });

  it("returns 'Updated: Booked At' for a booked date change, with the two days as written", () => {
    const row = makeLog({
      action_type: "update",
      field_name: "booked_at",
      prev_value: "Nov 5, 2026",
      next_value: "Nov 12, 2026",
    });
    expect(logTitle(row)).toBe("Updated: Booked At");
    expect(formatValue(row.prev_value)).toBe("Nov 5, 2026");
    expect(formatValue(row.next_value)).toBe("Nov 12, 2026");
  });

  it("returns 'Status Changed: Status' for status_change", () => {
    expect(getTitle(makeLog({ action_type: "status_change", field_name: "event_status" }))).toBe(
      "Status Changed: Status",
    );
  });

  it("returns 'Updated: Account Manager' for AM change", () => {
    expect(getTitle(makeLog({ field_name: "created_by_user_uuid" }))).toBe(
      "Updated: Account Manager",
    );
  });

  it("returns 'Line Item Added' for line_item_add", () => {
    expect(getTitle(makeLog({ action_type: "line_item_add" }))).toBe("Line Item Added");
  });

  it("returns 'Line Item Removed' for line_item_remove", () => {
    expect(getTitle(makeLog({ action_type: "line_item_remove" }))).toBe("Line Item Removed");
  });

  it("returns 'Line Item Changed' for line_item_change", () => {
    expect(getTitle(makeLog({ action_type: "line_item_change" }))).toBe("Line Item Changed");
  });

  it("falls back to raw field_name when no label exists", () => {
    expect(getTitle(makeLog({ field_name: "custom_field" }))).toBe("Updated: custom_field");
  });

  it("falls back to empty string when field_name is null", () => {
    expect(getTitle(makeLog({ field_name: null }))).toBe("Updated: ");
  });
});

describe("isClientEvent", () => {
  it("returns true for client_* action types", () => {
    expect(isClientEvent(makeLog({ action_type: "client_page_view" }))).toBe(true);
    expect(isClientEvent(makeLog({ action_type: "client_tab_change" }))).toBe(true);
    expect(isClientEvent(makeLog({ action_type: "client_contract_signed" }))).toBe(true);
    expect(isClientEvent(makeLog({ action_type: "client_po_submitted" }))).toBe(true);
    expect(isClientEvent(makeLog({ action_type: "client_payment_started" }))).toBe(true);
    expect(isClientEvent(makeLog({ action_type: "client_language_change" }))).toBe(true);
  });

  it("returns false for internal action types", () => {
    expect(isClientEvent(makeLog({ action_type: "create" }))).toBe(false);
    expect(isClientEvent(makeLog({ action_type: "update" }))).toBe(false);
    expect(isClientEvent(makeLog({ action_type: "sign" }))).toBe(false);
    expect(isClientEvent(makeLog({ action_type: "send" }))).toBe(false);
  });

  it("returns false for null action_type", () => {
    expect(isClientEvent(makeLog({ action_type: null }))).toBe(false);
  });
});

describe("getClientTitle", () => {
  it("shows invoice number in page_view", () => {
    expect(
      getClientTitle(makeLog({ action_type: "client_page_view", next_value: "INV-2026-001" })),
    ).toBe("Viewed quote #INV-2026-001");
  });

  it("omits invoice number when next_value is null", () => {
    expect(getClientTitle(makeLog({ action_type: "client_page_view", next_value: null }))).toBe(
      "Viewed quote",
    );
  });

  it("shows destination tab in tab_change", () => {
    expect(
      getClientTitle(makeLog({ action_type: "client_tab_change", next_value: "Signed Contract" })),
    ).toBe('Navigated to "Signed Contract"');
  });

  it("shows signer name in contract_signed", () => {
    expect(
      getClientTitle(makeLog({ action_type: "client_contract_signed", next_value: "Jane Smith" })),
    ).toBe('Signed contract as "Jane Smith"');
  });

  it("contract_signed without name", () => {
    expect(
      getClientTitle(makeLog({ action_type: "client_contract_signed", next_value: null })),
    ).toBe("Signed contract");
  });

  it("shows PO number in po_submitted", () => {
    expect(
      getClientTitle(makeLog({ action_type: "client_po_submitted", next_value: "PO-999" })),
    ).toBe("Submitted PO #PO-999");
  });

  it("shows amount in payment_started", () => {
    expect(
      getClientTitle(makeLog({ action_type: "client_payment_started", next_value: "$1,500.00" })),
    ).toBe("Initiated payment of $1,500.00");
  });

  it("names a PDF download", () => {
    expect(getClientTitle(makeLog({ action_type: "client_pdf_download" }))).toBe("Downloaded PDF");
  });

  it("names a client language switch, so it is not filed as generic activity", () => {
    expect(
      getClientTitle(
        makeLog({
          action_type: "client_language_change",
          prev_value: "English",
          next_value: "French",
        }),
      ),
    ).toBe("Switched language to French");
  });

  it("returns 'Customer activity' for unknown client action type", () => {
    expect(getClientTitle(makeLog({ action_type: "client_unknown_future_action" }))).toBe(
      "Customer activity",
    );
  });
});

describe("formatValue", () => {
  it("returns '—' for null", () => {
    expect(formatValue(null)).toBe("—");
  });

  it("returns plain string as-is (e.g. resolved name)", () => {
    expect(formatValue("John Doe")).toBe("John Doe");
  });

  it("returns currency string as-is", () => {
    expect(formatValue("$5,000.00 USD")).toBe("$5,000.00 USD");
  });

  it("returns number from JSON string", () => {
    expect(formatValue("42")).toBe("42");
  });

  it("pretty-prints JSON objects", () => {
    expect(formatValue('{"a":1}')).toBe('{\n  "a": 1\n}');
  });

  it("returns non-JSON strings as-is", () => {
    expect(formatValue("not json {")).toBe("not json {");
  });
});

// ── Payment rows (docs/specs/accountant-quotes-09-payments-edit-delete-ui.md §3, §6.3) ──
//
// The tests above exercise a copy of `getTitle`; these call the real one, because what matters here
// is what LogTab does with a row whose field_name is `payment:<id>`.

const PAYMENT = {
  id: "11111111-2222-3333-4444-555555555555",
  amountCents: 12000,
  currency: "USD",
  paidAt: new Date("2026-08-14T12:00:00").toISOString(),
  createdAt: new Date("2026-08-14T15:30:00").toISOString(),
  paymentMethodType: "ach",
  entrySource: "manual" as const,
  installmentId: null,
  payerName: "Riverside High",
  reference: null,
  notes: null,
};

const paymentRow = (over: Partial<LogRow>): LogRow => ({
  id: "log-1",
  action_type: "payment_edit",
  field_name: `payment:${PAYMENT.id}`,
  prev_value: "Amount $100.00 · Method Check",
  next_value: "Amount $120.00 · Method ACH Payment",
  changed_at: "2026-08-15T10:00:00Z",
  changed_by_user_uuid: "user-1",
  first_name: "Sam",
  last_name: "Admin",
  ...over,
});

describe("payment rows — getTitle", () => {
  it("names an edited payment by what it is, resolved from payment:<id>", () => {
    expect(logTitle(paymentRow({}), [PAYMENT])).toBe(
      "Payment edited: $120.00 · ACH Payment · Aug 14, 2026",
    );
  });

  it("names a deleted payment the same way", () => {
    expect(
      logTitle(paymentRow({ action_type: "payment_delete", next_value: null }), [PAYMENT]),
    ).toBe("Payment deleted: $120.00 · ACH Payment · Aug 14, 2026");
  });

  it("falls back to a short id when the payment is not among the event's payments", () => {
    expect(logTitle(paymentRow({}), [])).toBe("Payment edited: Payment 11111111");
  });

  it("falls back to plain Payment when the field name carries no id", () => {
    expect(logTitle(paymentRow({ field_name: "payment" }), [PAYMENT])).toBe(
      "Payment edited: Payment",
    );
  });

  it("never prints the raw payment:<id> field name", () => {
    expect(logTitle(paymentRow({}), [])).not.toContain("payment:");
    expect(logTitle(paymentRow({}), [PAYMENT])).not.toContain(PAYMENT.id);
  });

  it("leaves every other row exactly as it was", () => {
    expect(
      logTitle({ ...paymentRow({}), action_type: "update", field_name: "event_name" }, []),
    ).toBe("Updated: Event Name");
    expect(logTitle({ ...paymentRow({}), action_type: "sign", field_name: "signature" }, [])).toBe(
      "Contract Signed",
    );
  });
});

describe("payment rows — getDetail", () => {
  it("shows an edit as the previous text and the next text", () => {
    expect(logDetail(paymentRow({}), [PAYMENT])).toBe(
      "Amount $100.00 · Method Check → Amount $120.00 · Method ACH Payment",
    );
  });

  it("shows a deletion as the description of the payment, when the title does not already say it", () => {
    const row = paymentRow({
      action_type: "payment_delete",
      prev_value: "$120.00 · ACH Payment · Aug 14, 2026",
      next_value: null,
    });
    // Found among the payments: the title already carries the description, so nothing repeats it.
    expect(logDetail(row, [PAYMENT])).toBeNull();
    // Not found: the title is only a short id, and the row's own description is all there is.
    expect(logDetail(row, [])).toBe("$120.00 · ACH Payment · Aug 14, 2026");
  });

  it("S4: a deletion row shows no reason — it never carries one", () => {
    const row = paymentRow({
      action_type: "payment_delete",
      prev_value: "$120.00 · ACH Payment · Aug 14, 2026",
      next_value: null,
    });
    expect(`${logTitle(row, [])} ${logDetail(row, [])}`).not.toMatch(/reason/i);
  });

  it("has nothing to add for the rows it does not draw itself", () => {
    expect(logDetail({ ...paymentRow({}), action_type: "sign" }, [])).toBeNull();
  });

  it("D13: a file_add row reads 'File added: <name>' with the attached-and-saved note", () => {
    const row = {
      ...paymentRow({}),
      action_type: "file_add",
      field_name: "file",
      prev_value: null,
      next_value: "site plan.pdf",
    };
    expect(logTitle(row, [])).toBe("File added: site plan.pdf");
    expect(logDetail(row, [])).toBe("Attached to the email and saved to Files");
  });
});

// ── payment_add rows (docs/specs/event-change-log-01-payment-recorded.md §3, §5) ──

const addedRow = (over: Partial<LogRow> = {}): LogRow =>
  paymentRow({
    action_type: "payment_add",
    prev_value: null,
    next_value: "$25.00 · Check · Aug 14, 2026",
    ...over,
  });

describe("payment_add rows — getTitle", () => {
  it("reads 'Payment recorded: ' and the text saved in the row", () => {
    expect(logTitle(addedRow(), [])).toBe("Payment recorded: $25.00 · Check · Aug 14, 2026");
  });

  it("keeps the minus sign of a refund", () => {
    expect(logTitle(addedRow({ next_value: "-$50.00 · Check · Aug 14, 2026" }), [])).toBe(
      "Payment recorded: -$50.00 · Check · Aug 14, 2026",
    );
  });

  // R5: the title is the history of the moment, so an edit made later does not rewrite it.
  it("R5: does not change when the payment is edited, or is gone", () => {
    const row = addedRow();
    const title = "Payment recorded: $25.00 · Check · Aug 14, 2026";
    expect(logTitle(row, [])).toBe(title);
    expect(logTitle(row, [PAYMENT])).toBe(title);
    expect(logTitle(row, [{ ...PAYMENT, amountCents: 99900 }])).toBe(title);
    expect(logTitle(row, [{ ...PAYMENT, paymentMethodType: "cash" }])).toBe(title);
  });

  it("falls back to naming the payment from the list when the row saved no text", () => {
    expect(logTitle(addedRow({ next_value: null }), [PAYMENT])).toBe(
      "Payment recorded: $120.00 · ACH Payment · Aug 14, 2026",
    );
    expect(logTitle(addedRow({ next_value: null }), [])).toBe("Payment recorded: Payment 11111111");
  });

  it("never prints the raw payment:<id> field name", () => {
    expect(logTitle(addedRow(), [])).not.toContain("payment:");
    expect(logTitle(addedRow({ next_value: null }), [])).not.toContain(PAYMENT.id);
  });

  it("leaves the edit and delete titles as they were", () => {
    expect(logTitle(paymentRow({}), [PAYMENT])).toBe(
      "Payment edited: $120.00 · ACH Payment · Aug 14, 2026",
    );
    expect(
      logTitle(paymentRow({ action_type: "payment_delete", next_value: null }), [PAYMENT]),
    ).toBe("Payment deleted: $120.00 · ACH Payment · Aug 14, 2026");
  });
});

describe("payment_add rows — getDetail", () => {
  it("has no second line: the title carries it", () => {
    expect(logDetail(addedRow(), [])).toBeNull();
    expect(logDetail(addedRow(), [PAYMENT])).toBeNull();
    expect(logDetail(addedRow({ next_value: null }), [PAYMENT])).toBeNull();
  });
});

// ── file_upload and file_delete rows (docs/specs/event-change-log-02-file-upload-delete.md §3, §5) ──

const fileRow = (over: Partial<LogRow> = {}): LogRow =>
  paymentRow({
    action_type: "file_upload",
    field_name: "file",
    prev_value: null,
    next_value: "Check_Scan.pdf",
    ...over,
  });

const deletedFileRow = (over: Partial<LogRow> = {}): LogRow =>
  fileRow({
    action_type: "file_delete",
    prev_value: "Check_Scan.pdf",
    next_value: null,
    ...over,
  });

describe("file_upload and file_delete rows — getTitle", () => {
  it("names an uploaded file from the next value", () => {
    expect(logTitle(fileRow(), [])).toBe("File uploaded: Check_Scan.pdf");
  });

  it("names a deleted file from the previous value", () => {
    expect(logTitle(deletedFileRow(), [])).toBe("File deleted: Check_Scan.pdf");
  });

  it("falls back to 'file' when the row saved no name", () => {
    expect(logTitle(fileRow({ next_value: null }), [])).toBe("File uploaded: file");
    expect(logTitle(deletedFileRow({ prev_value: null }), [])).toBe("File deleted: file");
  });

  it("D4: file_add, for the send dialog, keeps its title", () => {
    expect(logTitle(fileRow({ action_type: "file_add" }), [])).toBe("File added: Check_Scan.pdf");
    expect(logTitle(fileRow({ action_type: "file_add", next_value: null }), [])).toBe(
      "File added: file",
    );
  });
});

describe("file_upload and file_delete rows — getDetail", () => {
  it("has no second line for either: the title carries the name", () => {
    expect(logDetail(fileRow(), [])).toBeNull();
    expect(logDetail(deletedFileRow(), [])).toBeNull();
    expect(logDetail(fileRow(), [PAYMENT])).toBeNull();
  });

  it("D4: file_add still carries 'Attached to the email and saved to Files'", () => {
    expect(logDetail(fileRow({ action_type: "file_add" }), [])).toBe(FILE_ADD_DETAIL);
    expect(FILE_ADD_DETAIL).toBe("Attached to the email and saved to Files");
  });
});

describe("file_upload and file_delete rows — the detail modal", () => {
  const modal = (log: LogRow) =>
    renderToStaticMarkup(
      createElement(ChangeDetailModal, { log, payments: [], onClose: () => {} }),
    );

  it("shows one 'File' block with the name for an upload, and no e-mail note", () => {
    const html = modal(fileRow());
    expect(html).toContain("File uploaded: Check_Scan.pdf");
    expect(html).toMatch(/>File<\/span>/);
    expect(html).toMatch(/<p[^>]*>Check_Scan\.pdf<\/p>/);
    expect(html).not.toContain("Attached to the email");
  });

  it("shows one 'File' block with the name for a delete, read from the previous value", () => {
    const html = modal(deletedFileRow());
    expect(html).toContain("File deleted: Check_Scan.pdf");
    expect(html).toMatch(/>File<\/span>/);
    expect(html).toMatch(/<p[^>]*>Check_Scan\.pdf<\/p>/);
    expect(html).not.toContain("Attached to the email");
  });

  it("shows a dash when the row has no name", () => {
    expect(modal(fileRow({ next_value: null }))).toMatch(/<p[^>]*>—<\/p>/);
    expect(modal(deletedFileRow({ prev_value: null }))).toMatch(/<p[^>]*>—<\/p>/);
  });

  it("names who did it and when, as every row does", () => {
    const html = modal(fileRow({ first_name: "Dana", last_name: "Whitfield" }));
    expect(html).toContain("Changed by");
    expect(html).toContain("Dana Whitfield");
  });

  it("D4: the modal of a file_add row is unchanged, with its note", () => {
    const html = modal(fileRow({ action_type: "file_add" }));
    expect(html).toContain("File added: Check_Scan.pdf");
    expect(html).toContain("Attached to the email and saved to Files");
  });
});

// docs/specs/payment-schedule-admin-accountant-edit.md §3.5: the schedule rows, and the row of the
// first installment's date.
describe("schedule rows — getTitle", () => {
  const row = (action_type: string, over: Partial<LogRow> = {}) =>
    makeLog({ action_type, field_name: "payment_schedule", ...over });

  it("titles the three kinds Installment Added, Removed and Changed", () => {
    expect(logTitle(row("schedule_add"))).toBe("Installment Added");
    expect(logTitle(row("schedule_remove"))).toBe("Installment Removed");
    expect(logTitle(row("schedule_change"))).toBe("Installment Changed");
  });

  it("titles the first date's row 'Updated: First Installment Date'", () => {
    expect(logTitle(makeLog({ action_type: "update", field_name: "first_installment_date" }))).toBe(
      "Updated: First Installment Date",
    );
  });
});

describe("schedule rows — getDetail", () => {
  const row = (action_type: string, over: Partial<LogRow> = {}) =>
    makeLog({ action_type, field_name: "payment_schedule", ...over });

  it("an added installment's second line is its text", () => {
    expect(
      logDetail(row("schedule_add", { prev_value: null, next_value: "Due Sep 30, 2026 · 25%" })),
    ).toBe("Due Sep 30, 2026 · 25%");
  });

  it("a removed installment's second line is its text", () => {
    expect(
      logDetail(row("schedule_remove", { prev_value: "Due Sep 30, 2026 · 25%", next_value: null })),
    ).toBe("Due Sep 30, 2026 · 25%");
  });

  it("a changed installment shows before → after", () => {
    expect(
      logDetail(
        row("schedule_change", {
          prev_value: "Due Sep 30, 2026 · 50%",
          next_value: "Due Sep 30, 2026 · 30%",
        }),
      ),
    ).toBe("Due Sep 30, 2026 · 50% → Due Sep 30, 2026 · 30%");
  });
});

describe("schedule rows — the detail modal", () => {
  const modal = (log: LogRow) =>
    renderToStaticMarkup(
      createElement(ChangeDetailModal, { log, payments: [], onClose: () => {} }),
    );
  const row = (action_type: string, over: Partial<LogRow> = {}) =>
    makeLog({ action_type, field_name: "payment_schedule", ...over });

  it("shows an added installment in a green block", () => {
    const html = modal(
      row("schedule_add", { prev_value: null, next_value: "Due Sep 30, 2026 · 25%" }),
    );
    expect(html).toContain("Installment Added");
    expect(html).toContain("Due Sep 30, 2026 · 25%");
    expect(html).toContain("bg-green-50");
  });

  it("shows a removed installment in a red block", () => {
    const html = modal(
      row("schedule_remove", { prev_value: "Due Sep 30, 2026 · 25%", next_value: null }),
    );
    expect(html).toContain("Installment Removed");
    expect(html).toContain("Due Sep 30, 2026 · 25%");
    expect(html).toContain("bg-red-50");
  });

  it("shows a changed installment as Before and After", () => {
    const html = modal(
      row("schedule_change", {
        prev_value: "Due Sep 30, 2026 · 50%",
        next_value: "Due Oct 15, 2026 · 30%",
      }),
    );
    expect(html).toContain("Installment Changed");
    expect(html).toContain("Before");
    expect(html).toContain("After");
    expect(html).toContain("Due Oct 15, 2026 · 30%");
  });

  it("shows the first date's row as Previous and New, like any update", () => {
    const html = modal(
      makeLog({
        action_type: "update",
        field_name: "first_installment_date",
        prev_value: "On signing",
        next_value: "Dec 15, 2026",
      }),
    );
    expect(html).toContain("Updated: First Installment Date");
    expect(html).toContain("On signing");
    expect(html).toContain("Dec 15, 2026");
  });
});

describe("sent email rows — getTitle", () => {
  const sent = (field_name: string) =>
    makeLog({ action_type: "send", field_name, next_value: "To: pat@x.com" });

  it("titles a quote send 'Quote Sent to …'", () => {
    expect(logTitle(sent("email_sent"))).toBe("Quote Sent to To: pat@x.com");
  });

  it("titles a rejection send 'Rejection Email Sent to …', not as a quote", () => {
    expect(logTitle(sent("rejection_email_sent"))).toBe("Rejection Email Sent to To: pat@x.com");
  });
});
