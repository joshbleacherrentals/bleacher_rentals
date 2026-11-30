// @vitest-environment node
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToBuffer } from "@react-pdf/renderer";
import { QuotePdfDocument } from "./QuotePdfDocument";
import { buildSampleQuoteData } from "./sampleQuoteData";

/**
 * Guard: a US document must not change at all (docs/specs/sales-office-hst-number.md, D1, §6).
 *
 * The real @react-pdf/renderer draws the US sample quote, and the SHA-256 of the file is compared
 * with a digest recorded from the code as it was BEFORE the HST number existed. Two renders of one
 * document differ by the creation date the file carries, so only the clock is faked: with it
 * pinned the bytes are reproducible.
 *
 * If this fails after a change to the HST number, the US PDF changed: that is a bug. Re-record the
 * digests only for a deliberate change of the document's layout made for another reason.
 */

const PINNED_NOW = new Date("2026-01-05T12:00:00Z");

const US_DIGEST = {
  en: "4d06cc70a0d23f241c97ee9e0a351d7bd4e1591ccaf1ca97a95e4e4efa4a7ef8",
  fr: "827434fc790cd8d48ac3199b30ee591e1808352a120e7f679cb0705419e3be49",
} as const;

const office = {
  name: "Bleacher Rentals Florida LLC",
  street: "7901 4th Street North",
  zip: "33702",
};

async function digestOf(language: "en" | "fr"): Promise<string> {
  const data = { ...buildSampleQuoteData({ ...office, paymentInfo: "" }), language };
  const bytes = await renderToBuffer(<QuotePdfDocument data={data} />);
  return createHash("sha256").update(bytes).digest("hex");
}

describe("a US quote PDF is byte for byte what it was before the HST number", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(PINNED_NOW);
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it("renders the same bytes twice with the clock pinned (so the digest means something)", async () => {
    expect(await digestOf("en")).toBe(await digestOf("en"));
  });

  it("English", async () => {
    expect(await digestOf("en")).toBe(US_DIGEST.en);
  });

  it("French", async () => {
    expect(await digestOf("fr")).toBe(US_DIGEST.fr);
  });

  it("is not blind to the line: the same quote with an HST number is a different file", async () => {
    const data = buildSampleQuoteData({ ...office, paymentInfo: "" });
    const withHst = { ...data, company: { ...data.company, hstNumber: "123456789RT0001" } };
    const bytes = await renderToBuffer(<QuotePdfDocument data={withHst} />);
    expect(createHash("sha256").update(bytes).digest("hex")).not.toBe(US_DIGEST.en);
  });
});
