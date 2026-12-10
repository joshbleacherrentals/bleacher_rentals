// Keeps delegated access tokens for as long as they last, so opening a batch of emails (and each
// of their pictures) asks Google for a token once per mailbox, not once per request. Lives in the
// server's memory: a warm instance reuses it, a fresh one asks Google again. Requests that arrive
// together while a token is being fetched share that one fetch.

/** A token is refreshed this long before Google says it expires, so it never runs out mid-request. */
export const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;

export type FetchedToken = { accessToken: string; expiresInSeconds: number };

export function createTokenCache(deps: {
  fetchToken: (subject: string, scopes: string[]) => Promise<FetchedToken>;
  now: () => number;
}) {
  const tokens = new Map<string, { accessToken: string; refreshAt: number }>();
  const inFlight = new Map<string, Promise<string>>();

  return {
    async get(subject: string, scopes: string[]): Promise<string> {
      const key = JSON.stringify([subject.toLowerCase(), [...scopes].sort()]);
      const cached = tokens.get(key);
      if (cached && deps.now() < cached.refreshAt) return cached.accessToken;

      const pending = inFlight.get(key);
      if (pending) return pending;

      const fetching = deps
        .fetchToken(subject, scopes)
        .then(({ accessToken, expiresInSeconds }) => {
          tokens.set(key, {
            accessToken,
            refreshAt: deps.now() + expiresInSeconds * 1000 - TOKEN_REFRESH_MARGIN_MS,
          });
          return accessToken;
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, fetching);
      return fetching;
    },
    /** Drops a mailbox's tokens, e.g. after Google refused one. */
    forget(subject: string): void {
      for (const key of tokens.keys()) {
        if (JSON.parse(key)[0] === subject.toLowerCase()) tokens.delete(key);
      }
    },
  };
}
