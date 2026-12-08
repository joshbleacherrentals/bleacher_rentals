// Phone numbers in E.164 (+15555555555), the form Allô uses, so a contact can be matched to their
// calls and texts by plain equality.

/**
 * `raw` in E.164, or null. A number typed with a leading + keeps its country code; otherwise 10
 * digits is North American and 11 digits starting with 1 already carries the +1.
 */
export function toE164(raw: string): string | null {
  const value = raw.trim();
  const digits = value.replace(/\D/g, "");
  if (value.startsWith("+")) {
    return digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0")
      ? `+${digits}`
      : null;
  }
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/**
 * A contact's phone (free text, e.g. "905.555.0100 x204") in E.164, without its extension, or
 * null when there is none or it does not parse. Calls never carry an extension, so the line
 * alone is what matches.
 */
export function contactPhoneE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const line = phone.split(/\s*(?:ext\.?|extension|x|#)\s*\d+\s*$/i)[0];
  return toE164(line);
}
