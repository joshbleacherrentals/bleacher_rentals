import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QuoteDetail } from "./fetchQuoteDetail";

const fetchQuoteDetailMock = vi.fn<(eventId: string) => Promise<QuoteDetail | null>>();

vi.mock("./fetchQuoteDetail", () => ({
  fetchQuoteDetail: (eventId: string) => fetchQuoteDetailMock(eventId),
}));
vi.mock("./fetchLineItems", () => ({ fetchLineItemsForEvent: vi.fn().mockResolvedValue([]) }));
vi.mock("./paymentInstallments", () => ({
  fetchPaymentInstallments: vi.fn().mockResolvedValue([]),
}));
// The event address' map position is read straight from the local database.
const typedGetAllMock = vi.fn(async (): Promise<unknown[]> => []);
vi.mock("@/lib/powersync/typedQuery", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/powersync/typedQuery")>()),
  typedGetAll: () => typedGetAllMock(),
}));

import { loadQuoteIntoStore } from "./loadQuoteIntoStore";
import { useCreateQuoteStore } from "../state/useCreateQuoteStore";

function makeQuoteDetail(overrides: Partial<QuoteDetail> = {}): QuoteDetail {
  return {
    id: "event-1",
    invoiceNumber: 1001,
    eventName: "Homecoming",
    eventStatus: "quoted",
    hasLeadSubmission: false,
    hideLeadAlert: false,
    lostReason: null,
    lostReasonNote: null,
    eventStart: "2026-01-01",
    eventEnd: "2026-01-02",
    setupStart: null,
    teardownEnd: null,
    notes: null,
    internalNotes: null,
    externalNotes: null,
    pickupInstructions: null,
    dropoffInstructions: null,
    contractRevenueCents: null,
    eventTypeUuid: null,
    quoteValidTill: null,
    salesOfficeUuid: null,
    termsAndConditionsUuid: null,
    taxPercent: null,
    taxAmountCents: null,
    isTaxOverridden: false,
    bookedAt: null,
    signingLikelihood: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    // Left null so the AccountManager lookup (a real PowerSync query) is
    // never reached — this test only exercises the plain field mapping.
    createdByUserUuid: null,
    address: { street: "123 Main St", city: "Springfield", stateProvince: "IL", zipPostal: null },
    venue: null,
    contact: null,
    financeContact: null,
    accountManager: null,
    deleted: false,
    ...overrides,
  };
}

beforeEach(() => {
  fetchQuoteDetailMock.mockReset();
  typedGetAllMock.mockReset().mockResolvedValue([]);
  useCreateQuoteStore.getState().resetForm();
});

describe("loadQuoteIntoStore", () => {
  it("keeps the address' map position, country and place id, so saving does not erase them", async () => {
    fetchQuoteDetailMock.mockResolvedValue(makeQuoteDetail());
    typedGetAllMock.mockResolvedValue([
      { latitude: 39.78, longitude: -89.65, place_id: "ChIJspr", country: "US" },
    ]);

    await loadQuoteIntoStore("event-1");

    expect(useCreateQuoteStore.getState().eventAddressData).toEqual({
      street: "123 Main St",
      city: "Springfield",
      stateProvince: "IL",
      zipPostal: "",
      lat: 39.78,
      lng: -89.65,
      placeId: "ChIJspr",
      country: "US",
    });
  });

  it("still opens the quote when the map position cannot be read", async () => {
    fetchQuoteDetailMock.mockResolvedValue(makeQuoteDetail());
    typedGetAllMock.mockRejectedValue(new Error("offline"));

    await loadQuoteIntoStore("event-1");

    expect(useCreateQuoteStore.getState().eventAddressData).toEqual({
      street: "123 Main St",
      city: "Springfield",
      stateProvince: "IL",
      zipPostal: "",
    });
  });

  it("loads a linked venue's id and name into the store", async () => {
    fetchQuoteDetailMock.mockResolvedValue(
      makeQuoteDetail({ venue: { id: "venue-1", name: "Lincoln High School Stadium" } }),
    );

    await loadQuoteIntoStore("event-1");

    const state = useCreateQuoteStore.getState();
    expect(state.venueId).toBe("venue-1");
    expect(state.venueName).toBe("Lincoln High School Stadium");
  });

  it("leaves venueId null for a quote with no venue (manual/empty address)", async () => {
    fetchQuoteDetailMock.mockResolvedValue(makeQuoteDetail({ venue: null }));

    await loadQuoteIntoStore("event-1");

    expect(useCreateQuoteStore.getState().venueId).toBeNull();
  });
});

it("keeps an existing empty schedule empty", async () => {
  fetchQuoteDetailMock.mockResolvedValue(makeQuoteDetail());
  expect(useCreateQuoteStore.getState().paymentInstallments).toHaveLength(2);
  await loadQuoteIntoStore("event-1");
  expect(useCreateQuoteStore.getState().paymentInstallments).toEqual([]);
  expect(useCreateQuoteStore.getState().scheduleDatesAutomatic).toBe(false);
});

it("retains the draft when installment loading fails", async () => {
  const { fetchPaymentInstallments } = await import("./paymentInstallments");
  vi.mocked(fetchPaymentInstallments).mockRejectedValueOnce(new Error("Offline read failed"));
  fetchQuoteDetailMock.mockResolvedValue(makeQuoteDetail());
  const before = useCreateQuoteStore.getState().paymentInstallments;
  expect(await loadQuoteIntoStore("event-1")).toBeNull();
  expect(useCreateQuoteStore.getState().paymentInstallments).toEqual(before);
});

describe("loadQuoteIntoStore — tax override", () => {
  it("leaves tax automatic for a saved quote whose tax was not typed by hand", async () => {
    // The bug: any saved tax amount used to load as an override, so editing a price left the tax stale.
    fetchQuoteDetailMock.mockResolvedValue(
      makeQuoteDetail({ taxPercent: 7, taxAmountCents: 70000, isTaxOverridden: false }),
    );

    await loadQuoteIntoStore("event-1");

    const state = useCreateQuoteStore.getState();
    expect(state.taxOverrideCents).toBeNull();
    expect(state.taxPercent).toBe(7);
  });

  it("keeps the typed amount for a quote whose tax was overridden", async () => {
    fetchQuoteDetailMock.mockResolvedValue(
      makeQuoteDetail({ taxPercent: 7, taxAmountCents: 12345, isTaxOverridden: true }),
    );

    await loadQuoteIntoStore("event-1");

    expect(useCreateQuoteStore.getState().taxOverrideCents).toBe(12345);
  });
});
