import { describe, expect, it } from "vitest";
import { paymentShares, type RoiPaymentRow } from "./paymentShares";

// docs/specs/accountant-roi-02-revenue.md §1 (R5, R6) and §3 (E5, E8, E9). G is the total with tax
// of the request's example event: 3,334,500 cents.
const G = 3_334_500;

function payment(
  id: string,
  amountCents: number | null,
  paidAt: string | null,
  overrides: Partial<RoiPaymentRow> = {},
): RoiPaymentRow {
  return {
    id,
    event_uuid: "E",
    installment_id: null,
    amount_cents: amountCents,
    currency: "USD",
    status: "succeeded",
    paid_at: paidAt,
    created_at: paidAt,
    deleted_at: null,
    ...overrides,
  };
}

const deltas = (shares: { deltaShare: number }[]) => shares.map((s) => s.deltaShare);

describe("paymentShares", () => {
  it("E5: half paid, paid in full, an overpayment and a refund", () => {
    const shares = paymentShares(
      [
        payment("p1", 1_667_250, "2026-03-10T15:00:00.000Z"),
        payment("p2", 1_667_250, "2026-04-10T15:00:00.000Z"),
        payment("p3", 100_000, "2026-05-10T15:00:00.000Z"),
        payment("p4", -500_000, "2026-06-10T15:00:00.000Z"),
      ],
      G,
      "USD",
    );
    expect(shares.map((s) => s.paymentId)).toEqual(["p1", "p2", "p3", "p4"]);
    expect(shares.map((s) => s.day)).toEqual([
      "2026-03-10",
      "2026-04-10",
      "2026-05-10",
      "2026-06-10",
    ]);
    // The overpayment is returned with a share of 0, so it can be seen.
    expect(deltas(shares).slice(0, 3)).toEqual([0.5, 0.5, 0]);
    // The refund first takes the surplus of 1,000 back, and only the rest lowers the share:
    // -4,000 / 33,345 = -0.11995801.
    expect(shares[3].deltaShare).toBeCloseTo(-0.11995801, 8);
    expect(shares[3].deltaShare).toBeCloseTo(-4_000 / 33_345, 12);
  });

  it("E8: a deleted payment, a payment in another currency and one that is not succeeded earn nothing", () => {
    const shares = paymentShares(
      [
        payment("good", 1_667_250, "2026-03-10T15:00:00.000Z"),
        payment("deleted", 1_667_250, "2026-03-11T15:00:00.000Z", {
          deleted_at: "2026-03-12T10:00:00.000Z",
        }),
        payment("cad", 1_667_250, "2026-03-12T15:00:00.000Z", { currency: "CAD" }),
        payment("pending", 1_667_250, "2026-03-13T15:00:00.000Z", { status: "pending" }),
        payment("failed", 1_667_250, "2026-03-14T15:00:00.000Z", { status: "failed" }),
      ],
      G,
      "USD",
    );
    // Only the good one is returned, and the others did not move its share.
    expect(shares).toEqual([{ paymentId: "good", day: "2026-03-10", deltaShare: 0.5 }]);
  });

  it("counts only the payments in the currency of the event: a Canadian event", () => {
    const shares = paymentShares(
      [
        payment("usd", 1_667_250, "2026-03-10T15:00:00.000Z"),
        payment("cad", 1_667_250, "2026-03-11T15:00:00.000Z", { currency: "CAD" }),
      ],
      G,
      "CAD",
    );
    expect(shares).toEqual([{ paymentId: "cad", day: "2026-03-11", deltaShare: 0.5 }]);
  });

  it("E9: a payment at 03:00 UTC lands on the day before, in either timestamp shape", () => {
    const shares = paymentShares(
      [
        payment("api", 100_000, "2026-11-10T03:00:00Z", { created_at: "2026-11-01T00:00:00Z" }),
        payment("local", 100_000, "2026-11-10 03:00:00+00", {
          created_at: "2026-11-02 00:00:00+00",
        }),
      ],
      G,
      "USD",
    );
    const dayOf = Object.fromEntries(shares.map((s) => [s.paymentId, s.day]));
    expect(dayOf).toEqual({ api: "2026-11-09", local: "2026-11-09" });
  });

  it("takes the day from created_at when paid_at is empty or cannot be read", () => {
    const shares = paymentShares(
      [
        payment("empty", 100_000, null, { created_at: "2026-11-10 03:00:00+00" }),
        payment("garbage", 100_000, "not a date", { created_at: "2026-11-12T15:00:00.000Z" }),
      ],
      G,
      "USD",
    );
    const dayOf = Object.fromEntries(shares.map((s) => [s.paymentId, s.day]));
    expect(dayOf).toEqual({ empty: "2026-11-09", garbage: "2026-11-12" });
  });

  it("drops a payment whose time cannot be read, and it does not move the others", () => {
    const shares = paymentShares(
      [
        payment("good", 1_667_250, "2026-03-10T15:00:00.000Z"),
        payment("no-time", 1_667_250, null, { created_at: null }),
        payment("bad-time", 1_667_250, "nope", { created_at: "also nope" }),
      ],
      G,
      "USD",
    );
    expect(shares).toEqual([{ paymentId: "good", day: "2026-03-10", deltaShare: 0.5 }]);
  });

  it("G = 0: every counted payment is returned and none has a share", () => {
    const shares = paymentShares(
      [
        payment("p1", 1_667_250, "2026-03-10T15:00:00.000Z"),
        payment("p2", 100_000, "2026-04-10T15:00:00.000Z"),
      ],
      0,
      "USD",
    );
    expect(shares.map((s) => s.paymentId)).toEqual(["p1", "p2"]);
    expect(deltas(shares)).toEqual([0, 0]);
  });

  it("a payment with no amount counts as 0", () => {
    const shares = paymentShares([payment("none", null, "2026-03-10T15:00:00.000Z")], G, "USD");
    expect(shares).toEqual([{ paymentId: "none", day: "2026-03-10", deltaShare: 0 }]);
  });

  it("puts two payments with the same time in the order of allocatePayments: created_at, then id", () => {
    const at = "2026-03-10T15:00:00.000Z";
    // G = 100: a (80) then b (40) gives 0.8 and 0.2; b then a would give 0.4 and 0.6.
    const sameCreated = paymentShares([payment("b", 40, at), payment("a", 80, at)], 100, "USD");
    expect(sameCreated.map((s) => s.paymentId)).toEqual(["a", "b"]);
    expect(sameCreated[0].deltaShare).toBeCloseTo(0.8, 12);
    expect(sameCreated[1].deltaShare).toBeCloseTo(0.2, 12);

    // The same paid_at, but "b" was created first: it goes first, whatever its id.
    const earlierCreated = paymentShares(
      [
        payment("a", 80, at, { created_at: "2026-03-10T15:00:05.000Z" }),
        payment("b", 40, at, { created_at: "2026-03-10T15:00:01.000Z" }),
      ],
      100,
      "USD",
    );
    expect(earlierCreated.map((s) => s.paymentId)).toEqual(["b", "a"]);
    expect(earlierCreated[0].deltaShare).toBeCloseTo(0.4, 12);
    expect(earlierCreated[1].deltaShare).toBeCloseTo(0.6, 12);
  });

  it("puts the payments in the order they arrived, not the order they were given", () => {
    const shares = paymentShares(
      [
        payment("late", 1_667_250, "2026-05-10T15:00:00.000Z"),
        payment("early", 1_667_250, "2026-03-10T15:00:00.000Z"),
      ],
      G,
      "USD",
    );
    expect(shares.map((s) => s.paymentId)).toEqual(["early", "late"]);
    expect(deltas(shares)).toEqual([0.5, 0.5]);
  });

  it("does not change the rows it is given", () => {
    const rows = [
      payment("p2", 100_000, "2026-04-10T15:00:00.000Z"),
      payment("p1", 100_000, "2026-03-10T15:00:00.000Z"),
    ];
    const before = JSON.stringify(rows);
    paymentShares(rows, G, "USD");
    expect(JSON.stringify(rows)).toBe(before);
  });
});
