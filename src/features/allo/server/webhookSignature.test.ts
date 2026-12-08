import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyAlloWebhook } from "./webhookSignature";

// Allô signs `{webhook-id}.{webhook-timestamp}.{raw body}` with HMAC-SHA256, keyed by the
// base64 part of the `whsec_` secret, and sends `v1,<base64>` values (several during a rotation).

const key = Buffer.from("test-signing-key-for-allo-webhooks");
const secret = `whsec_${key.toString("base64")}`;
const now = 1_765_000_000;
const body = JSON.stringify({ topic: "sms.received", data: { id: "msg_1" } });

const sign = (id: string, ts: number, raw: string, k = key) =>
  `v1,${createHmac("sha256", k).update(`${id}.${ts}.${raw}`).digest("base64")}`;

const headers = (over: Partial<Record<string, string>> = {}) => ({
  id: "msg_abc",
  timestamp: String(now),
  signature: sign("msg_abc", now, body),
  ...over,
});

describe("verifyAlloWebhook", () => {
  it("accepts a correctly signed request", () => {
    expect(verifyAlloWebhook({ secret, body, headers: headers(), nowSeconds: now })).toBe(true);
  });

  it("accepts any one of several signatures (secret rotation)", () => {
    const other = sign("msg_abc", now, body, Buffer.from("old-key"));
    const signature = `${other} ${sign("msg_abc", now, body)}`;
    expect(
      verifyAlloWebhook({ secret, body, headers: headers({ signature }), nowSeconds: now }),
    ).toBe(true);
  });

  it("refuses a changed body", () => {
    expect(
      verifyAlloWebhook({ secret, body: body + " ", headers: headers(), nowSeconds: now }),
    ).toBe(false);
  });

  it("refuses a signature made with another key", () => {
    const signature = sign("msg_abc", now, body, Buffer.from("someone-else"));
    expect(
      verifyAlloWebhook({ secret, body, headers: headers({ signature }), nowSeconds: now }),
    ).toBe(false);
  });

  it("refuses a timestamp more than 5 minutes away", () => {
    const ts = now - 301;
    const h = headers({ timestamp: String(ts), signature: sign("msg_abc", ts, body) });
    expect(verifyAlloWebhook({ secret, body, headers: h, nowSeconds: now })).toBe(false);
  });

  it.each([
    ["no id", { id: null }],
    ["no timestamp", { timestamp: null }],
    ["no signature", { signature: null }],
    ["a non-number timestamp", { timestamp: "soon" }],
    ["a signature without v1", { signature: "v2,abc" }],
  ])("refuses %s", (_, over) => {
    const h = { ...headers(), ...over } as {
      id: string | null;
      timestamp: string | null;
      signature: string | null;
    };
    expect(verifyAlloWebhook({ secret, body, headers: h, nowSeconds: now })).toBe(false);
  });

  it("refuses everything when no secret is set", () => {
    expect(verifyAlloWebhook({ secret: "", body, headers: headers(), nowSeconds: now })).toBe(
      false,
    );
  });
});
