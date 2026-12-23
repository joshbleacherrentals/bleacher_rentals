"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { useGifSearch } from "../hooks/useGifSearch";
import { reportGifShared, type GifResult, type MessageGif } from "../utils/gifs";

/** This close to the end of the grid, the next GIFs are asked for. */
const LOAD_MORE_PX = 400;

/** Search and a grid of moving GIFs, trending ones first. A click picks one. */
export function GifPicker({
  apiKey,
  onPick,
}: {
  apiKey: string;
  onPick: (gif: MessageGif) => void;
}) {
  const [typed, setTyped] = useState("");
  const { gifs, query, isPending, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useGifSearch(apiKey, typed);

  const pick = ({ previewUrl: _, ...gif }: GifResult) => {
    reportGifShared(apiKey, gif.slug, query);
    onPick(gif);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="relative shrink-0 p-2">
        <Search className="pointer-events-none absolute left-4.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
        {/* KLIPY's terms ask for these very words. */}
        <input
          type="text"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="Search KLIPY"
          aria-label="Search KLIPY for a GIF"
          className="w-full rounded-md border border-gray-300 py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-transparent focus:ring-2 focus:ring-greenAccent focus:outline-none"
        />
      </div>

      <div
        // Back to the top for a new search.
        key={query}
        onScroll={({ currentTarget: el }) => {
          const left = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (left < LOAD_MORE_PX && hasNextPage && !isFetchingNextPage && !error) {
            void fetchNextPage();
          }
        }}
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-2"
      >
        <div className="grid grid-cols-3 gap-1.5">
          {gifs.map((gif, index) => (
            <button
              // The same GIF can come back on a later page.
              key={`${index}-${gif.slug}`}
              type="button"
              onClick={() => pick(gif)}
              aria-label={`Send GIF: ${gif.title}`}
              className="aspect-square cursor-pointer overflow-hidden rounded-md bg-gray-100 transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- KLIPY's own link, never a copy. */}
              <img
                src={gif.previewUrl}
                alt=""
                loading="lazy"
                draggable={false}
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>

        {error ? (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-gray-500">
            <p>{error instanceof Error ? error.message : "GIFs could not be loaded."}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void (gifs.length > 0 ? fetchNextPage() : refetch())}
            >
              Try again
            </Button>
          </div>
        ) : isPending || isFetchingNextPage ? (
          <div className="flex justify-center py-6">
            <LoadingSpinner />
          </div>
        ) : (
          gifs.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-gray-500">
              No GIFs for “{query}”. Try other words.
            </p>
          )
        )}
      </div>
    </div>
  );
}
