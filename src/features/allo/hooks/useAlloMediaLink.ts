"use client";

import { useCallback, useState } from "react";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "error"; message: string };

/**
 * A recording or picture link from Allô, asked for only when someone opens it: Allô's links
 * expire, so none are stored. `file` names the picture on a text; leave it out for a call.
 */
export function useAlloMediaLink(alloId: string, file?: string) {
  const [state, setState] = useState<State>({ status: "idle" });

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const query = new URLSearchParams({ id: alloId, ...(file ? { file } : {}) });
      const res = await fetch(`/api/allo/media?${query}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.url) throw new Error(body?.error ?? "Could not reach Allô.");
      setState({ status: "ready", url: body.url as string });
    } catch (e) {
      setState({
        status: "error",
        message: e instanceof Error ? e.message : "Could not reach Allô.",
      });
    }
  }, [alloId, file]);

  return { state, load };
}
