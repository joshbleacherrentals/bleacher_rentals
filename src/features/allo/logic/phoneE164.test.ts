import { describe, expect, it } from "vitest";
import { contactPhoneE164, toE164 } from "./phoneE164";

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

describe("contactPhoneE164", () => {
  it.each([
    ["905.555.0100", "+19055550100"],
    ["905-555-0100 x204", "+19055550100"],
    ["905-555-0100 ext. 204", "+19055550100"],
    ["(905) 555-0100 Ext 2", "+19055550100"],
    ["905-555-0100#12", "+19055550100"],
  ])("%s matches the line %s", (phone, e164) => expect(contactPhoneE164(phone)).toBe(e164));

  it.each([null, undefined, "", "call the office"])("%s has no number", (phone) =>
    expect(contactPhoneE164(phone)).toBeNull(),
  );
});
