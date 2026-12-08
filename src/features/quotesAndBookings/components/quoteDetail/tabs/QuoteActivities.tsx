"use client";

import { ActivityTimeline } from "@/features/activityTimeline/components/ActivityTimeline";
import { useQueryChoice } from "@/hooks/useQueryChoice";
import { useQuoteContactChoices } from "../../../hooks/useQuoteContactChoices";

/**
 * A quote's Messages: its internal chat and the emails, calls and texts with one of its contacts,
 * all together or one kind at a time (see ActivityTimeline). A button for each of the quote's
 * contacts (main, finance) picks whose; it shows everything with that person, not only what is
 * about this quote. The filter and the contact are kept in the URL (?activity=calls&contact=finance).
 */
export function QuoteActivities({
  quoteId,
  canUseInternalChat,
}: {
  quoteId: string;
  canUseInternalChat: boolean;
}) {
  const { choices, isLoading } = useQuoteContactChoices(quoteId);
  const keys = choices.map((c) => c.key);
  const [key, setKey] = useQueryChoice("contact", keys, keys[0] ?? "main");
  const chosen = choices.find((c) => c.key === key) ?? null;

  if (isLoading) return <p className="py-8 text-center text-sm text-gray-400">Loading...</p>;
  return (
    <ActivityTimeline
      key={chosen?.contactUuid ?? "no-contact"}
      contactUuid={chosen?.contactUuid ?? null}
      internal={{ eventUuid: quoteId, canUse: canUseInternalChat }}
      filterParam="activity"
      toolbar={choices.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-pressed={c.key === chosen?.key}
          onClick={() => setKey(c.key)}
          className={`cursor-pointer rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
            c.key === chosen?.key
              ? "border-darkBlue bg-darkBlue text-white"
              : "border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"
          }`}
        >
          {c.label}
        </button>
      ))}
    />
  );
}
