import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALLO_RATE_LIMIT_RETRIES, alloRequest } from "./alloApi";

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

describe("alloRequest", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("ALLO_API_KEY", "test-key");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("waits out a 429 and tries again", async () => {
    fetchMock
      .mockResolvedValueOnce(reply(429, { error: { message: "Rate limit exceeded." } }))
      .mockResolvedValueOnce(reply(200, { data: "ok" }));
    const sleep = vi.fn(async () => {});

    await expect(alloRequest("/x", {}, sleep)).resolves.toEqual({ data: "ok" });
    expect(sleep).toHaveBeenCalledWith(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("waits as long as Retry-After says, at most 5 seconds", async () => {
    fetchMock
      .mockResolvedValueOnce(reply(429, {}, { "Retry-After": "2" }))
      .mockResolvedValueOnce(reply(429, {}, { "Retry-After": "60" }))
      .mockResolvedValueOnce(reply(200, {}));
    const sleep = vi.fn(async () => {});

    await alloRequest("/x", {}, sleep);
    expect(sleep.mock.calls).toEqual([[2000], [5000]]);
  });

  it("gives up with Allô's message after the last retry", async () => {
    fetchMock.mockImplementation(async () =>
      reply(429, { error: { message: "Rate limit exceeded." } }),
    );
    const sleep = vi.fn(async () => {});

    await expect(alloRequest("/x", {}, sleep)).rejects.toThrow("Allô 429: Rate limit exceeded.");
    expect(fetchMock).toHaveBeenCalledTimes(ALLO_RATE_LIMIT_RETRIES + 1);
  });

  it("does not retry other refusals", async () => {
    fetchMock.mockResolvedValueOnce(reply(404, { error: { message: "Not found" } }));
    const sleep = vi.fn(async () => {});

    await expect(alloRequest("/x", {}, sleep)).rejects.toThrow("Allô 404: Not found");
    expect(sleep).not.toHaveBeenCalled();
  });
});
