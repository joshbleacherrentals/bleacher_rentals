// Which contacts the quote's External messages can show: the main contact and the finance contact,
// each as a button. One person who is both gets a single button.

type QuoteContact = { id: string; firstName: string; lastName: string | null } | null;

export type QuoteContactKey = "main" | "finance";

export type QuoteContactChoice = {
  /** Kept in the URL (?contact=finance), so it must not change for the same quote. */
  key: QuoteContactKey;
  contactUuid: string;
  /** What the button says, e.g. "Main · Jane Smith". */
  label: string;
};

function fullName(c: NonNullable<QuoteContact>): string {
  return [c.firstName, c.lastName].filter((part) => part && part.trim()).join(" ") || "No name";
}

export function quoteContactChoices(
  contact: QuoteContact,
  financeContact: QuoteContact,
): QuoteContactChoice[] {
  if (contact && financeContact && contact.id === financeContact.id) {
    return [
      { key: "main", contactUuid: contact.id, label: `Main & finance · ${fullName(contact)}` },
    ];
  }
  const choices: QuoteContactChoice[] = [];
  if (contact)
    choices.push({ key: "main", contactUuid: contact.id, label: `Main · ${fullName(contact)}` });
  if (financeContact) {
    choices.push({
      key: "finance",
      contactUuid: financeContact.id,
      label: `Finance · ${fullName(financeContact)}`,
    });
  }
  return choices;
}
