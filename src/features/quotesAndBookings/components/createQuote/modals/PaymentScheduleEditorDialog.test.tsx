import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  InstallmentDateCell,
  canRemoveInstallment,
  changeInstallmentDate,
} from "./PaymentScheduleEditorDialog";

const base = { id: "a", percentageBps: 5000, pctDisplay: "50" };

describe("InstallmentDateCell", () => {
  it("shows On signing, with no date input, for the first installment before it is booked", () => {
    const html = renderToStaticMarkup(
      <InstallmentDateCell
        index={0}
        installment={{ ...base, dueDate: "", dueOnSigning: true }}
        onChange={() => {}}
      />,
    );
    expect(html).toContain("On signing");
    expect(html).not.toContain("<input");
  });

  it("shows the day the database wrote, read-only, with its note", () => {
    const html = renderToStaticMarkup(
      <InstallmentDateCell
        index={0}
        installment={{ ...base, dueDate: "2026-11-26", dueOnSigning: true }}
        onChange={() => {}}
      />,
    );
    expect(html).toContain("Nov 26, 2026");
    expect(html).toContain("Set when the quote was first booked");
    expect(html).not.toContain("<input");
  });

  it("keeps a date input for every other row", () => {
    const html = renderToStaticMarkup(
      <InstallmentDateCell
        index={1}
        installment={{ ...base, id: "b", dueDate: "2026-12-01", dueOnSigning: false }}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('type="date"');
    expect(html).toContain('aria-label="Installment 2 due date"');
    expect(html).toContain('value="2026-12-01"');
  });
});

describe("canRemoveInstallment", () => {
  const rows = [
    { ...base, id: "a", dueDate: "", dueOnSigning: true },
    { ...base, id: "b", dueDate: "2026-12-01", dueOnSigning: false },
    { ...base, id: "c", dueDate: "2026-12-10", dueOnSigning: false },
  ];
  it("never lets the first (marked) row go", () => {
    expect(canRemoveInstallment(rows, rows[0])).toBe(false);
  });
  it("lets the other rows go while there are two or more", () => {
    expect(canRemoveInstallment(rows, rows[1])).toBe(true);
    expect(canRemoveInstallment(rows, rows[2])).toBe(true);
  });
  it("keeps the last remaining row", () => {
    expect(canRemoveInstallment([rows[0]], rows[0])).toBe(false);
    expect(canRemoveInstallment([{ ...rows[1] }], rows[1])).toBe(false);
  });
});

// docs/specs/payment-schedule-admin-accountant-edit.md §3.4: an admin or an accountant gets a date
// field in the first row; every other reader keeps the text.
describe("InstallmentDateCell: firstDateEditable", () => {
  it("shows a date input for the first row, with its value", () => {
    const html = renderToStaticMarkup(
      <InstallmentDateCell
        index={0}
        firstDateEditable
        installment={{ ...base, dueDate: "2026-11-26", dueOnSigning: true }}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('type="date"');
    expect(html).toContain('aria-label="Installment 1 due date"');
    expect(html).toContain('value="2026-11-26"');
    expect(html).not.toContain("Set when the quote was first booked");
  });

  it("shows an empty date input, with the On signing text under it, before the quote is booked", () => {
    const html = renderToStaticMarkup(
      <InstallmentDateCell
        index={0}
        firstDateEditable
        installment={{ ...base, dueDate: "", dueOnSigning: true }}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('type="date"');
    expect(html).toContain("On signing until the quote is booked");
  });

  it("is the same as before without the flag: text, no input", () => {
    const html = renderToStaticMarkup(
      <InstallmentDateCell
        index={0}
        firstDateEditable={false}
        installment={{ ...base, dueDate: "2026-11-26", dueOnSigning: true }}
        onChange={() => {}}
      />,
    );
    expect(html).not.toContain("<input");
    expect(html).toContain("Set when the quote was first booked");
  });

  it("leaves the other rows as they were", () => {
    const html = renderToStaticMarkup(
      <InstallmentDateCell
        index={1}
        firstDateEditable
        installment={{ ...base, id: "b", dueDate: "2026-12-01", dueOnSigning: false }}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('aria-label="Installment 2 due date"');
    expect(html).toContain('value="2026-12-01"');
  });
});

describe("canRemoveInstallment: the first row stays for everyone", () => {
  it("is still false for the marked row when the caller may move its date", () => {
    const rows = [
      { ...base, id: "a", dueDate: "2026-11-26", dueOnSigning: true },
      { ...base, id: "b", dueDate: "2026-12-01", dueOnSigning: false },
    ];
    expect(canRemoveInstallment(rows, rows[0])).toBe(false);
  });
});

describe("changeInstallmentDate", () => {
  const rows = [
    { ...base, id: "a", dueDate: "2026-11-26", dueOnSigning: true },
    { ...base, id: "b", dueDate: "2026-12-01", dueOnSigning: false },
  ];

  it("changes the date of another row for anyone", () => {
    expect(changeInstallmentDate(rows, "b", "2026-12-09", false)[1].dueDate).toBe("2026-12-09");
    expect(changeInstallmentDate(rows, "b", "2026-12-09", true)[1].dueDate).toBe("2026-12-09");
  });

  it("changes the first row's date only when the caller may move it", () => {
    expect(changeInstallmentDate(rows, "a", "2026-12-20", true)[0].dueDate).toBe("2026-12-20");
    expect(changeInstallmentDate(rows, "a", "2026-12-20", false)[0].dueDate).toBe("2026-11-26");
  });

  it("keeps a cleared field in the draft; the save never writes it", () => {
    expect(changeInstallmentDate(rows, "a", "", true)[0].dueDate).toBe("");
  });

  it("does not touch the rows it was not asked about", () => {
    const next = changeInstallmentDate(rows, "b", "2026-12-09", true);
    expect(next[0]).toBe(rows[0]);
  });
});
