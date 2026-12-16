const normalize = (email: string) => email.trim().toLowerCase();

/**
 * Whether the marketing-consent box is shown for the contact the page shows. Hidden when the
 * contact has no email (nothing can be sent), or already consented for this very email; a consent
 * for an older email does not count. `consentEmails` are the emails of that contact's records.
 * See docs/specs/marketing-consent-plan.md D7.
 */
export function shouldOfferMarketingConsent(input: {
  email: string | null;
  consentEmails: readonly string[];
}): boolean {
  if (input.email === null || input.email.trim() === "") return false;
  const current = normalize(input.email);
  return !input.consentEmails.some((e) => normalize(e) === current);
}
