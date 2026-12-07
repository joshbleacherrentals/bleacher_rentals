import { describe, expect, it } from "vitest";
import { alloSearchBody, parseAlloSampleRequest, toE164 } from "./sampleRequest";

const parse = (query: string) => parseAlloSampleRequest(new URLSearchParams(query));

describe("toE164", () => {
  it.each([
    ["905-499-3654", "+19054993654"],
    ["(905) 499 3654", "+19054993654"],
    ["1 905 499 3654", "+19054993654"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("%s → %s", (raw, e164) => expect(toE164(raw)).toBe(e164));

  it.each(["", "499-3654", "+0123456789", "22345678901"])("%s is not a number", (raw) =>
    expect(toE164(raw)).toBeNull(),
  );
});

describe("parseAlloSampleRequest", () => {
  it("defaults to the newest single item of any type", () => {
    expect(parse("")).toEqual({ size: 1, type: null, contactNumber: null });
  });

  it("reads size, type and a phone number in any format", () => {
    expect(parse("size=3&type=SMS&contactNumber=(905) 499-3654")).toEqual({
      size: 3,
      type: "SMS",
      contactNumber: "+19054993654",
    });
  });

  it.each(["size=0", "size=6", "size=2.5", "size=abc"])("refuses %s", (q) =>
    expect(parse(q)).toMatch(/size/),
  );

  it("refuses an unknown type and a number that does not parse", () => {
    expect(parse("type=FAX")).toMatch(/type/);
    expect(parse("contactNumber=123")).toMatch(/contactNumber/);
  });
});

describe("alloSearchBody", () => {
  it("sends only the filters that were asked for", () => {
    expect(alloSearchBody({ size: 1, type: null, contactNumber: null })).toEqual({ size: 1 });
    expect(alloSearchBody({ size: 2, type: "CALL", contactNumber: "+19054993654" })).toEqual({
      size: 2,
      type: "CALL",
      contact_number: "+19054993654",
    });
  });
});
