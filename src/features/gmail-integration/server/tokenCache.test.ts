import { describe, expect, it, vi } from "vitest";
import { TOKEN_REFRESH_MARGIN_MS, createTokenCache } from "./tokenCache";

function setup() {
  let clock = 0;
  let n = 0;
  const fetchToken = vi.fn(async () => ({ accessToken: `token-${++n}`, expiresInSeconds: 3600 }));
  const cache = createTokenCache({ fetchToken, now: () => clock });
  return { cache, fetchToken, advance: (ms: number) => (clock += ms) };
}

const READ = ["https://www.googleapis.com/auth/gmail.readonly"];

describe("createTokenCache", () => {
  it("reuses a token until shortly before it expires", async () => {
    const { cache, fetchToken, advance } = setup();
    expect(await cache.get("josh@x.com", READ)).toBe("token-1");
    advance(3600 * 1000 - TOKEN_REFRESH_MARGIN_MS - 1);
    expect(await cache.get("josh@x.com", READ)).toBe("token-1");
    expect(fetchToken).toHaveBeenCalledTimes(1);

    advance(1);
    expect(await cache.get("josh@x.com", READ)).toBe("token-2");
    expect(fetchToken).toHaveBeenCalledTimes(2);
  });

  it("keeps one token per mailbox and per set of scopes", async () => {
    const { cache, fetchToken } = setup();
    await cache.get("josh@x.com", READ);
    await cache.get("JOSH@x.com", READ);
    await cache.get("mike@x.com", READ);
    await cache.get("josh@x.com", ["https://www.googleapis.com/auth/gmail.send"]);
    expect(fetchToken).toHaveBeenCalledTimes(3);
  });

  it("shares one fetch between requests that arrive together", async () => {
    const { cache, fetchToken } = setup();
    const [a, b] = await Promise.all([
      cache.get("josh@x.com", READ),
      cache.get("josh@x.com", READ),
    ]);
    expect([a, b]).toEqual(["token-1", "token-1"]);
    expect(fetchToken).toHaveBeenCalledTimes(1);
  });

  it("does not keep a failed fetch", async () => {
    const { cache, fetchToken } = setup();
    fetchToken.mockRejectedValueOnce(new Error("refused"));
    await expect(cache.get("josh@x.com", READ)).rejects.toThrow("refused");
    expect(await cache.get("josh@x.com", READ)).toBe("token-1");
  });

  it("forgets a mailbox's tokens", async () => {
    const { cache, fetchToken } = setup();
    await cache.get("josh@x.com", READ);
    cache.forget("Josh@x.com");
    await cache.get("josh@x.com", READ);
    expect(fetchToken).toHaveBeenCalledTimes(2);
  });
});
