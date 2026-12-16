import { describe, expect, it } from "vitest";
import { filtersForTemplate } from "./scorecardTemplates";

describe("filtersForTemplate", () => {
  it("counts only booked quotes as signed, so a re-sent quote's kept date is not a sale", () => {
    expect(
      filtersForTemplate("quotes-signed", "weekly", "this", null, "2026-12-16").statuses,
    ).toEqual(["booked"]);
    expect(
      filtersForTemplate("value-of-quotes-signed", "weekly", "this", null, "2026-12-16").statuses,
    ).toEqual(["booked"]);
  });
});
