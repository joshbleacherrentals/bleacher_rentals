"use client";

import { type ReactNode, useEffect, useState } from "react";
import { FileText, Loader2, Plus, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./demos.module.css";

// The chat as it looked in 1.52.0, copied from MessageRow, MessageReactions, TypingLine, ChatComposer,
// ComposerAttachments and FileCard. Do not update these when the app's own change.

const PEOPLE = {
  me: { name: "You", initials: "JR", color: "bg-lightBlue" },
  ann: { name: "Ann Lee", initials: "AL", color: "bg-darkBlue" },
  sam: { name: "Sam Reed", initials: "SR", color: "bg-greenAccent" },
};
export type Person = keyof typeof PEOPLE;

const APPEAR = "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300";

export function ChatWindow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "relative mx-auto flex max-w-lg flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Messages stay at the bottom, and older ones leave at the top. */
export function Feed({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden pt-2">{children}</div>
  );
}

export function Message({
  from,
  time,
  continued = false,
  footer,
  children,
}: {
  from: Person;
  time: string;
  continued?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const { name, initials, color } = PEOPLE[from];
  return (
    <div
      className={cn(
        "flex shrink-0 gap-2.5 px-4 py-1 motion-safe:slide-in-from-bottom-2",
        APPEAR,
        !continued && "mt-2",
      )}
    >
      {continued ? (
        <span className="w-8 shrink-0" />
      ) : (
        <div
          className={cn(
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-medium text-white",
            color,
          )}
        >
          {initials}
        </div>
      )}
      <div className="min-w-0 flex-1">
        {!continued && (
          <div className="flex items-baseline gap-2">
            <span className="truncate text-sm font-medium text-darkBlue">{name}</span>
            <span className="shrink-0 text-xs text-gray-500">{time}</span>
          </div>
        )}
        <div className="text-sm break-words text-gray-900">{children}</div>
        {footer}
      </div>
    </div>
  );
}

export function Mention({ children }: { children: ReactNode }) {
  return <span className="rounded bg-blue-50 px-1 font-medium text-lightBlue">{children}</span>;
}

/** One pill. Give it a key with the count, so that a new count pops. */
export function Reaction({ emoji, count, mine }: { emoji: string; count: number; mine?: boolean }) {
  return (
    <span
      className={cn(
        "flex w-fit items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs leading-4 motion-safe:zoom-in-50",
        APPEAR,
        mine
          ? "border-lighterBlue bg-blue-50 text-lightBlue"
          : "border-gray-200 bg-white text-gray-600",
      )}
    >
      <span className="text-sm leading-4">{emoji}</span>
      {count}
    </span>
  );
}

export function Typing({ name }: { name: string | null }) {
  return (
    <div className="flex h-6 shrink-0 items-center gap-2 pr-4 pl-[58px] text-xs text-gray-500">
      {name && (
        <>
          <span className="flex w-4.5 shrink-0 flex-col gap-0.5 overflow-hidden">
            {["w-3", "w-2", "w-2.5"].map((width, index) => (
              <span
                key={width}
                className={cn("h-0.5 rounded-full bg-lightBlue", styles.dashLine, width)}
                style={{ animationDelay: `${index * 120}ms` }}
              />
            ))}
          </span>
          {name} is typing
        </>
      )}
    </div>
  );
}

/** Text that writes itself, one letter at a time, once it is on the page. */
export function Typed({ text }: { text: string }) {
  const [length, setLength] = useState(0);
  useEffect(() => {
    if (length >= text.length) return;
    const timer = setTimeout(() => setLength(length + 1), 45);
    return () => clearTimeout(timer);
  }, [length, text]);
  return (
    <>
      {text.slice(0, length)}
      <span className="ml-px inline-block h-4 w-px translate-y-0.5 bg-gray-900" />
    </>
  );
}

export function Composer({
  files,
  children,
  ready = false,
}: {
  files?: ReactNode;
  children?: ReactNode;
  /** There is something to send. */
  ready?: boolean;
}) {
  return (
    <div className="shrink-0 bg-white px-4 pt-1 pb-4">
      <div className="rounded-lg border border-gray-300">
        {files && <div className="flex flex-wrap gap-2 px-3 pt-3">{files}</div>}
        <div className="min-h-9 px-3 py-2 text-sm leading-5 text-gray-900">
          {children ?? <span className="text-gray-400">Type a message…</span>}
        </div>
        <div className="flex items-center justify-between px-2 pb-2">
          <span className="flex size-8 items-center justify-center text-gray-600">
            <Plus className="size-5" />
          </span>
          <span
            className={cn(
              "rounded bg-darkBlue px-4 py-2 text-white transition-opacity",
              !ready && "opacity-50",
            )}
          >
            <Send className="size-4" />
          </span>
        </div>
      </div>
    </div>
  );
}

/** A photo of bleachers, drawn, so that the example needs no real one. */
export function Photo() {
  return (
    <svg viewBox="0 0 280 180" className="size-full" preserveAspectRatio="xMidYMid slice">
      <rect width="280" height="180" className="fill-sky-200" />
      <circle cx="232" cy="38" r="17" className="fill-amber-200" />
      <path d="M0 100 Q70 72 140 96 T280 88 V180 H0Z" className="fill-green-300" />
      <rect y="130" width="280" height="50" className="fill-green-500" />
      {[0, 1, 2, 3, 4].map((row) => (
        <g key={row}>
          <rect
            x={52 + row * 4}
            y={128 - row * 16}
            width={176 - row * 8}
            height="6"
            rx="1"
            className="fill-gray-100"
          />
          <rect
            x={52 + row * 4}
            y={134 - row * 16}
            width={176 - row * 8}
            height="10"
            className="fill-gray-400"
          />
        </g>
      ))}
      <path
        d="M60 144 V158 M220 144 V158 M140 144 V158"
        className="stroke-gray-600"
        strokeWidth="4"
      />
    </svg>
  );
}

export function PendingPhoto({ uploading }: { uploading: boolean }) {
  return (
    <span
      className={cn(
        "relative block h-16 w-24 overflow-hidden rounded-lg border border-gray-200",
        APPEAR,
      )}
    >
      <Photo />
      <PendingState uploading={uploading} />
    </span>
  );
}

export function PendingPdf({ name, uploading }: { name: string; uploading: boolean }) {
  return (
    <span
      className={cn(
        "relative flex h-16 w-44 items-center gap-2.5 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 px-3",
        APPEAR,
      )}
    >
      <FileText className="size-6 shrink-0 text-red-600" strokeWidth={1.5} />
      <span className="min-w-0 pr-4">
        <span className="block truncate text-xs font-medium text-gray-700">{name}</span>
        <span className="block text-xs text-gray-500">240 KB</span>
      </span>
      <PendingState uploading={uploading} />
    </span>
  );
}

function PendingState({ uploading }: { uploading: boolean }) {
  return (
    <>
      {uploading && (
        <span className="absolute inset-0 flex items-center justify-center bg-white/60">
          <Loader2 className="size-5 text-gray-600 motion-safe:animate-spin" />
        </span>
      )}
      <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-gray-900/70 text-white">
        <X className="size-3" />
      </span>
    </>
  );
}

export function PdfCard({ name }: { name: string }) {
  return (
    <span className="flex h-[120px] w-[150px] flex-col overflow-hidden rounded-md border border-gray-200 bg-white">
      <span className="flex min-h-0 flex-1 items-center justify-center bg-gray-100">
        <FileText className="size-10 text-red-600" strokeWidth={1.5} />
      </span>
      <span className="flex h-9 shrink-0 items-center gap-2 border-t border-gray-200 px-2.5">
        <FileText className="size-4 shrink-0 text-red-600" />
        <span className="truncate text-xs font-medium text-gray-700">{name}</span>
      </span>
    </span>
  );
}
