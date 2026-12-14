import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { planTaxRequest, scheduleTaxRequest } from "./taxRequest";

const florida = { id: "fl", quickbookUuid: "qbo-fl", stateProvince: "FL" };
const ontario = { id: "on", quickbookUuid: "qbo-on", stateProvince: "ON" };
const noQuickBooks = { id: "nq", quickbookUuid: null, stateProvince: "FL" };
const elkton = { street: "100 Main St", city: "Elkton", stateProvince: "FL", zipPostal: "32033" };
const toronto = { street: "", city: "Toronto", stateProvince: "ON", zipPostal: "" };

const ready = {
  salesOfficeId: "fl",
  address: elkton,
  officesLoading: false,
  offices: [florida, ontario, noQuickBooks],
};

describe("planTaxRequest", () => {
  it("asks QuickBooks when the office has a connection and the address is known", () => {
    expect(planTaxRequest(ready)).toEqual({ kind: "request", connectionId: "qbo-fl" });
  });

  it("has nothing to ask without an office or without an address", () => {
    expect(planTaxRequest({ ...ready, salesOfficeId: null })).toEqual({ kind: "idle" });
    expect(planTaxRequest({ ...ready, address: null })).toEqual({ kind: "idle" });
  });

  it("waits, not idles, while the offices are still loading", () => {
    // Idle here would let a Save through before it is known whether QuickBooks is asked at all.
    expect(planTaxRequest({ ...ready, officesLoading: true, offices: [] })).toEqual({
      kind: "waiting-for-offices",
    });
  });

  it("does not wait for the offices when there is no office or address to look up", () => {
    expect(planTaxRequest({ ...ready, officesLoading: true, salesOfficeId: null })).toEqual({
      kind: "idle",
    });
  });

  it("has nothing to ask for an office without a QuickBooks connection", () => {
    expect(planTaxRequest({ ...ready, salesOfficeId: "nq" })).toEqual({ kind: "idle" });
  });

  it("has nothing to ask for an office the list does not hold", () => {
    expect(planTaxRequest({ ...ready, salesOfficeId: "gone" })).toEqual({ kind: "idle" });
  });

  it("has nothing to ask for an address with no street, city or state", () => {
    const empty = { street: "", city: "", stateProvince: "", zipPostal: "10001" };
    expect(planTaxRequest({ ...ready, address: empty })).toEqual({ kind: "idle" });
  });

  it("reports a Canadian office with a US address", () => {
    expect(planTaxRequest({ ...ready, salesOfficeId: "on" })).toEqual({
      kind: "country-mismatch",
      mismatch: "cad-office-us-address",
    });
  });

  it("reports a US office with a Canadian address", () => {
    expect(planTaxRequest({ ...ready, address: toronto })).toEqual({
      kind: "country-mismatch",
      mismatch: "usd-office-ca-address",
    });
  });

  it("asks for a Canadian address from a Canadian office", () => {
    expect(planTaxRequest({ ...ready, salesOfficeId: "on", address: toronto })).toEqual({
      kind: "request",
      connectionId: "qbo-on",
    });
  });
});

describe("scheduleTaxRequest", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup(ask: () => Promise<{ taxPercent: number } | null>) {
    const calls = { rate: vi.fn(), failure: vi.fn(), settled: vi.fn() };
    const cancel = scheduleTaxRequest({
      delayMs: 1500,
      ask,
      onRate: calls.rate,
      onFailure: calls.failure,
      onSettled: calls.settled,
    });
    return { ...calls, cancel };
  }

  it("asks only after the delay", async () => {
    const ask = vi.fn(async () => ({ taxPercent: 6.5 }));
    setup(ask);

    await vi.advanceTimersByTimeAsync(1499);
    expect(ask).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("hands over the rate, then settles", async () => {
    const t = setup(async () => ({ taxPercent: 6.5 }));
    await vi.advanceTimersByTimeAsync(1500);

    expect(t.rate).toHaveBeenCalledWith({ taxPercent: 6.5 });
    expect(t.failure).not.toHaveBeenCalled();
    expect(t.settled).toHaveBeenCalledTimes(1);
  });

  it("treats a 0% rate as a rate, not as a failure", async () => {
    // The rate object is truthy even when taxPercent is 0.
    const t = setup(async () => ({ taxPercent: 0 }));
    await vi.advanceTimersByTimeAsync(1500);

    expect(t.rate).toHaveBeenCalledWith({ taxPercent: 0 });
    expect(t.failure).not.toHaveBeenCalled();
  });

  it("reports a null answer as a failure, then settles", async () => {
    const t = setup(async () => null);
    await vi.advanceTimersByTimeAsync(1500);

    expect(t.failure).toHaveBeenCalledTimes(1);
    expect(t.rate).not.toHaveBeenCalled();
    expect(t.settled).toHaveBeenCalledTimes(1);
  });

  it("reports a thrown request as a failure, then settles", async () => {
    const t = setup(async () => {
      throw new Error("network down");
    });
    await vi.advanceTimersByTimeAsync(1500);

    expect(t.failure).toHaveBeenCalledTimes(1);
    expect(t.rate).not.toHaveBeenCalled();
    expect(t.settled).toHaveBeenCalledTimes(1);
  });

  it("cancelled before the delay: never asks, writes nothing", async () => {
    const ask = vi.fn(async () => ({ taxPercent: 6.5 }));
    const t = setup(ask);

    t.cancel();
    await vi.advanceTimersByTimeAsync(5000);

    expect(ask).not.toHaveBeenCalled();
    expect(t.rate).not.toHaveBeenCalled();
    expect(t.settled).not.toHaveBeenCalled();
  });

  it("cancelled while the request is in flight: its answer is dropped, loading is left alone", async () => {
    // An old address's rate must not land in the form, and its end must not clear the loading
    // flag that the newer request has set.
    let answer: (rate: { taxPercent: number } | null) => void = () => {};
    const t = setup(() => new Promise((resolve) => (answer = resolve)));

    await vi.advanceTimersByTimeAsync(1500);
    t.cancel();
    answer({ taxPercent: 6.5 });
    await vi.advanceTimersByTimeAsync(0);

    expect(t.rate).not.toHaveBeenCalled();
    expect(t.failure).not.toHaveBeenCalled();
    expect(t.settled).not.toHaveBeenCalled();
  });

  it("cancelled while in flight, then the request fails: still nothing is written", async () => {
    let fail: (e: Error) => void = () => {};
    const t = setup(() => new Promise((_, reject) => (fail = reject)));

    await vi.advanceTimersByTimeAsync(1500);
    t.cancel();
    fail(new Error("late failure"));
    await vi.advanceTimersByTimeAsync(0);

    expect(t.failure).not.toHaveBeenCalled();
    expect(t.settled).not.toHaveBeenCalled();
  });

  it("a replaced request does not disturb the one that replaced it", async () => {
    const first = setup(async () => ({ taxPercent: 5 }));
    const second = setup(async () => ({ taxPercent: 6.5 }));

    first.cancel();
    await vi.advanceTimersByTimeAsync(1500);

    expect(first.rate).not.toHaveBeenCalled();
    expect(second.rate).toHaveBeenCalledWith({ taxPercent: 6.5 });
    expect(second.settled).toHaveBeenCalledTimes(1);
  });
});
