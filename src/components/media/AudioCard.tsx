"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Pause, Play } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import { formatPlayTime } from "@/lib/files/files";
import { FILE_KIND_ICON } from "./fileKindIcon";

/** The one that is playing: starting another pauses it. */
let nowPlaying: HTMLAudioElement | null = null;

/**
 * An audio file (mp3, wav, m4a...): the FileCard's shape, with a small player where its picture would
 * be. It plays in place, not in the MediaViewer. A format the browser cannot play says so and can
 * still be downloaded.
 */
export function AudioCard({
  name,
  contentType,
  url,
  downloadUrl,
  fetchOnPlay = false,
}: {
  name: string;
  contentType: string | null;
  url: string | null;
  downloadUrl: string | null;
  /**
   * Fetch the whole file when play is pressed, and nothing before: for a link that cannot serve a
   * part of a file, which seeking (and Safari) needs, such as an email's.
   */
  fetchOnPlay?: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [fetchedUrl, setFetchedUrl] = useState<string | null>(null);
  // Kept from the first play: a signed link that is renewed must not restart it.
  const [startedUrl, setStartedUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const src = fetchOnPlay ? fetchedUrl : (startedUrl ?? url);
  const { icon: Icon, color } = FILE_KIND_ICON.audio;

  useEffect(
    () => () => {
      if (fetchedUrl) URL.revokeObjectURL(fetchedUrl);
    },
    [fetchedUrl],
  );

  const toggle = async () => {
    const element = audio.current;
    if (!element || !url || waiting) return;
    if (!element.paused) {
      element.pause();
      return;
    }
    if (fetchOnPlay && !fetchedUrl) {
      setWaiting(true);
      setFailed(null);
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const file = await response.blob();
        const type = contentType?.startsWith("audio/") ? contentType : "";
        // It starts by itself (autoPlay) once it is there.
        setFetchedUrl(URL.createObjectURL(new Blob([file], { type })));
      } catch {
        setWaiting(false);
        setFailed("Could not load it. Try again.");
      }
      return;
    }
    setStartedUrl(src);
    if (failed) {
      // Perhaps the connection: once more, from the start.
      setFailed(null);
      element.load();
    }
    // A refusal shows as still paused, a file that cannot be played as `onError`.
    element.play().catch(() => {});
  };

  const onError = () => {
    setPlaying(false);
    setWaiting(false);
    // The link it started with has expired, and there is a newer one.
    if (!fetchOnPlay && startedUrl && startedUrl !== url) setStartedUrl(null);
    else setFailed("Cannot be played here. Download it.");
  };

  const canSeek = Number.isFinite(duration) && duration > 0;
  const label = playing ? `Pause ${name}` : `Play ${name}`;

  return (
    <div className="flex h-[120px] w-[260px] max-w-full flex-col overflow-hidden rounded-md border border-gray-200 bg-white">
      <audio
        ref={audio}
        src={src ?? undefined}
        preload="metadata"
        autoPlay={fetchOnPlay}
        onPlay={(event) => {
          if (nowPlaying !== event.currentTarget) nowPlaying?.pause();
          nowPlaying = event.currentTarget;
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setWaiting(true)}
        onCanPlay={() => setWaiting(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration)}
        onError={onError}
      />
      <div className="flex min-h-0 flex-1 items-center gap-3 bg-gray-100 px-3">
        <button
          type="button"
          onClick={() => void toggle()}
          disabled={!url}
          aria-label={label}
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-darkBlue text-white transition-colors hover:bg-lightBlue focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-default disabled:opacity-50"
        >
          {waiting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : playing ? (
            <Pause className="size-4 fill-current" />
          ) : (
            <Play className="ml-0.5 size-4 fill-current" />
          )}
        </button>
        {failed ? (
          <p className="text-xs text-red-600">{failed}</p>
        ) : (
          <div className="min-w-0 flex-1">
            <input
              type="range"
              aria-label={`Position in ${name}`}
              aria-valuetext={formatPlayTime(time)}
              min={0}
              max={canSeek ? duration : 1}
              step="any"
              value={canSeek ? Math.min(time, duration) : 0}
              disabled={!canSeek}
              onChange={(event) => {
                if (!audio.current) return;
                audio.current.currentTime = Number(event.target.value);
                setTime(Number(event.target.value));
              }}
              className="block h-4 w-full cursor-pointer accent-darkBlue disabled:cursor-default"
            />
            <div className="flex justify-between text-xs text-gray-500 tabular-nums">
              <span>{formatPlayTime(time)}</span>
              {canSeek && <span>{formatPlayTime(duration)}</span>}
            </div>
          </div>
        )}
      </div>
      <div className="flex h-9 shrink-0 items-center gap-2 border-t border-gray-200 pr-1 pl-2.5">
        <Icon className={`size-4 shrink-0 ${color}`} />
        <AppTooltip content={name}>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-gray-700">{name}</span>
        </AppTooltip>
        {downloadUrl && (
          <AppTooltip content="Download">
            <a
              href={downloadUrl}
              download={name}
              aria-label={`Download ${name}`}
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
            >
              <Download className="size-4" />
            </a>
          </AppTooltip>
        )}
      </div>
    </div>
  );
}
