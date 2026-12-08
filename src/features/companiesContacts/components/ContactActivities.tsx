"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CallsList } from "@/features/allo/components/CallsList";
import { TextsThread } from "@/features/allo/components/TextsThread";
import { contactPhoneE164 } from "@/features/allo/logic/phoneE164";
import { useQueryChoice } from "@/hooks/useQueryChoice";
import { useContactsAll } from "../hooks/useContactsAll";
import { ContactEmailsTab } from "./ContactEmailsTab";

const TRIGGER_CLASS =
  "rounded-md text-sm px-4 py-1 data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-gray-900 text-gray-500 font-medium transition-all";

const ACTIVITY_TABS = ["emails", "calls", "texts"] as const;

/**
 * Everything that has happened with a contact: emails, and their Allô calls and texts. Calls and
 * texts are found by the contact's phone number, so they need one.
 *
 * The open tab is kept in the URL under `tabParam` (?tab=calls on the contact page), so a refresh
 * stays on it; a page that already uses ?tab for something else passes its own key. `bare` drops
 * the card and heading, for a page that already frames it (the quote's External messages).
 */
export function ContactActivities({
  contactUuid,
  tabParam = "tab",
  bare = false,
}: {
  contactUuid: string;
  tabParam?: string;
  bare?: boolean;
}) {
  const { contacts } = useContactsAll();
  const [tab, setTab] = useQueryChoice(tabParam, ACTIVITY_TABS, "emails");
  const contact = contacts.find((c) => c.id === contactUuid);
  if (!contact) return null; // the overview next to it already says loading / not found
  const phoneE164 = contactPhoneE164(contact.phone);

  return (
    <div className={bare ? "" : "rounded border border-gray-200 bg-white p-4"}>
      {!bare && <h2 className="mb-3 text-base font-semibold text-gray-900">Activities</h2>}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-3 inline-flex h-auto w-auto gap-0 rounded-lg bg-gray-100 p-1">
          <TabsTrigger value="emails" className={TRIGGER_CLASS}>
            Emails
          </TabsTrigger>
          <TabsTrigger value="calls" className={TRIGGER_CLASS}>
            Calls
          </TabsTrigger>
          <TabsTrigger value="texts" className={TRIGGER_CLASS}>
            Texts
          </TabsTrigger>
        </TabsList>

        <TabsContent value="emails">
          <ContactEmailsTab contactUuid={contactUuid} contactEmail={contact.email} />
        </TabsContent>
        <TabsContent value="calls">
          {phoneE164 ? <CallsList phoneE164={phoneE164} /> : <NeedsPhone what="calls" />}
        </TabsContent>
        <TabsContent value="texts">
          {phoneE164 ? <TextsThread phoneE164={phoneE164} /> : <NeedsPhone what="texts" />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function NeedsPhone({ what }: { what: "calls" | "texts" }) {
  return (
    <p className="py-8 text-center text-sm text-gray-400">
      Add a phone number to this contact to see their {what} from Allô.
    </p>
  );
}
