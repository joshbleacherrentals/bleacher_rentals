"use client";

import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchGifs, GifSearchError } from "../utils/gifs";

/** A search per pause in the typing, not per letter: KLIPY counts them. */
const TYPING_PAUSE_MS = 350;

/** The GIFs for what is typed, page after page; the trending ones while nothing is. */
export function useGifSearch(apiKey: string, typed: string) {
  const [query, setQuery] = useState(typed.trim());
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed.trim()), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const { data, ...search } = useInfiniteQuery({
    queryKey: ["klipy-gifs", query],
    queryFn: ({ pageParam, signal }) => fetchGifs(apiKey, query, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasNext ? last.page + 1 : undefined),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: (count, error) => count < 1 && !(error instanceof GifSearchError && error.final),
  });
  const gifs = useMemo(() => (data?.pages ?? []).flatMap((page) => page.gifs), [data]);

  return { gifs, query, ...search };
}
