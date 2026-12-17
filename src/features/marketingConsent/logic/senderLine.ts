import { companyFullAddress } from "@/features/quotesAndBookings/pdf/quoteFormat";
import { MARKETING_WEBSITE_URL } from "../constants";

export type SenderOffice = { name: string; street: string; zip: string; phone: string };

/**
 * The sender line shown next to the marketing-consent box: the parts that exist, joined by " · ":
 * office name and address, the phone as stored, and the website's host. The website is always
 * there, so the line is never empty. Pure: the page and the server both call it.
 * See docs/specs/marketing-consent-02-checkbox-and-sender-line.md §1.
 */
export function buildSenderLine(office: SenderOffice): string {
  const address = companyFullAddress({ street: office.street.trim(), zip: office.zip.trim() });
  const first = [office.name.trim(), address].filter(Boolean).join(", ");
  const website = new URL(MARKETING_WEBSITE_URL).host;
  return [first, office.phone.trim(), website].filter(Boolean).join(" · ");
}
