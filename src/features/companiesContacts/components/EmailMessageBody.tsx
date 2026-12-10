"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useEmailAttachments } from "../hooks/useEmailAttachments";
import { useEmailMessage } from "../hooks/useEmailMessage";
import { useInlineImages } from "../hooks/useInlineImages";
import { useEmailBody } from "../hooks/useEmailBody";
import { attachmentCards, inlineImages, type EmailAttachmentView } from "../logic/emailAttachments";
import { EmailAttachments } from "./EmailAttachments";
import {
  buildEmailFrameDocument,
  cidKey,
  EMAIL_FRAME_HEIGHT_MESSAGE,
  EMAIL_FRAME_IMAGES_MESSAGE,
  EMAIL_FRAME_READY_MESSAGE,
  EMAIL_FRAME_SANDBOX,
  markCidImages,
} from "../logic/emailFrame";
import { splitQuotedText } from "../logic/emailQuotes";

const MIN_FRAME_HEIGHT = 120;
const MAX_FRAME_HEIGHT = 40_000;
// An email sized to its window (min-height: 100vh) grows the frame, which grows the email, and so
// on. After this many reports the frame stops following, which ends that loop; real emails send a
// handful.
const MAX_HEIGHT_REPORTS = 40;

/**
 * An email's HTML in its sandboxed frame, as tall as the email so the page scrolls, not the frame.
 * The frame's document is built once per email: the text shows at once, its inline images blank.
 * The images are posted into the frame as they arrive, never written into a new document, because
 * a changed `srcdoc` reloads the frame and a reload while it is still loading can leave it blank.
 */
export function EmailHtmlFrame({
  title,
  html,
  source,
  attachments,
  minHeight = MIN_FRAME_HEIGHT,
  inset = "pl-15 pr-3",
}: {
  title: string;
  html: string;
  source: { mailbox: string; googleId: string };
  attachments: EmailAttachmentView[];
  /** The least height before the frame reports its own. */
  minHeight?: number;
  /** Padding around the frame; by default it lines the email up under its header row. */
  inset?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(minHeight);
  // Once per email: a new document (it carries a new nonce) would reload the frame.
  const srcDoc = useMemo(() => buildEmailFrameDocument(markCidImages(html)), [html]);

  const images = useMemo(() => inlineImages(attachments, html), [attachments, html]);
  const dataUrls = useInlineImages(source, images);
  const urls = useMemo(() => {
    const byKey: Record<string, string> = {};
    for (const [id, url] of dataUrls ?? []) byKey[cidKey(id)] = url;
    return byKey;
  }, [dataUrls]);
  const latestUrls = useRef(urls);

  // Sent when the images arrive, and again when the frame says it is ready (it may load after).
  useEffect(() => {
    latestUrls.current = urls;
    sendImages(frame.current, urls);
  }, [urls]);

  // At commit, before the frame can load and say it is ready: a message sent before is lost.
  useLayoutEffect(() => {
    let reports = 0;
    const onMessage = (event: MessageEvent) => {
      // Only the frame's own messages count, and only their type and height are used.
      if (event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === EMAIL_FRAME_READY_MESSAGE) {
        sendImages(frame.current, latestUrls.current);
        return;
      }
      if (event.data?.type !== EMAIL_FRAME_HEIGHT_MESSAGE) return;
      const reported = Number(event.data.height);
      if (!Number.isFinite(reported) || reports++ >= MAX_HEIGHT_REPORTS) return;
      setHeight(Math.min(MAX_FRAME_HEIGHT, Math.max(minHeight, Math.ceil(reported))));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [srcDoc, minHeight]);

  // The email's text starts 12px inside the frame (its body margin), so the frame is inset 12px
  // short of where the row above puts the sender (pl-18: see EmailMessageBody) and, on the right,
  // 12px short of the row's px-6, which lines the body up with the header.
  return (
    <div className={inset}>
      <iframe
        ref={frame}
        title={title}
        sandbox={EMAIL_FRAME_SANDBOX}
        referrerPolicy="no-referrer"
        srcDoc={srcDoc}
        style={{ height }}
        className="block w-full border-0"
      />
    </div>
  );
}

/** Posts the fetched images into the frame. Its origin is opaque, hence "*"; only it receives them. */
function sendImages(frame: HTMLIFrameElement | null, urls: Record<string, string>) {
  if (Object.keys(urls).length === 0) return;
  frame?.contentWindow?.postMessage({ type: EMAIL_FRAME_IMAGES_MESSAGE, urls }, "*");
}

/**
 * One email's body (its addresses are in the header above it). The headers come from the local
 * database; the body from Supabase, where the server saved it with the email, or from Gmail through
 * the server the first time an email it has not saved yet is opened (see useEmailBody).
 * Mount it only when the email is open: that is what keeps a thread's closed emails from loading.
 *
 * The body is indented 4.5rem (pl-18, or pl-15 plus the frame's 12px margin) so it lines up under
 * the sender's name in the header above: px-6, the 2.25rem avatar and its 0.75rem gap.
 */
export function EmailMessageBody({ emailMessageUuid }: { emailMessageUuid: string }) {
  const { email, isLoading } = useEmailMessage(emailMessageUuid);
  const attachments = useEmailAttachments(emailMessageUuid);
  const { body, error, retry } = useEmailBody(email);

  return (
    <div>
      {isLoading ? (
        <p className="py-6 text-center text-sm text-gray-400">Loading...</p>
      ) : !email ? (
        <p className="py-6 text-center text-sm text-gray-400">This email is not saved.</p>
      ) : body ? (
        body.bodyHtml ? (
          <EmailHtmlFrame
            title={email.subject}
            html={body.bodyHtml}
            source={{ mailbox: email.mailbox, googleId: email.googleId }}
            attachments={attachments}
          />
        ) : body.bodyText ? (
          <div className="max-w-4xl px-6 py-2 pl-18 text-sm text-gray-800">
            {splitQuotedText(body.bodyText).map((part, i) =>
              part.quoted ? (
                <details key={i} className="my-2">
                  <summary
                    title="Show quoted text"
                    aria-label="Show quoted text"
                    className="inline-block cursor-pointer list-none select-none rounded-full bg-gray-100 px-2 text-xs leading-4 tracking-widest text-gray-500 hover:bg-gray-200 [&::-webkit-details-marker]:hidden"
                  >
                    •••
                  </summary>
                  <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-gray-500">
                    {part.text}
                  </pre>
                </details>
              ) : (
                <pre key={i} className="whitespace-pre-wrap break-words font-sans">
                  {part.text}
                </pre>
              ),
            )}
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-gray-400">
            This email has no body, or Gmail no longer has it.
          </p>
        )
      ) : error ? (
        <div className="px-6 py-6 text-center">
          <p role="alert" className="mx-auto mb-3 max-w-md text-sm text-red-600">
            {error}
          </p>
          <button
            type="button"
            onClick={retry}
            className="cursor-pointer rounded-md border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50"
          >
            Try again
          </button>
        </div>
      ) : (
        <p className="flex items-center justify-center gap-2 py-6 text-sm text-gray-500">
          <Loader2 className="size-4 animate-spin" />
          Loading the email...
        </p>
      )}
      {body && email?.mailbox && email.googleId && (
        <EmailAttachments
          mailbox={email.mailbox}
          googleId={email.googleId}
          files={attachmentCards(attachments, body.bodyHtml)}
        />
      )}
    </div>
  );
}
