import { describe, expect, it, vi } from "vitest";
import { alloItemIdFor, handleAlloWebhook, type WebhookDeps } from "./handleWebhook";

const call = {
  id: "cll-1",
  type: "CALL",
  direction: "INBOUND",
  allo_number: "+15550000000",
  contact_number: "+15551112222",
  date: "2026-12-07T15:00:00Z",
  summary: "Asked for a quote",
};
const sms = {
  id: "msg-1",
  type: "SMS",
  direction: "OUTBOUND",
  allo_number: "+15550000000",
  contact_number: "+15551112222",
  date: "2026-12-07T15:00:00Z",
  content: "On our way",
};

const deps = (item: unknown): WebhookDeps & { save: ReturnType<typeof vi.fn> } => ({
  getItem: vi.fn(async () => item as never),
  save: vi.fn(async () => {}),
  now: () => "2026-12-07T16:00:00Z",
});

describe("alloItemIdFor", () => {
  it.each([
    ["call.completed", { id: "cll-a" }, "cll-a"],
    ["sms.received", { id: "msg-b" }, "msg-b"],
    ["sms.sent", { id: "msg-c" }, "msg-c"],
    ["summary.updated", { call_id: "cll-d" }, "cll-d"],
    ["tag.added", { call_id: "cll-e" }, "cll-e"],
    ["tag.removed", { call_id: "cll-f" }, "cll-f"],
  ])("%s → the item's id", (topic, data, id) => {
    expect(alloItemIdFor({ topic, data })).toBe(id);
  });

  it("turns the underscore form some payloads use into the API's hyphen form", () => {
    expect(alloItemIdFor({ topic: "call.completed", data: { id: "cll_a" } })).toBe("cll-a");
    expect(alloItemIdFor({ topic: "sms.received", data: { id: "msg_b" } })).toBe("msg-b");
  });

  it.each([
    ["call.received", { id: "cll-a" }],
    ["contact.created", { id: "cnt-a" }],
    ["sms.received", {}],
    ["sms.received", { id: 12 }],
    ["sms.received", null],
  ])("ignores %s %j", (topic, data) => {
    expect(alloItemIdFor({ topic, data })).toBeNull();
  });
});

describe("handleAlloWebhook", () => {
  it("fetches the whole call from Allô and saves it", async () => {
    const d = deps(call);
    const result = await handleAlloWebhook({ topic: "call.completed", data: { id: "cll_1" } }, d);

    expect(d.getItem).toHaveBeenCalledWith("cll-1");
    expect(d.save).toHaveBeenCalledWith([
      expect.objectContaining({
        row: expect.objectContaining({
          allo_id: "cll-1",
          kind: "CALL",
          summary: "Asked for a quote",
        }),
      }),
    ]);
    expect(result).toEqual({ outcome: "saved", alloId: "cll-1" });
  });

  it("saves a text", async () => {
    const d = deps(sms);
    expect(await handleAlloWebhook({ topic: "sms.sent", data: { id: "msg-1" } }, d)).toEqual({
      outcome: "saved",
      alloId: "msg-1",
    });
    expect(d.save).toHaveBeenCalledOnce();
  });

  it("ignores a topic we do not store, without calling Allô", async () => {
    const d = deps(call);
    expect(await handleAlloWebhook({ topic: "call.received", data: {} }, d)).toEqual({
      outcome: "ignored",
    });
    expect(d.getItem).not.toHaveBeenCalled();
  });

  it("skips an item that is not a call or a text", async () => {
    const d = deps({ ...call, type: "FAX" });
    expect(await handleAlloWebhook({ topic: "call.completed", data: { id: "cll-1" } }, d)).toEqual({
      outcome: "skipped",
      alloId: "cll-1",
    });
    expect(d.save).not.toHaveBeenCalled();
  });

  it("lets Allô's error through so the route answers 5xx and Allô retries", async () => {
    const d = deps(call);
    d.getItem = vi.fn(async () => {
      throw new Error("Allô 503");
    });
    await expect(
      handleAlloWebhook({ topic: "call.completed", data: { id: "cll-1" } }, d),
    ).rejects.toThrow("Allô 503");
  });
});
