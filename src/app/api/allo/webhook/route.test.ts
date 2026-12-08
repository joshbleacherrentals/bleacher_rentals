import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Allô's webhook is public, so the signature is the only gate: nothing unsigned reaches Allô or
// the database. What each topic does is tested in handleWebhook.test.ts.

const handleAlloWebhook = vi.fn();
vi.mock("@/features/allo/server/handleWebhook", () => ({
  handleAlloWebhook: (payload: unknown, deps: unknown) => handleAlloWebhook(payload, deps),
}));
vi.mock("@/features/allo/server/alloStore", () => ({
  fetchAlloItem: vi.fn(),
  saveAlloCommunications: vi.fn(),
}));
vi.mock("@/utils/supabase/server", () => ({ createServiceRoleClient: async () => ({}) }));

import { POST } from "./route";

const key = Buffer.from("route-test-key");
const secret = `whsec_${key.toString("base64")}`;

const post = (body: string, sign = true) => {
  const id = "msg_1";
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
  return POST(
    new NextRequest("http://localhost/api/allo/webhook", {
      method: "POST",
      body,
      headers: {
        "webhook-id": id,
        "webhook-timestamp": ts,
        "webhook-signature": sign ? `v1,${sig}` : "v1,bm9wZQ==",
      },
    }),
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ALLO_WEBHOOK_SECRET", secret);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/allo/webhook", () => {
  const event = JSON.stringify({ topic: "sms.received", data: { id: "msg-1" } });

  it("refuses an unsigned request without touching Allô or the database", async () => {
    expect((await post(event, false)).status).toBe(401);
    expect(handleAlloWebhook).not.toHaveBeenCalled();
  });

  it("refuses everything when ALLO_WEBHOOK_SECRET is not set", async () => {
    vi.stubEnv("ALLO_WEBHOOK_SECRET", "");
    expect((await post(event)).status).toBe(401);
    expect(handleAlloWebhook).not.toHaveBeenCalled();
  });

  it("refuses a signed body that is not JSON", async () => {
    expect((await post("not json")).status).toBe(400);
  });

  it("handles a signed event and answers 200", async () => {
    handleAlloWebhook.mockResolvedValue({ outcome: "saved", alloId: "msg-1" });
    const res = await post(event);
    expect(res.status).toBe(200);
    expect(handleAlloWebhook).toHaveBeenCalledWith(
      { topic: "sms.received", data: { id: "msg-1" } },
      expect.any(Object),
    );
    expect(await res.json()).toEqual({ outcome: "saved", alloId: "msg-1" });
  });

  it("answers 500 when Allô or the database fails, so Allô retries", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    handleAlloWebhook.mockRejectedValue(new Error("Allô 503"));
    expect((await post(event)).status).toBe(500);
  });
});
