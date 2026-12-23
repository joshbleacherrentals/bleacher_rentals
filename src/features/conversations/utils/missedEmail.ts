import type { MessageGif } from "./gifs";
import { messageTextForEmail } from "./attachments";

// The one email about mentions and replies nobody has read for an hour (spec 01 §16).

export type MissedMessage = {
  conversationUuid: string;
  /** With its type, as `chatName` gives it: "Ticket: Fix the login". */
  chatName: string;
  senderName: string;
  body: string;
  gifTitle: MessageGif["title"] | null;
  files: { fileName: string; contentType: string | null }[];
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const textOf = ({ body, gifTitle, files }: MissedMessage) =>
  messageTextForEmail(body, files) || (gifTitle !== null ? `GIF: ${gifTitle}` : "");

/** Everything one person missed, oldest first, in one email. */
export function buildMissedEmail(messages: readonly MissedMessage[], appUrl: string) {
  const [first] = messages;
  const subject =
    messages.length === 1
      ? `${first.senderName} is waiting for you in ${first.chatName}`
      : `${messages.length} chat messages are waiting for you`;
  const linkOf = (m: MissedMessage) =>
    `${appUrl.replace(/\/$/, "")}/messages/internal/${m.conversationUuid}`;

  const html = messages
    .map(
      (m) => `
    <p style="font-size: 16px; margin: 24px 0 8px;"><strong>${escapeHtml(m.senderName)}</strong> in <strong>${escapeHtml(m.chatName)}</strong></p>
    <blockquote style="border-left: 3px solid #1d62a3; margin: 0; padding: 12px 16px; background: #f9fafb; color: #374151; white-space: pre-wrap;">${escapeHtml(textOf(m))}</blockquote>
    <p style="margin: 8px 0 0;"><a href="${linkOf(m)}" style="color: #1d62a3; font-size: 14px;">Open the chat</a></p>`,
    )
    .join("");
  const footer =
    "Someone mentioned you or replied to you, and the message has been unread for an hour.";

  return {
    subject: subject.replace(/\s+/g, " "),
    html: `<html>
  <body style="font-family: sans-serif; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 24px;">${html}
    <p style="margin-top: 32px; font-size: 12px; color: #6b7280;">${footer} To stop these for one chat, mute it in its menu.</p>
  </body>
</html>`,
    text: `${messages
      .map((m) => `${m.senderName} in ${m.chatName}:\n${textOf(m)}\n${linkOf(m)}`)
      .join("\n\n")}\n\n${footer}`,
  };
}
