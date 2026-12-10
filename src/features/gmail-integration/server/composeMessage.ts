import { randomUUID } from "node:crypto";

// Builds the message Gmail is asked to send: UTF-8 text, or text and HTML, with a From, To, Cc, Bcc, Subject and
// the reply headers, as the base64url string `users.messages.send` takes. Every value that goes into
// a header is checked or cleaned here as well as by the request check (sendRequest.ts), so no
// input can add a header or a recipient of its own.

export type OutgoingEmail = {
  from: { name: string | null; address: string };
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  /** The same email as HTML (with the sender's signature), sent alongside the text; or null. */
  html?: string | null;
  /** Files sent with it. */
  attachments?: OutgoingAttachment[];
  /** The Message-ID of the email being answered, as saved: `<id@host>`. */
  inReplyTo: string | null;
  /** Message-IDs, space separated: the conversation so far. */
  references: string | null;
};

export type OutgoingAttachment = { fileName: string; contentType: string | null; bytes: Buffer };

// One plain address: no name, no angle brackets, no list separators, no spaces or line breaks.
const ADDRESS = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]+$/;

function address(value: string): string {
  if (!ADDRESS.test(value)) {
    throw new Error(`Not a plain email address: ${JSON.stringify(value)}`);
  }
  return value;
}

/** A value for one header line: any line break becomes a space. */
const oneLine = (value: string) => value.replace(/\s*[\r\n]+\s*/g, " ").trim();

// An RFC 2047 encoded word is at most 75 characters; 45 bytes of text is 60 of base64 plus the 12
// of "=?UTF-8?B?" and "?=".
const MAX_WORD_BYTES = 45;

/** Text for a header: as it is when plain ASCII, else as encoded words, folded onto more lines. */
function headerText(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;

  const words: string[] = [];
  let chunk: number[] = [];
  const flush = () => {
    if (chunk.length > 0) words.push(`=?UTF-8?B?${Buffer.from(chunk).toString("base64")}?=`);
    chunk = [];
  };
  for (const character of value) {
    const bytes = Buffer.from(character, "utf8");
    if (chunk.length + bytes.length > MAX_WORD_BYTES) flush();
    chunk.push(...bytes);
  }
  flush();
  return words.join("\r\n ");
}

function sender(from: OutgoingEmail["from"]): string {
  const mailbox = address(from.address);
  const name = from.name ? oneLine(from.name).replace(/["\\]/g, "") : "";
  if (!name) return mailbox;
  return /^[\x20-\x7e]*$/.test(name)
    ? `"${name}" <${mailbox}>`
    : `${headerText(name)} <${mailbox}>`;
}

const idsIn = (header: string | null) => header?.match(/<[^<>\s]+>/g) ?? [];

/** The message, ready for the Gmail API. Throws if an address is not a plain email address. */
export function buildRawMessage(email: OutgoingEmail): string {
  return Buffer.from(buildMimeMessage(email), "utf8").toString("base64url");
}

/**
 * The whole message as MIME text (ASCII: every body is base64), for Gmail's upload endpoint, which
 * takes it as it is and allows a bigger message than the base64url of buildRawMessage does. Throws
 * if an address is not a plain email address.
 */
export function buildMimeMessage(email: OutgoingEmail): string {
  const headers = [
    `From: ${sender(email.from)}`,
    `To: ${email.to.map(address).join(", ")}`,
    ...(email.cc.length > 0 ? [`Cc: ${email.cc.map(address).join(", ")}`] : []),
    ...(email.bcc.length > 0 ? [`Bcc: ${email.bcc.map(address).join(", ")}`] : []),
    `Subject: ${headerText(oneLine(email.subject))}`,
  ];

  const [inReplyTo] = idsIn(email.inReplyTo);
  if (inReplyTo) headers.push(`In-Reply-To: ${inReplyTo}`);
  const references = idsIn(email.references);
  if (references.length > 0) headers.push(`References: ${references.join(" ")}`);

  headers.push("MIME-Version: 1.0");

  // The text: plain, or text and HTML as alternatives (the reader's mail app shows the one it can).
  let content: { headers: string[]; body: string };
  if (!email.html) {
    content = { headers: textPartHeaders("plain"), body: base64Lines(email.text) };
  } else {
    const boundary = newBoundary();
    const part = (kind: "plain" | "html", text: string) =>
      `--${boundary}\r\n${textPartHeaders(kind).join("\r\n")}\r\n\r\n${base64Lines(text)}`;
    content = {
      headers: [`Content-Type: multipart/alternative; boundary="${boundary}"`],
      body: [part("plain", email.text), part("html", email.html), `--${boundary}--`].join("\r\n"),
    };
  }

  const files = email.attachments ?? [];
  if (files.length === 0) {
    return `${[...headers, ...content.headers].join("\r\n")}\r\n\r\n${content.body}\r\n`;
  }

  // The text, then each file.
  const boundary = newBoundary();
  const parts = [
    `--${boundary}\r\n${content.headers.join("\r\n")}\r\n\r\n${content.body}`,
    ...files.map(
      (file) =>
        `--${boundary}\r\n${attachmentHeaders(file).join("\r\n")}\r\n\r\n${base64Bytes(file.bytes)}`,
    ),
    `--${boundary}--`,
  ];
  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  return `${headers.join("\r\n")}\r\n\r\n${parts.join("\r\n")}\r\n`;
}

const newBoundary = () => `br-${randomUUID().replace(/-/g, "")}`;

const textPartHeaders = (kind: "plain" | "html") => [
  `Content-Type: text/${kind}; charset="UTF-8"`,
  "Content-Transfer-Encoding: base64",
];

// A type such as "application/pdf"; anything else is sent as plain bytes.
const MIME_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i;

/** A file name for a header: ASCII as it is (quotes and backslashes dropped), else RFC 2231. */
function attachmentHeaders(file: OutgoingAttachment): string[] {
  const type = file.contentType && MIME_TYPE.test(file.contentType) ? file.contentType : null;
  const name = oneLine(file.fileName).replace(/["\\]/g, "") || "file";
  const ascii = /^[\x20-\x7e]*$/.test(name);
  const fallback = ascii ? name : name.replace(/[^\x20-\x7e]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const param = ascii
    ? `filename="${name}"`
    : `filename="${fallback}"; filename*=UTF-8''${encoded}`;
  return [
    `Content-Type: ${type ?? "application/octet-stream"}; name="${fallback}"`,
    `Content-Disposition: attachment; ${param}`,
    "Content-Transfer-Encoding: base64",
  ];
}

/** CRLF line breaks, then base64 in lines of at most 76 characters. */
function base64Lines(content: string): string {
  return base64Bytes(Buffer.from(content.replace(/\r?\n/g, "\r\n"), "utf8"));
}

function base64Bytes(bytes: Buffer): string {
  return (
    bytes
      .toString("base64")
      .match(/.{1,76}/g)
      ?.join("\r\n") ?? ""
  );
}
