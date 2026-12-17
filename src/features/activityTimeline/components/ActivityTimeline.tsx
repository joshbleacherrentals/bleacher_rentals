"use client";

import type { ReactNode } from "react";
import { List, Lock, Mail, MessageSquare, Phone, type LucideIcon } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { CallsList } from "@/features/allo/components/CallsList";
import { TextsThread } from "@/features/allo/components/TextsThread";
import { contactPhoneE164 } from "@/features/allo/logic/phoneE164";
import { ContactEmailsTab } from "@/features/companiesContacts/components/ContactEmailsTab";
import { useContactsAll } from "@/features/companiesContacts/hooks/useContactsAll";
import { ConversationChat } from "@/features/conversations/components/ConversationChat";
import { eventConversation } from "@/features/conversations/kinds/event";
import { useQueryChoice } from "@/hooks/useQueryChoice";
import { FILTER_LABELS, timelineFilters, type TimelineFilter } from "../logic/timeline";
import { AllActivityFeed } from "./AllActivityFeed";

/** Each filter's icon, the same as its rows in All. */
const FILTER_ICONS: Record<TimelineFilter, LucideIcon> = {
  all: List,
  emails: Mail,
  calls: Phone,
  texts: MessageSquare,
  internal: Lock,
};

const EMPTY = "py-8 text-center text-sm text-gray-400";

/**
 * Activities: everything that has happened with a contact, with filters along the top. All is one
 * list, newest first; Emails, Calls and Texts are each source's own full view (compose, recordings,
 * the text thread). On a quote, `internal` adds its internal chat: in All as read-only rows, and as
 * the Internal filter, which is the full chat.
 *
 * The filter is kept in the URL under `filterParam`, so a refresh stays on it. `toolbar` sits to
 * the right of the filters (the quote's contact buttons).
 */
export function ActivityTimeline({
  contactUuid,
  internal,
  filterParam = "tab",
  toolbar,
}: {
  contactUuid: string | null;
  internal?: { eventUuid: string; canUse: boolean };
  filterParam?: string;
  toolbar?: ReactNode;
}) {
  const filters = timelineFilters(Boolean(internal));
  const [filter, setFilter] = useQueryChoice(filterParam, filters, "all");
  const { contacts } = useContactsAll();
  const contact = contactUuid ? contacts.find((c) => c.id === contactUuid) : undefined;
  const phoneE164 = contactPhoneE164(contact?.phone ?? null);
  const contactName =
    [contact?.firstName, contact?.lastName].filter(Boolean).join(" ") || "Contact";
  const chatEventUuid = internal?.canUse ? internal.eventUuid : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SegmentedTabs
          label="Show"
          options={filters.map((f) => ({
            value: f,
            label: FILTER_LABELS[f],
            icon: FILTER_ICONS[f],
          }))}
          value={filter}
          onChange={setFilter}
        />
        {toolbar && <div className="ml-auto flex flex-wrap gap-1.5">{toolbar}</div>}
      </div>

      {filter === "all" && (
        <AllActivityFeed
          contactUuid={contact ? contact.id : null}
          phoneE164={phoneE164}
          internalEventUuid={chatEventUuid}
          onOpen={setFilter}
        />
      )}
      {filter === "emails" &&
        (contact ? (
          <ContactEmailsTab contactUuid={contact.id} contactEmail={contact.email} />
        ) : (
          <p className={EMPTY}>{NO_CONTACT}</p>
        ))}
      {filter === "calls" &&
        (phoneE164 ? <CallsList phoneE164={phoneE164} /> : <NeedsPhone has={Boolean(contact)} />)}
      {filter === "texts" &&
        (phoneE164 ? (
          <TextsThread phoneE164={phoneE164} contactName={contactName} />
        ) : (
          <NeedsPhone has={Boolean(contact)} />
        ))}
      {filter === "internal" &&
        internal &&
        (internal.canUse ? (
          <ConversationChat conversation={eventConversation(internal.eventUuid)} />
        ) : (
          <p className={EMPTY}>
            Internal chat is available to admins, account managers and accountants only.
          </p>
        ))}
    </div>
  );
}

const NO_CONTACT = "Add a contact to see emails, calls and texts with them.";

function NeedsPhone({ has }: { has: boolean }) {
  return (
    <p className={EMPTY}>
      {has
        ? "Add a phone number to this contact to see their calls and texts from Allô."
        : NO_CONTACT}
    </p>
  );
}
