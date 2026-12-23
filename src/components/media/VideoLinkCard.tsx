"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
import type { VideoLink } from "@/lib/links/videoLinks";
import { cn } from "@/lib/utils";

type VideoInfo = { title: string | null; picture: string | null };

async function readInfo(infoUrl: string): Promise<VideoInfo> {
  const response = await fetch(infoUrl, { credentials: "omit" });
  // Private or removed: the card stays, and the site's own player says what is wrong.
  if (!response.ok) return { title: null, picture: null };
  const { title, thumbnail_url: picture } = await response.json();
  return {
    title: typeof title === "string" ? title : null,
    picture: typeof picture === "string" && picture.startsWith("https://") ? picture : null,
  };
}

/**
 * A YouTube or Loom video, played in place. Until it is clicked there is only its picture and title;
 * then the site's own player loads, wider, with its own full screen button. The card has its size from
 * the start, so nothing jumps when the picture arrives.
 */
export function VideoLinkCard({ video }: { video: VideoLink }) {
  const [playing, setPlaying] = useState(false);
  const [noPicture, setNoPicture] = useState(false);
  const { data } = useQuery({
    queryKey: ["video-link", video.infoUrl],
    queryFn: () => readInfo(video.infoUrl),
    staleTime: Infinity,
    retry: false,
  });
  const title = data?.title ?? `${video.site} video`;

  return (
    <div
      className={cn(
        "my-1 w-full overflow-hidden rounded-md border border-gray-200 bg-white whitespace-normal",
        playing ? "max-w-2xl" : "max-w-sm",
      )}
    >
      <div className="relative aspect-video bg-gray-900">
        {playing ? (
          <iframe
            src={video.playerUrl}
            title={title}
            // YouTube refuses to play without knowing the site; the page's address is not sent.
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            className="size-full"
          />
        ) : (
          <button
            type="button"
            aria-label={`Play ${title}`}
            onClick={() => setPlaying(true)}
            className="group/play flex size-full cursor-pointer items-center justify-center focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none focus-visible:ring-inset"
          >
            {data?.picture && !noPicture && (
              // eslint-disable-next-line @next/next/no-img-element -- The site's own picture, never a copy.
              <img
                src={data.picture}
                alt=""
                loading="lazy"
                draggable={false}
                onError={() => setNoPicture(true)}
                className="absolute inset-0 size-full object-cover"
              />
            )}
            <span className="relative flex size-12 items-center justify-center rounded-full bg-black/60 text-white transition-colors group-hover/play:bg-lightBlue">
              <Play className="size-5 fill-current" />
            </span>
          </button>
        )}
      </div>
      <div className="flex items-baseline gap-2 px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{title}</span>
        <a
          href={video.href}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-xs text-xs text-lightBlue hover:underline focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
        >
          Open in {video.site}
        </a>
      </div>
    </div>
  );
}
