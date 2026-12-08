"use client";

import { ContactActivities } from "@/features/companiesContacts/components/ContactActivities";
import { useQueryChoice } from "@/hooks/useQueryChoice";
import { useQuoteContactChoices } from "../../../hooks/useQuoteContactChoices";

/**
 * The quote's External messages: a button for each of the quote's contacts (main, finance), and the
 * chosen one's emails, calls and texts, the same Activities as on their contact page. It shows
 * everything with that person, not only what is about this quote. The chosen contact and tab are
 * kept in the URL (?contact=finance&activity=calls).
 */
export function QuoteContactActivities({ quoteId }: { quoteId: string }) {
  const { choices, isLoading } = useQuoteContactChoices(quoteId);
  const keys = choices.map((c) => c.key);
  const [key, setKey] = useQueryChoice("contact", keys, keys[0] ?? "main");
  const chosen = choices.find((c) => c.key === key);

  if (isLoading) return <p className="py-8 text-center text-sm text-gray-400">Loading...</p>;
  if (!chosen) {
    return (
      <p className="py-8 text-center text-sm text-gray-400">
        Add a contact to this quote to see emails, calls and texts with them.
      </p>
    );
  }
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Contact">
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={c.key === chosen.key}
            onClick={() => setKey(c.key)}
            className={`cursor-pointer rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
              c.key === chosen.key
                ? "border-darkBlue bg-darkBlue text-white"
                : "border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <ContactActivities
        key={chosen.contactUuid}
        contactUuid={chosen.contactUuid}
        tabParam="activity"
        bare
      />
    </div>
  );
}
