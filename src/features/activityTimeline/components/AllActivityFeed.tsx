"use client";

import { useHere } from "@/features/companiesContacts/hooks/useEmailBack";
import { emailMessageHref } from "@/features/companiesContacts/logic/emailBack";
import { useMemo } from "react";
import Link from "next/link";
import { Lock, Mail, MessageSquare } from "lucide-react";
import { FillScreenScroll } from "@/components/FillScreenScroll";
import { displayName, useRoadmapUsers } from "@/app/roadmap/_lib/hooks/useRoadmapUsers";
import { CallRow } from "@/features/allo/components/CallsList";
import { formatDateTime } from "@/features/allo/components/formatWhen";
import { useCalls, useTexts } from "@/features/allo/hooks/useCommunications";
import type { TextView } from "@/features/allo/logic/communicationView";
import { useContactEmailMessages } from "@/features/companiesContacts/hooks/useContactEmailMessages";
import type { ActivityEmail } from "@/features/companiesContacts/logic/emailActivity";
import { useConversationAttachments } from "@/features/conversations/hooks/useConversationAttachments";
import { messageSummary } from "@/features/conversations/utils/attachments";
import { useConversationMessages } from "@/features/conversations/hooks/useConversationMessages";
import { eventConversationId } from "@/features/conversations/kinds/event";
import { mergeTimeline, toMillis, type InternalNote, type TimelineFilter } from "../logic/timeline";

const NOTHING = "";

/**
 * The All filter: a contact's emails, calls and texts and, on a quote, its internal chat, in one
 * list, newest first. Calls open in place; an email opens its page; a text or chat message opens
 * its own filter (the thread, or the chat to reply in).
 */
export function AllActivityFeed({
  contactUuid,
  phoneE164,
  internalEventUuid,
  onOpen,
}: {
  contactUuid: string | null;
  phoneE164: string | null;
  /** The quote whose internal chat joins the list; none on a contact's page. */
  internalEventUuid: string | null;
  onOpen: (filter: TimelineFilter) => void;
}) {
  const emails = useContactEmailMessages(contactUuid ?? NOTHING);
  // An email opened from here comes back here (a contact's page, or a quote's Messages).
  const here = useHere();
  const calls = useCalls(phoneE164);
  const texts = useTexts(phoneE164);
  const chat = useConversationMessages(
    internalEventUuid ? eventConversationId(internalEventUuid) : NOTHING,
  );
  const files = useConversationAttachments(
    internalEventUuid ? eventConversationId(internalEventUuid) : NOTHING,
  );
  const { userMap } = useRoadmapUsers();

  const internal = useMemo<InternalNote[]>(
    () =>
      internalEventUuid
        ? chat.messages
            .filter((m) => !m.is_system)
            .map((m) => ({
              id: m.id,
              author: displayName(userMap.get(m.user_uuid ?? "")),
              body: messageSummary(m.body, files.attachmentsByMessage.get(m.id) ?? [], m.gif),
              createdAt: m.created_at ?? "",
            }))
        : [],
    [chat.messages, files.attachmentsByMessage, internalEventUuid, userMap],
  );

  const items = useMemo(
    () =>
      mergeTimeline({
        emails: contactUuid ? emails.emails : [],
        calls: calls.calls,
        texts: texts.texts,
        internal,
      }),
    [contactUuid, emails.emails, calls.calls, texts.texts, internal],
  );

  const loading = emails.isLoading || calls.isLoading || texts.isLoading || chat.isLoading;
  if (loading && items.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">Loading...</p>;
  }
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">Nothing here yet.</p>;
  }
  return (
    <FillScreenScroll>
      <ul className="divide-y divide-gray-100">
        {items.map((item) => {
          switch (item.kind) {
            case "call":
              return <CallRow key={item.key} call={item.call} />;
            case "email":
              return (
                <EmailItem
                  key={item.key}
                  email={item.email}
                  href={emailMessageHref(contactUuid ?? "", item.email.key, here)}
                />
              );
            case "text":
              return <TextItem key={item.key} text={item.text} onOpen={() => onOpen("texts")} />;
            case "internal":
              return (
                <InternalItem key={item.key} note={item.note} onOpen={() => onOpen("internal")} />
              );
          }
        })}
      </ul>
    </FillScreenScroll>
  );
}

const ROW =
  "-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-3 rounded px-2 py-1 text-left transition-colors hover:bg-gray-50";

/** The shared layout of a row: icon, title with its time, then up to two lines of text. */
function RowBody({
  icon,
  title,
  when,
  children,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  when: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-semibold text-gray-900">{title}</span>
          <span className="shrink-0 text-xs text-gray-400">{when}</span>
        </span>
        {children}
      </span>
    </>
  );
}

function EmailItem({ email, href }: { email: ActivityEmail; href: string }) {
  return (
    <li className="py-2">
      <Link href={href} className={ROW}>
        <RowBody
          icon={<Mail className="size-4 text-darkBlue" aria-hidden />}
          title={email.subject}
          when={email.date ? formatDateTime(email.date) : ""}
        >
          <span className="block truncate text-xs text-gray-500">
            {email.direction === "sent" ? `Sent by ${email.from}` : `From ${email.from}`}
          </span>
          {email.snippet && (
            <span className="mt-0.5 line-clamp-2 text-sm text-gray-600">{email.snippet}</span>
          )}
        </RowBody>
      </Link>
    </li>
  );
}

function TextItem({ text, onOpen }: { text: TextView; onOpen: () => void }) {
  const ours = text.direction === "outbound";
  const pictures = text.attachments.length;
  return (
    <li className="py-2">
      <button type="button" onClick={onOpen} className={ROW}>
        <RowBody
          icon={<MessageSquare className="size-4 text-gray-500" aria-hidden />}
          title={ours ? `Text${text.handledBy ? ` · ${text.handledBy}` : ""}` : "Text from them"}
          when={formatDateTime(text.occurredAt)}
        >
          {text.body && (
            <span className="mt-0.5 line-clamp-2 text-sm text-gray-600">{text.body}</span>
          )}
          {(pictures > 0 || text.problem) && (
            <span className="block text-xs text-gray-500">
              {pictures > 0 && `${pictures} ${pictures === 1 ? "attachment" : "attachments"}`}
              {text.problem && (
                <span className="ml-1 font-medium text-red-600">{text.problem}</span>
              )}
            </span>
          )}
        </RowBody>
      </button>
    </li>
  );
}

function InternalItem({ note, onOpen }: { note: InternalNote; onOpen: () => void }) {
  const at = toMillis(note.createdAt);
  return (
    <li className="py-2">
      <button type="button" onClick={onOpen} className={ROW}>
        <RowBody
          icon={<Lock className="size-4 text-amber-600" aria-hidden />}
          title={`Internal · ${note.author}`}
          when={at === null ? "" : formatDateTime(new Date(at).toISOString())}
        >
          <span className="mt-0.5 line-clamp-2 text-sm text-gray-600">{note.body}</span>
        </RowBody>
      </button>
    </li>
  );
}
