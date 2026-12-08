import { toE164 } from "./phoneE164";

// What the Allô sample page (Dev Tools) asks for: the newest few calls or texts, optionally only
// those with one phone number.

export const ALLO_SAMPLE_MAX = 5;

export type AlloSampleRequest = {
  size: number;
  type: "CALL" | "SMS" | null;
  contactNumber: string | null;
};

/** The page's query string, checked; a string is the reason it was refused. */
export function parseAlloSampleRequest(params: URLSearchParams): AlloSampleRequest | string {
  const sizeText = params.get("size") ?? "1";
  const size = Number(sizeText);
  if (!Number.isInteger(size) || size < 1 || size > ALLO_SAMPLE_MAX) {
    return `size must be a whole number from 1 to ${ALLO_SAMPLE_MAX}.`;
  }

  const typeText = params.get("type") ?? "";
  if (typeText !== "" && typeText !== "CALL" && typeText !== "SMS") {
    return "type must be CALL, SMS or empty.";
  }

  const numberText = (params.get("contactNumber") ?? "").trim();
  const contactNumber = numberText ? toE164(numberText) : null;
  if (numberText && !contactNumber) return "contactNumber is not a phone number.";

  return { size, type: typeText === "" ? null : typeText, contactNumber };
}

/** The body for POST /v2/api/conversations/items/search. */
export function alloSearchBody(request: AlloSampleRequest): Record<string, unknown> {
  return {
    size: request.size,
    ...(request.type ? { type: request.type } : {}),
    ...(request.contactNumber ? { contact_number: request.contactNumber } : {}),
  };
}
