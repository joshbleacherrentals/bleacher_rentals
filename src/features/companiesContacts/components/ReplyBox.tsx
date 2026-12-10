"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Loader2, Maximize2, Minus, Paperclip, Trash2, X } from "lucide-react";
import { powerSyncDb } from "@/components/providers/SystemProvider";
import { AppTooltip } from "@/components/AppTooltip";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/db/useCurrentUser";
import { createPendingEmail } from "../db/createPendingEmail";
import { sendDraft } from "../db/emailDrafts";
import { sendPendingEmail } from "../db/sendPendingEmail";
import { useContactDirectory } from "../hooks/useContactDirectory";
import { useEmailDraft, type BoxFile } from "../hooks/useEmailDraft";
import type { ThreadMessage } from "../hooks/useEmailThread";
import { useEmailSignature } from "../hooks/useEmailSignature";
import { useForwardedText } from "../hooks/useForwardedText";
import { personWithAddress, replyAllRecipients, replyRecipients } from "../logic/emailActivity";
import { formatFileSize } from "../logic/draftAttachments";
import type { DraftContent, SavedDraft } from "../logic/emailDraft";
import { forwardedMessageText } from "../logic/emailForward";
import { composeEmailBodies } from "../logic/emailSignature";
import { forwardSubject, replyReferences, replySubject, type ReplyMode } from "../logic/emailReply";
import { namesByAddress, recipientSummary } from "../logic/recipientList";
import { EmailHtmlFrame } from "./EmailMessageBody";
import { ReplyRecipients } from "./ReplyRecipients";
import { waitForEmptyUploadQueue } from "@/features/quotesAndBookings/utils/requestInvoiceCheck";

/** What the minimized card says: what it is, and to whom once that is known. */
function minimizedLabel(mode: ReplyMode, summary: string): string {
  const [name, to] =
    mode === "forward"
      ? ["Forward", "Forward to"]
      : mode === "compose"
        ? ["New email", "New email to"]
        : ["Reply", "Reply to"];
  return summary ? `${to} ${summary}` : name;
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="flex gap-3">
      <span className="w-8 shrink-0 text-gray-400">{label}</span>
      <span className="min-w-0 break-words text-gray-800">{children}</span>
    </span>
  );
}

/**
 * Where an email is written: a square box of a fixed size (the page sets it) pinned to the bottom
 * right of the page. It opens as a Reply (to the sender), a Reply all (to everyone on the email,
 * with whoever it copied in Cc), a Forward (to nobody yet, with the email's text in the box below
 * room for a note; it keeps the email's thread headers so it stays in this thread here) or a
 * Compose (a new email to the contact, with a subject line of its own and no thread).
 *
 * Its header, folded, is one line of who it goes to, To and Cc ("Mike Timmermans,
 * no-contact@gmail.com": a contact by name, anyone else by address). Clicking it opens "From" (the
 * signed-in user, as "Josh Redgrift (josh@bleacherrentals.com)") and To, Cc and Bcc lines, where
 * who it goes to can be changed (see ReplyRecipients). Clicking the header again does nothing:
 * only clicking into the text area folds it back. A minus at the top right of the header minimizes
 * the box to a small card (the page sizes it), and clicking that card restores it as it was: the
 * draft, the recipients and the header's state live here and survive being minimized. A footer with
 * a Send button stays at the bottom of the box however far the text has scrolled.
 *
 * Send saves the email at once as an email being sent, in the contact's list (body included, so it
 * is complete to open), and calls `onSent`, which closes the box. The send itself then happens in
 * the background through /api/gmail/send, which updates that email when it is sent. If it cannot be
 * sent (who may send, and in development to whom, is the server's call) the email is marked failed
 * with the reason, and the reason shows as an error toast too. If it could not even be saved, the
 * box stays open with the draft. The text area takes focus when the box appears and when it is
 * restored (a Compose goes to the subject line, and a Forward or Compose with nobody to send to
 * yet to To).
 *
 * What is written is saved as a draft from the first character typed or file added (see
 * useEmailDraft), so it survives a reload: opened again from the thread or the contact's list, the
 * box comes back as it was left (`draft`). The x at the top closes the box and keeps the draft; the
 * bin in the footer throws it away. Files are added with the paperclip or dropped on the box, and
 * listed under the text; each is uploaded at once, and Send waits until they all are.
 */
export function ReplyBox({
  contactUuid,
  contactEmail = null,
  replyingTo,
  mode,
  minimized,
  onMinimize,
  onRestore,
  onSent,
  onClose,
  draft = null,
}: {
  /** The contact the email is saved to. */
  contactUuid: string;
  /** The contact's own address: who a Compose starts out addressed to. */
  contactEmail?: string | null;
  /**
   * The email being answered or forwarded: the newest of the thread that has been sent or
   * received. Null for a Compose, which answers nothing.
   */
  replyingTo: ThreadMessage | null;
  /**
   * Reply starts with the sender in To; Reply all with everyone on the email, To and Cc; Forward
   * with nobody, and the email's text in the box; Compose with the contact, and a subject to write.
   */
  mode: ReplyMode;
  minimized: boolean;
  onMinimize: () => void;
  onRestore: () => void;
  /** Called once the reply is saved and on its way, so the box can close. */
  onSent: () => void;
  /** Closes the box: by its x, which keeps the draft, or once the draft is discarded. */
  onClose: () => void;
  /** The saved draft this box was opened from, as it was left. */
  draft?: SavedDraft | null;
}) {
  const { data: currentUser, isLoading } = useCurrentUser();
  const user = currentUser?.[0];
  const ownAddress = user?.email ?? null;
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  const from = ownAddress
    ? personWithAddress({ name: fullName || null, address: ownAddress })
    : isLoading
      ? "..."
      : "No email address on your account";

  // Who it goes to starts as whoever replyRecipients names (Reply), or replyAllRecipients names, To
  // and Cc (Reply all), or nobody (Forward: the user picks), or the contact (Compose), and follows it (the user's own address
  // is only known once they load) until the user changes a list, which then stays as they left it.
  const defaults = useMemo(() => {
    const lower = (people: { address: string }[]) =>
      people.map((person) => person.address.toLowerCase());
    if (mode === "compose") {
      return { to: contactEmail?.trim() ? [contactEmail.trim().toLowerCase()] : [], cc: [] };
    }
    if (mode === "forward" || !replyingTo) return { to: [], cc: [] };
    if (mode === "replyAll") {
      const everyone = replyAllRecipients(replyingTo, ownAddress);
      return { to: lower(everyone.to), cc: lower(everyone.cc) };
    }
    return { to: lower(replyRecipients(replyingTo, ownAddress)), cc: [] };
  }, [mode, replyingTo, ownAddress, contactEmail]);
  // A draft comes back with its own lists, kept as they were left.
  const [editedTo, setEditedTo] = useState<string[] | null>(draft?.to ?? null);
  const [editedCc, setEditedCc] = useState<string[] | null>(draft?.cc ?? null);
  const recipients = editedTo ?? defaults.to;
  const cc = editedCc ?? defaults.cc;

  // One read of the contacts, for the folded line's names and the editor's suggestions. The folded
  // line names everyone it will be seen by, so Cc is on it too; Bcc is not, being hidden by nature.
  const directory = useContactDirectory();
  const summary = useMemo(
    () => recipientSummary([...recipients, ...cc], namesByAddress(directory)),
    [recipients, cc, directory],
  );

  // Bcc starts empty; each list is edited the same way.
  const [bcc, setBcc] = useState<string[]>(draft?.bcc ?? []);
  const recipientRows = [
    { label: "To", hint: "Add a recipient", recipients, onChange: setEditedTo },
    { label: "Cc", hint: "Add a Cc recipient", recipients: cc, onChange: setEditedCc },
    { label: "Bcc", hint: "Add a Bcc recipient", recipients: bcc, onChange: setBcc },
  ];

  // A forward, or a compose to a contact with no address, opens with the header unfolded, since the
  // first thing to do is to pick who to send it to.
  const [showAddresses, setShowAddresses] = useState(
    (mode === "forward" || mode === "compose") && (draft?.to ?? defaults.to).length === 0,
  );
  const [text, setText] = useState(draft?.text ?? "");
  const textarea = useRef<HTMLTextAreaElement>(null);
  // The text area grows with the text and the area around it scrolls, the signature under it.
  const writing = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = textarea.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [text, minimized]);

  // The sender's signature from their own Gmail, under what they type, as it will be sent; it can
  // be left off this one email. The server reads it again from Gmail when it sends.
  const signature = useEmailSignature();
  const [withSignature, setWithSignature] = useState(draft?.signature ?? true);

  // A Compose has a subject of its own to write; a reply's is made from the email it answers.
  const [subjectText, setSubjectText] = useState(mode === "compose" ? (draft?.subject ?? "") : "");
  const subjectInput = useRef<HTMLInputElement>(null);

  // A forward carries the email it forwards: its "Forwarded message" block and text go into the box
  // once the body is there (it is loaded if it was not yet saved), below room for a note. Added to
  // what has been typed meanwhile, once, and the cursor goes back to the top for the note.
  const forwarded = useForwardedText(replyingTo?.key ?? "", mode === "forward" && !!replyingTo);
  // A draft already has it.
  const prefilled = useRef(draft !== null);
  useEffect(() => {
    if (mode !== "forward" || !replyingTo || forwarded.text === null || prefilled.current) return;
    prefilled.current = true;
    const block = forwardedMessageText({
      from: replyingTo.fromHeader,
      date: replyingTo.date,
      subject: replyingTo.subjectHeader,
      to: replyingTo.toHeader,
      cc: replyingTo.ccHeader,
      body: forwarded.text,
    });
    const wasEmpty = text === "";
    setText(text + block);
    if (wasEmpty) {
      requestAnimationFrame(() => {
        textarea.current?.setSelectionRange(0, 0);
        if (writing.current) writing.current.scrollTop = 0;
      });
    }
  }, [mode, forwarded.text, replyingTo, text]);
  useEffect(() => {
    if (forwarded.error) {
      createErrorToastNoThrow(["Could not load the email to forward", forwarded.error]);
    }
  }, [forwarded.error]);

  // A new email starts a conversation of its own: no subject to follow, nothing to thread under.
  // Anything else follows the email it answers or forwards (a draft, the one it was written to).
  const subject = replyingTo
    ? mode === "forward"
      ? forwardSubject(replyingTo.subjectHeader)
      : replySubject(replyingTo.subjectHeader)
    : subjectText.trim();
  const inReplyTo = draft ? draft.inReplyTo : replyingTo?.messageIdHeader || null;
  const references = draft
    ? draft.references
    : replyingTo
      ? replyReferences({
          messageId: replyingTo.messageIdHeader || null,
          references: replyingTo.referencesHeader || null,
        })
      : null;
  const thread =
    replyingTo?.mailbox && replyingTo.gmailThreadId
      ? { mailbox: replyingTo.mailbox, threadId: replyingTo.gmailThreadId }
      : null;

  // What is saved as the draft, a moment after each change.
  const content = useMemo<DraftContent>(
    () => ({
      mode,
      to: recipients,
      cc,
      bcc,
      subject: mode === "compose" ? subjectText : subject,
      text,
      signature: withSignature,
      inReplyTo,
      references,
    }),
    [mode, recipients, cc, bcc, subjectText, subject, text, withSignature, inReplyTo, references],
  );
  const drafted = useEmailDraft({
    contactUuid,
    sender: ownAddress ? { address: ownAddress, name: fullName || null } : null,
    ownerUuid: user?.id ?? null,
    initialId: draft?.id ?? null,
    content,
  });

  const [sending, setSending] = useState(false);
  const canSend =
    !sending &&
    ownAddress !== null &&
    !drafted.isUploading &&
    !drafted.hasFailedFiles &&
    (text.trim() !== "" || drafted.files.length > 0) &&
    (mode !== "compose" || subjectText.trim() !== "") &&
    recipients.length + cc.length + bcc.length > 0;

  // The reply is saved on this device first, as an email being sent, so it is in the thread the
  // moment Send is pressed and the box can close at once; the server sends it in the background and
  // updates that email, or marks it failed with the reason (see sendPendingEmail). A draft becomes
  // that email: the same row, now being sent.
  const send = async () => {
    if (ownAddress === null) return;
    setSending(true);

    const addSignature = withSignature && signature.html !== null;
    // Shown until the server saves what it sent, which has the signature read afresh.
    const shown = composeEmailBodies(text, addSignature ? signature.html : null);
    const sender = { address: ownAddress, name: fullName || null };
    const attachments = drafted.uploadedIds;
    try {
      const draftId = await drafted.finishForSend();
      let emailMessageUuid: string;
      if (draftId) {
        await sendDraft(
          {
            id: draftId,
            now: new Date().toISOString(),
            contactUuid,
            sender,
            content: { ...content, subject },
          },
          shown,
        );
        emailMessageUuid = draftId;
      } else {
        emailMessageUuid = await createPendingEmail(
          {
            contactUuid,
            sender,
            to: recipients,
            cc,
            subject,
            text,
            inReplyTo,
            references,
          },
          shown,
        );
      }
      onSent();

      // Not awaited: the box is gone by now. The email itself shows how it went; the toast makes
      // sure the reason is seen too. A draft's rows (and its files') are on the server already or
      // nearly: the server waits a few seconds for them, and for longer this waits first.
      void (async () => {
        if (draftId) {
          await waitForEmptyUploadQueue({
            pending: async () => (await powerSyncDb.getUploadQueueStats()).count,
            sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          });
        }
        const result = await sendPendingEmail({
          emailMessageUuid,
          to: recipients,
          cc,
          bcc,
          subject,
          text,
          inReplyTo,
          references,
          thread,
          signature: addSignature,
          attachments,
        });
        if (!result.ok) createErrorToastNoThrow([result.message]);
      })();
    } catch (error: any) {
      // Nothing was saved or sent, so the draft stays for another try.
      createErrorToastNoThrow([error?.message ?? "Could not send the reply."]);
      setSending(false);
    }
  };

  const discard = async () => {
    try {
      await drafted.discard();
      onClose();
    } catch (error: any) {
      createErrorToastNoThrow(["Could not discard the draft", error?.message ?? ""]);
    }
  };

  // Files: picked with the paperclip, or dropped anywhere on the box.
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const carriesFiles = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");

  // On appearing, and again on being restored from minimized: the text area, or the subject line of
  // a compose. A forward or compose with nobody to send it to yet puts the cursor in To instead
  // (see autoFocus below).
  const needsRecipient = (mode === "forward" || mode === "compose") && recipients.length === 0;
  useEffect(() => {
    if (minimized || needsRecipient) return;
    (mode === "compose" ? subjectInput : textarea).current?.focus();
    // Only when appearing or restored, not each time the first recipient is picked.
  }, [minimized]);

  if (minimized) {
    return (
      <button
        type="button"
        onClick={onRestore}
        aria-label="Restore the reply"
        title="Restore"
        className="flex w-full cursor-pointer items-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-left text-sm shadow-lg transition-colors hover:bg-gray-50"
      >
        <span className="min-w-0 flex-1 truncate text-gray-800">
          {minimizedLabel(mode, summary)}
        </span>
        <Maximize2 className="size-3.5 shrink-0 text-gray-500" />
      </button>
    );
  }

  return (
    // A card floating over the page, so it brings its own background and shadow; the page places
    // and sizes it (see EmailView).
    <div
      className="relative flex h-full flex-col rounded border border-gray-300 bg-white shadow-lg focus-within:shadow-xl"
      // Files dragged over the box: the overlay says where to drop them. Enter and leave fire for
      // every child, so a count says when the drag has really left the box.
      onDragEnter={(event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (carriesFiles(event)) event.preventDefault();
      }}
      onDragLeave={(event) => {
        if (!carriesFiles(event)) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        void drafted.addFiles(Array.from(event.dataTransfer.files));
      }}
    >
      {dragging && (
        // It covers the whole box and takes the drag itself: the signature is an iframe, a page of
        // its own, so a drag over it would otherwise go to that page and the box would think it left.
        <div className="absolute inset-0 z-30 flex items-center justify-center rounded border-2 border-dashed border-blue-400 bg-blue-50/90 text-base font-medium text-blue-700">
          Drop files here
        </div>
      )}
      {/*
        The box is as tall as the page makes it (h-full), whatever the header holds: the text area
        takes what is left and scrolls when the text is longer. A recipient's suggestions drop down
        over the text area, inside the box, so the box is never cut off by the bottom of the screen.
        ReplyRecipients caps their height (max-h-52) to fit in what is left under the open header.
      */}
      <div className="relative shrink-0 border-b border-gray-200">
        <button
          type="button"
          // The header only opens. Once open, clicking in the text area is what folds it.
          onClick={() => setShowAddresses(true)}
          aria-expanded={showAddresses}
          // px-4 is the same side padding as the To, Cc and Bcc rows below, so the lines start
          // together. The pr-8 inside keeps the text clear of the minimize button at the top right.
          className={`block w-full rounded-t px-4 py-2 text-left text-sm transition-colors ${
            showAddresses ? "cursor-default" : "cursor-pointer hover:bg-gray-50"
          }`}
        >
          {showAddresses ? (
            <span className="block pr-14">
              <Line label="From">{from}</Line>
            </span>
          ) : (
            <span className="block truncate pr-14 text-gray-800">
              {summary || <span className="text-gray-400">No recipients</span>}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onMinimize}
          aria-label="Minimize the reply"
          title="Minimize"
          className="absolute right-9 top-1.5 inline-flex size-6 cursor-pointer items-center justify-center rounded text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
        >
          <Minus className="size-4" />
        </button>
        <AppTooltip content="Close (the draft is kept)">
          <button
            type="button"
            onClick={() => {
              void drafted.flush();
              onClose();
            }}
            aria-label="Close the box and keep the draft"
            className="absolute right-2 top-1.5 inline-flex size-6 cursor-pointer items-center justify-center rounded text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
          >
            <X className="size-4" />
          </button>
        </AppTooltip>
        {showAddresses &&
          recipientRows.map((row) => (
            <div key={row.label} className="flex gap-3 px-4 pb-2 text-sm">
              <span className="w-8 shrink-0 leading-[26px] text-gray-400">{row.label}</span>
              <ReplyRecipients
                label={row.hint}
                directory={directory}
                recipients={row.recipients}
                onChange={row.onChange}
                autoFocus={needsRecipient && row.label === "To"}
              />
            </div>
          ))}
      </div>
      {mode === "compose" && (
        <input
          ref={subjectInput}
          value={subjectText}
          onChange={(event) => setSubjectText(event.target.value)}
          // Going to type folds the header back to the one line.
          onFocus={() => setShowAddresses(false)}
          aria-label="Subject"
          placeholder="Subject"
          maxLength={500}
          className="block w-full shrink-0 border-b border-gray-200 px-4 py-2 text-sm font-medium text-gray-900 outline-none placeholder:font-normal placeholder:text-gray-400"
        />
      )}
      <div
        ref={writing}
        // A click below the text, in the empty part, is a click in the text.
        onClick={(event) => {
          if (event.target === event.currentTarget) textarea.current?.focus();
        }}
        className="min-h-0 flex-1 cursor-text overflow-y-auto"
      >
        <textarea
          ref={textarea}
          value={text}
          onChange={(event) => setText(event.target.value)}
          // Going to type folds the header back to the one line.
          onFocus={() => setShowAddresses(false)}
          aria-label={mode === "compose" ? "Message" : "Reply"}
          placeholder={mode === "compose" ? "Write your email..." : "Write your reply..."}
          rows={4}
          className="block min-h-24 w-full resize-none overflow-hidden p-4 text-sm text-gray-900 outline-none placeholder:text-gray-400"
        />
        {signature.html !== null &&
          (withSignature ? (
            <div className="group relative cursor-default px-4 pb-4" aria-label="Your signature">
              <div className="text-sm text-gray-500">--</div>
              {/* The email frame, as the email shows it; its own 12px margin is taken back here. */}
              <EmailHtmlFrame
                title="Your signature"
                html={signature.html}
                source={{ mailbox: "", googleId: "" }}
                attachments={[]}
                minHeight={40}
                inset="-mx-3 -mt-3"
              />
              <AppTooltip content="Leave the signature off this email">
                <button
                  type="button"
                  onClick={() => setWithSignature(false)}
                  aria-label="Remove the signature"
                  className="absolute right-3 top-0 inline-flex size-6 cursor-pointer items-center justify-center rounded text-gray-400 opacity-0 transition-opacity hover:bg-gray-100 hover:text-gray-900 focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <X className="size-4" />
                </button>
              </AppTooltip>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setWithSignature(true)}
              className="mx-4 mb-4 cursor-pointer text-xs text-gray-500 underline-offset-2 hover:text-gray-900 hover:underline"
            >
              Add signature
            </button>
          ))}
        {drafted.files.length > 0 && (
          <ul className="space-y-1.5 px-4 pb-4" aria-label="Attached files">
            {drafted.files.map((file) => (
              <AttachedFile
                key={file.id}
                file={file}
                onRemove={() => drafted.removeFile(file.id)}
              />
            ))}
          </ul>
        )}
      </div>
      {/* The text area scrolls on its own, so this stays at the bottom of the box in view. */}
      <div className="flex shrink-0 items-center gap-3 border-t border-gray-200 px-4 py-3">
        {/* bg-darkBlue is the brand's dark blue (see globals.css); px-8 is 32px each side. */}
        <Button
          type="button"
          onClick={() => void send()}
          disabled={!canSend}
          className="rounded-full bg-darkBlue px-8 hover:bg-darkBlue/90"
        >
          {sending ? "Sending..." : drafted.isUploading ? "Uploading..." : "Send"}
        </Button>
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            const picked = Array.from(event.target.files ?? []);
            event.target.value = "";
            void drafted.addFiles(picked);
          }}
        />
        <AppTooltip content="Attach files">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            aria-label="Attach files"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
          >
            <Paperclip className="size-4" />
          </button>
        </AppTooltip>
        <span className="text-xs text-gray-400">
          {drafted.saveState === "saving"
            ? "Saving..."
            : drafted.saveState === "saved"
              ? "Draft saved"
              : drafted.saveState === "failed"
                ? "Could not save the draft"
                : ""}
        </span>
        <AppTooltip content="Discard the draft">
          <button
            type="button"
            onClick={() => void discard()}
            aria-label="Discard the draft"
            className="ml-auto inline-flex size-8 cursor-pointer items-center justify-center rounded text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
          >
            <Trash2 className="size-4" />
          </button>
        </AppTooltip>
      </div>
    </div>
  );
}

/** A file under the text: its name and size, a spinner while it uploads, and an x to remove it. */
function AttachedFile({ file, onRemove }: { file: BoxFile; onRemove: () => void }) {
  return (
    <li
      className={`flex max-w-md items-center gap-2 rounded border px-2.5 py-1.5 text-sm ${
        file.state === "failed" ? "border-red-200 bg-red-50" : "border-gray-200 bg-gray-50"
      }`}
    >
      <span className="min-w-0 flex-1 truncate font-medium text-blue-700">{file.fileName}</span>
      <span className="shrink-0 text-xs text-gray-500">
        {file.state === "failed" ? "Failed" : `(${formatFileSize(file.sizeBytes)})`}
      </span>
      {file.state === "uploading" && (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-gray-400" aria-label="Uploading" />
      )}
      <AppTooltip content={file.state === "failed" ? (file.error ?? "Remove") : "Remove"}>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${file.fileName}`}
          className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-gray-500 hover:bg-gray-200 hover:text-gray-900"
        >
          <X className="size-3.5" />
        </button>
      </AppTooltip>
    </li>
  );
}
