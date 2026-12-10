"use client";

import { useQuery } from "@tanstack/react-query";

/**
 * The signature the signed-in user set in their own Gmail (GET /api/gmail/signature), for the
 * compose box to show. `html` is null while loading, when none is set, or when it could not be
 * read; the server reads it again when it sends, so this is only what the box shows.
 */
export function useEmailSignature(enabled = true): { html: string | null; isLoading: boolean } {
  const query = useQuery({
    queryKey: ["gmail-signature"],
    enabled,
    // Changed in Gmail now and then: read again after a while, not on every box opened.
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      const res = await fetch("/api/gmail/signature");
      const body: { html?: string | null; error?: string } | null = await res
        .json()
        .catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? `Could not read the signature (${res.status}).`);
      return body?.html ?? null;
    },
  });
  return { html: query.data ?? null, isLoading: query.isLoading };
}
