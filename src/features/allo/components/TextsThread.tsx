"use client";

import { FileText, ImageIcon, Loader2 } from "lucide-react";
import { useLayoutEffect, useMemo, useRef } from "react";
import { FillScreenScroll } from "@/components/FillScreenScroll";
import { MessageBubble, nameInitials } from "@/components/MessageBubble";
import { useTexts } from "../hooks/useCommunications";
import { useAlloMediaLink } from "../hooks/useAlloMediaLink";
import { groupByDay, type AttachmentView, type TextView } from "../logic/communicationView";
import { formatDay, formatTime } from "./formatWhen";

/** How close to the bottom (px) still counts as "reading the latest", so a new text scrolls into view. */
const NEAR_BOTTOM_PX = 80;

/**
 * A phone number's Allô texts as a conversation, laid out like a phone or Slack: oldest at the top,
 * the latest at the bottom where it opens, scroll up for older ones. Their messages are on the left
 * and ours on the right. Pictures load from Allô when clicked.
 */
export function TextsThread({
  phoneE164,
  contactName,
}: {
  phoneE164: string | null;
  /** Who "them" is, for their bubbles' name and initials. */
  contactName: string;
}) {
  const { texts, isLoading } = useTexts(phoneE164);
  // useTexts gives newest first; a thread reads oldest first.
  const days = useMemo(() => groupByDay([...texts].reverse()), [texts]);
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef(0);
  const shown = !isLoading && texts.length > 0;

  // Open at the latest text, and follow new ones only while the reader is already at the bottom.
  // FillScreenScroll is a child, so it has already been given its height when this runs.
  // `shown` is a dependency because the texts can arrive while still loading, before the thread
  // is on screen.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || texts.length === seen.current) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (seen.current === 0 || atBottom) el.scrollTop = el.scrollHeight;
    seen.current = texts.length;
  }, [texts.length, shown]);

  if (isLoading) return <p className="py-8 text-center text-sm text-gray-400">Loading...</p>;
  if (texts.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No texts with this number.</p>;
  }
  return (
    <FillScreenScroll scrollRef={scroller} className="space-y-5">
      {days.map((group) => (
        <section key={group.day}>
          <h3 className="mb-2 text-center text-xs font-medium text-gray-400">
            {formatDay(group.day)}
          </h3>
          <ul className="space-y-3">
            {group.items.map((text) => (
              <TextBubble key={text.id} text={text} contactName={contactName} />
            ))}
          </ul>
        </section>
      ))}
    </FillScreenScroll>
  );
}

function TextBubble({ text, contactName }: { text: TextView; contactName: string }) {
  const ours = text.direction === "outbound";
  const name = ours ? (text.handledBy ?? "Us") : contactName;
  return (
    <li>
      <MessageBubble
        mine={ours}
        initials={nameInitials(name)}
        name={name}
        time={formatTime(text.occurredAt)}
        footer={
          text.problem && (
            <span className="mt-0.5 text-[10px] font-medium text-red-600">{text.problem}</span>
          )
        }
      >
        {text.body}
        {text.attachments.map((a) => (
          <Attachment key={a.fileName} alloId={text.alloId} attachment={a} />
        ))}
      </MessageBubble>
    </li>
  );
}

function Attachment({ alloId, attachment }: { alloId: string; attachment: AttachmentView }) {
  const { state, load } = useAlloMediaLink(alloId, attachment.fileName);

  if (state.status === "ready") {
    return attachment.isImage ? (
      <a href={state.url} target="_blank" rel="noreferrer" className="mt-1 block">
        {/* A plain img: the link is a short-lived one from Allô, not something next/image can cache. */}
        <img src={state.url} alt={attachment.fileName} className="max-h-72 rounded-lg" />
      </a>
    ) : (
      <a
        href={state.url}
        target="_blank"
        rel="noreferrer"
        className="mt-1 block text-xs text-darkBlue underline"
      >
        Open {attachment.fileName}
      </a>
    );
  }

  const Icon = attachment.isImage ? ImageIcon : FileText;
  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => void load()}
        disabled={state.status === "loading"}
        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-darkBlue underline-offset-2 hover:underline disabled:cursor-default"
      >
        {state.status === "loading" ? (
          <Loader2 className="size-3 animate-spin" aria-hidden />
        ) : (
          <Icon className="size-3" aria-hidden />
        )}
        {attachment.isImage ? "Show picture" : "Get file"}
        {attachment.sizeText && ` (${attachment.sizeText})`}
      </button>
      {state.status === "error" && <p className="text-xs text-red-600">{state.message}</p>}
    </div>
  );
}
