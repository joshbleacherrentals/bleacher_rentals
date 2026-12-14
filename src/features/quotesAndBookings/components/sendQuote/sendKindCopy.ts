import type { SendKind } from "../../utils/sendQuote";

/** The words of the send dialog that differ between sending a quote and a rejection. */
export type SendKindCopy = {
  title: string;
  description: string;
  cancelLabel: string;
  sending: string;
  sent: string;
  failed: string;
  /** Starts the line shown when the preview cannot be built: "<notReady>: <reason>". */
  notReady: string;
};

const COPY: Record<SendKind, SendKindCopy> = {
  quote: {
    title: "Review before sending",
    description:
      "Check who gets this email and what is attached. The message is what your customer will receive, and where the template allows it you can edit its text. Nothing is sent until you press Send.",
    cancelLabel: "Cancel",
    sending: "Sending quote…",
    sent: "Quote sent!",
    failed: "The quote was not sent",
    notReady: "This quote can't be sent yet",
  },
  rejection: {
    title: "Send a rejection email?",
    description:
      "The quote is marked Lost. The message lets the customer know, and where the template allows it you can edit its text. Press Send to email it, or Don't send to skip it — the quote stays Lost either way.",
    cancelLabel: "Don't send",
    sending: "Sending email…",
    sent: "Rejection email sent!",
    failed: "The rejection email was not sent",
    notReady: "The rejection email can't be sent",
  },
};

export function sendKindCopy(kind: SendKind): SendKindCopy {
  return COPY[kind];
}
