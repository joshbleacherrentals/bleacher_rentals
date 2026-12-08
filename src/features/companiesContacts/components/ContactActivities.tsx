"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CallsList } from "@/features/allo/components/CallsList";
import { TextsThread } from "@/features/allo/components/TextsThread";
import { contactPhoneE164 } from "@/features/allo/logic/phoneE164";
import { useContactsAll } from "../hooks/useContactsAll";
import { ContactEmailsTab } from "./ContactEmailsTab";

const TRIGGER_CLASS =
  "rounded-md text-sm px-4 py-1 data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-gray-900 text-gray-500 font-medium transition-all";

const ACTIVITY_TABS = ["emails", "calls", "texts"] as const;
type ActivityTab = (typeof ACTIVITY_TABS)[number];
const DEFAULT_TAB: ActivityTab = "emails";

function isActivityTab(tab: string | null): tab is ActivityTab {
  return ACTIVITY_TABS.includes(tab as ActivityTab);
}

/** The tab a URL's query asks for; Emails when it names none or one that does not exist. */
export function activityTabFrom(search: string): ActivityTab {
  const tab = new URLSearchParams(search).get("tab");
  return isActivityTab(tab) ? tab : DEFAULT_TAB;
}

/** The URL for `tab`, keeping the rest of the query; Emails, the default, leaves no ?tab. */
export function activityTabHref(pathname: string, search: string, tab: ActivityTab): string {
  const params = new URLSearchParams(search);
  if (tab === DEFAULT_TAB) params.delete("tab");
  else params.set("tab", tab);
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/** The open tab, kept in the URL (?tab=calls) so a refresh or a shared link opens the same one. */
function useActivityTab(): [ActivityTab, (tab: string) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const tab = activityTabFrom(search);

  const setTab = (next: string) => {
    if (!isActivityTab(next)) return;
    router.replace(activityTabHref(pathname, search, next), { scroll: false });
  };
  return [tab, setTab];
}

/**
 * Everything that has happened with a contact: emails, and their Allô calls and texts. Calls and
 * texts are found by the contact's phone number, so they need one.
 */
export function ContactActivities({ contactUuid }: { contactUuid: string }) {
  const { contacts } = useContactsAll();
  const [tab, setTab] = useActivityTab();
  const contact = contacts.find((c) => c.id === contactUuid);
  if (!contact) return null; // the overview next to it already says loading / not found
  const phoneE164 = contactPhoneE164(contact.phone);

  return (
    <div className="rounded border border-gray-200 bg-white p-4">
      <h2 className="mb-3 text-base font-semibold text-gray-900">Activities</h2>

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
