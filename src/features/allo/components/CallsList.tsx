"use client";

import { FillScreenScroll } from "@/components/FillScreenScroll";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ChevronDown,
  Loader2,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Play,
} from "lucide-react";
import { useCalls } from "../hooks/useCommunications";
import { useAlloMediaLink } from "../hooks/useAlloMediaLink";
import type { CallView, ResultTone } from "../logic/communicationView";
import { formatDateTime, formatTime } from "./formatWhen";

const TONE_CLASS: Record<ResultTone, string> = {
  good: "text-green-700",
  missed: "text-red-600",
  neutral: "text-gray-600",
  bad: "text-red-700",
};

/** A phone number's Allô calls, newest first. Click a call for its summary, recording and transcript. */
export function CallsList({ phoneE164 }: { phoneE164: string | null }) {
  const { calls, isLoading } = useCalls(phoneE164);

  if (isLoading) return <p className="py-8 text-center text-sm text-gray-400">Loading...</p>;
  if (calls.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No calls with this number.</p>;
  }
  return (
    <FillScreenScroll>
      <ul className="divide-y divide-gray-100">
        {calls.map((call) => (
          <CallRow key={call.id} call={call} />
        ))}
      </ul>
    </FillScreenScroll>
  );
}

function CallIcon({ call }: { call: CallView }) {
  const Icon =
    call.resultTone === "missed"
      ? PhoneMissed
      : call.direction === "outbound"
        ? PhoneOutgoing
        : PhoneIncoming;
  return <Icon className={`size-4 shrink-0 ${TONE_CLASS[call.resultTone]}`} aria-hidden />;
}

/** One call: click it for its summary, recording and transcript. Also used by the All timeline. */
export function CallRow({ call }: { call: CallView }) {
  const [open, setOpen] = useState(false);
  const hasDetails = Boolean(call.summary) || call.transcript.length > 0 || call.hasRecording;

  return (
    <li className="py-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={!hasDetails}
        aria-expanded={open}
        className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-3 rounded px-2 py-1 text-left transition-colors hover:bg-gray-50 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span className="mt-0.5">
          <CallIcon call={call} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold text-gray-900">
              {call.direction === "outbound" ? "Outgoing call" : "Incoming call"}
              <span className={`ml-2 text-xs font-medium ${TONE_CLASS[call.resultTone]}`}>
                {call.resultLabel}
              </span>
            </span>
            <span className="shrink-0 text-xs text-gray-400">
              {formatDateTime(call.occurredAt)}
            </span>
          </span>
          <span className="block truncate text-xs text-gray-500">
            {[call.durationText, call.handledBy, call.ourLine && `on ${call.ourLine}`]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        {hasDetails && (
          <ChevronDown
            className={`mt-0.5 size-4 shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        )}
      </button>

      {open && <CallDetails call={call} />}
    </li>
  );
}

function CallDetails({ call }: { call: CallView }) {
  const [showTranscript, setShowTranscript] = useState(false);

  return (
    <div className="mt-2 space-y-3 pl-7">
      {call.hasRecording && <Recording alloId={call.alloId} />}
      {call.summary && (
        <div className="prose prose-sm max-w-none rounded bg-gray-50 p-3 prose-headings:text-gray-900 prose-headings:text-sm prose-h1:text-base">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{call.summary}</ReactMarkdown>
        </div>
      )}
      {call.transcript.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowTranscript((s) => !s)}
            className="cursor-pointer text-xs font-medium text-darkBlue hover:text-lightBlue"
          >
            {showTranscript
              ? "Hide transcript"
              : `Show transcript (${call.transcript.length} lines)`}
          </button>
          {showTranscript && <Transcript call={call} />}
        </div>
      )}
    </div>
  );
}

function Recording({ alloId }: { alloId: string }) {
  const { state, load } = useAlloMediaLink(alloId);

  if (state.status === "ready") {
    return <audio controls autoPlay src={state.url} className="h-9 w-full" />;
  }
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => void load()}
        disabled={state.status === "loading"}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-default disabled:opacity-60"
      >
        {state.status === "loading" ? (
          <Loader2 className="size-3 animate-spin" aria-hidden />
        ) : (
          <Play className="size-3" aria-hidden />
        )}
        Play recording
      </button>
      {state.status === "error" && <span className="text-xs text-red-600">{state.message}</span>}
    </div>
  );
}

function Transcript({ call }: { call: CallView }) {
  return (
    <ol className="mt-2 max-h-96 space-y-1.5 overflow-y-auto rounded border border-gray-100 p-3">
      {call.transcript.map((line, i) => (
        <li key={i} className="flex gap-2 text-sm">
          <span className="w-16 shrink-0 text-xs text-gray-400">{formatTime(line.time)}</span>
          <span
            className={`w-14 shrink-0 text-xs font-medium ${line.speaker === "us" ? "text-darkBlue" : "text-gray-500"}`}
          >
            {line.speaker === "us" ? (call.handledBy?.split(" ")[0] ?? "Us") : "Them"}
          </span>
          <span className="min-w-0 flex-1 text-gray-800">{line.text}</span>
        </li>
      ))}
    </ol>
  );
}
