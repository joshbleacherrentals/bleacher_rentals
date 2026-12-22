"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Lottie from "lottie-react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useClerkSupabaseClient } from "@/utils/supabase/useClerkSupabaseClient";
import { useContacts } from "@/features/companiesContacts/hooks/useContacts";
import type { ContactSuggestion } from "@/components/EmailChipInput";
import {
  buildSendQuoteInput,
  checkSendLimits,
  fetchSendPreview,
  formatRecipientsLine,
  postSendQuote,
  type AddedFileInput,
  type RecipientFields,
  type SendKind,
  type SendPreview,
  type SendQuoteInput,
} from "../../utils/sendQuote";
import { sendKindCopy } from "./sendKindCopy";
import {
  fileRefusal,
  removeUnrecordedEventFileObjects,
  uploadEventFileObject,
} from "../../utils/eventFileUpload";
import {
  canDismiss,
  canSend,
  discardUploads,
  ignoreDialogEscape,
  runSend,
  type AddedFile,
  type PendingFile,
  type SendPhase,
} from "./sendQuoteFlow";
import {
  attachmentRows,
  attachmentSizes,
  hasEmailEdits,
  openingRecipients,
} from "./sendDialogModel";
import { SendQuoteReviewForm } from "./SendQuoteReviewForm";
import { TemplateOfficePicker } from "./TemplateOfficePicker";
import { EditableEmailPreview } from "./EditableEmailPreview";
import { hasEditableRegion, removeEditableMarkers } from "./editableEmail";
import successAnimation from "../../../../../public/animations/Success.json";

export type SendQuoteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Must already be saved: the PDF and email preview are built from the stored quote. */
  eventId: string;
  recipientEmails: string[];
  /** Create flow: runs just before the email, e.g. to mark the quote Quoted. */
  onBeforeSend?: () => Promise<void>;
  /** Runs after the email is confirmed sent, with the final To, Cc and Bcc — logs it and does any
   *  page cleanup. */
  onSent: (sent: SendQuoteInput, addedFiles: AddedFile[]) => Promise<void> | void;
  /** Runs when the person closes the dialog after a confirmed send. */
  onDone?: () => void;
  /** `quote` (default): Send to Client with the quote PDF. `rejection`: the "Quote lost" email,
   *  offered after marking the quote Lost, with no PDF. */
  kind?: SendKind;
};

export function SendQuoteDialog({
  open,
  onOpenChange,
  eventId,
  recipientEmails,
  onBeforeSend,
  onSent,
  onDone,
  kind = "quote",
}: SendQuoteDialogProps) {
  const copy = sendKindCopy(kind);
  const [phase, setPhase] = useState<SendPhase>("review");
  const [preview, setPreview] = useState<SendPreview | null>(null);
  // Counts the previews loaded, so the editable frame starts over from each new one.
  const [previewSeq, setPreviewSeq] = useState(0);
  const [error, setError] = useState("");
  const [mobileView, setMobileView] = useState(false);
  // The recipients of this opening. Taken from the live `recipientEmails` when the dialog opens and
  // then frozen (see openingRecipients), so a contact sync cannot reset a send in flight.
  const [recipients, setRecipients] = useState<string[]>(recipientEmails);
  const [fields, setFields] = useState<RecipientFields>({
    to: recipientEmails,
    cc: [],
    bcc: [],
  });
  const [subject, setSubject] = useState("");
  const [removedKeys, setRemovedKeys] = useState<ReadonlySet<string>>(new Set());
  const [added, setAdded] = useState<PendingFile[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [sentInput, setSentInput] = useState<SendQuoteInput | null>(null);
  // pending-file id -> what was uploaded to storage (no EventFiles row yet, D14). Kept across
  // attempts so "Try again" never uploads twice; emptied after a successful send (the server has
  // recorded the files) and deleted from storage when the send did not go out.
  const uploaded = useRef(new Map<string, AddedFileInput>());
  const phaseRef = useRef<SendPhase>("review");
  phaseRef.current = phase;
  const subjectInitialised = useRef(false);
  // The message body as the person edited it in the preview (D15); null while it is untouched, so
  // the template's body is sent as it is. A ref: it changes on every keystroke and nothing on the
  // screen depends on it.
  const editedHtml = useRef<string | null>(null);
  const recipientKey = recipients.join(",");
  // "Template from" (a rejection of a quote with no sales office). `pendingOffice` waits for a yes
  // because picking it would replace what the person typed.
  const [pendingOffice, setPendingOffice] = useState<string | null>(null);
  const [switchingOffice, setSwitchingOffice] = useState(false);
  const [officeError, setOfficeError] = useState<string | null>(null);
  // Goes up with each preview asked for and each opening or closing, so a late answer is dropped.
  const officeRequest = useRef(0);

  const supabase = useClerkSupabaseClient();
  const supabaseRef = useRef(supabase);
  supabaseRef.current = supabase;
  const removeObjects = (files: { id: string; storagePath: string }[]) =>
    removeUnrecordedEventFileObjects(supabaseRef.current, files);
  const { contacts } = useContacts();
  const suggestions = useMemo<ContactSuggestion[]>(
    () =>
      contacts
        .filter((c) => !!c.email)
        .map((c) => ({
          id: c.id,
          name: [c.firstName, c.lastName].filter(Boolean).join(" "),
          email: c.email as string,
        })),
    [contacts],
  );

  // Reset for a new opening while rendering, not in an effect: an effect would let the first frame
  // of a reopen show the previous "sent" state.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPhase("review");
      setError("");
      setPreview(null);
      setMobileView(false);
      setRecipients(recipientEmails);
      setFields({ to: recipientEmails, cc: [], bcc: [] });
      setSubject("");
      setRemovedKeys(new Set());
      setAdded([]);
      setFileError(null);
      setSentInput(null);
      setPendingOffice(null);
      setSwitchingOffice(false);
      setOfficeError(null);
    }
  }
  // An opening that started with no contacts yet picks them up once, before anything is done.
  const adopted = open ? openingRecipients(recipients, recipientEmails, phase) : recipients;
  if (adopted !== recipients) {
    setRecipients(adopted);
    setFields((f) => (f.to.length ? f : { ...f, to: adopted }));
  }

  useEffect(() => {
    if (!open) return;
    subjectInitialised.current = false;
    editedHtml.current = null;
    const mine = new Map<string, AddedFileInput>();
    uploaded.current = mine;
    // Closing, switching quote or unmounting without a successful send: the files uploaded for it
    // must not stay in storage. Not mid-send: the request may be about to record them.
    return () => {
      officeRequest.current++;
      if (phaseRef.current !== "sending") void discardUploads(mine, removeObjects);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, eventId]);

  useEffect(() => {
    if (!open || recipients.length === 0) return;
    let cancelled = false;
    void fetchSendPreview(eventId, recipients, kind).then((p) => {
      if (cancelled) return;
      editedHtml.current = null; // an edit belongs to the preview it was made in
      setPreview(p);
      setPreviewSeq((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, eventId, recipientKey, kind]);

  // The subject starts as the template's. Set once per opening, so clearing it stays cleared (D8).
  useEffect(() => {
    if (preview?.ok && !subjectInitialised.current) {
      subjectInitialised.current = true;
      setSubject(preview.subject);
    }
  }, [preview]);

  // Loads another office's template into the preview. The one on screen stays the chosen one until
  // the new one has arrived, so a failure loses nothing.
  const loadOfficeTemplate = async (officeId: string) => {
    const request = ++officeRequest.current;
    setPendingOffice(null);
    setOfficeError(null);
    setSwitchingOffice(true);
    const next = await fetchSendPreview(eventId, recipients, kind, officeId);
    if (request !== officeRequest.current) return;
    setSwitchingOffice(false);
    if (!next.ok) {
      setOfficeError(`Could not load that office's email: ${next.reason}`);
      return;
    }
    editedHtml.current = null;
    setRemovedKeys(new Set());
    setSubject(next.subject);
    setPreview(next);
    setPreviewSeq((n) => n + 1);
  };

  const pickOffice = (officeId: string) => {
    if (!preview?.ok) return;
    setOfficeError(null);
    if (officeId === preview.templateOffices?.selectedId) setPendingOffice(null);
    else if (hasEmailEdits({ subject, editedHtml: editedHtml.current, preview }))
      setPendingOffice(officeId);
    else void loadOfficeTemplate(officeId);
  };

  const rows = useMemo(
    () => (preview?.ok ? attachmentRows(preview.attachments, removedKeys, added) : []),
    [preview, removedKeys, added],
  );
  const limits = checkSendLimits({ ...fields, attachmentSizes: attachmentSizes(rows) });

  const addFiles = (files: File[]) => {
    const accepted: PendingFile[] = [];
    let refusal: string | null = null;
    for (const file of files) {
      const why = fileRefusal(file);
      if (why) refusal = `${file.name}: ${why.title}. ${why.detail}.`;
      else accepted.push({ id: crypto.randomUUID(), file });
    }
    setFileError(refusal);
    if (accepted.length) setAdded((prev) => [...prev, ...accepted]);
  };

  const removeAttachment = (key: string) => {
    if (added.some((p) => p.id === key)) {
      setAdded((prev) => prev.filter((p) => p.id !== key));
      // Already uploaded by a failed attempt: it is not going to be sent, so delete it.
      void discardUploads(uploaded.current, removeObjects, [key]);
    } else setRemovedKeys((prev) => new Set(prev).add(key));
    setFileError(null);
  };

  const close = () => {
    if (!canDismiss(phase)) return;
    // onDone first: the parent may still need what it clears when it handles onOpenChange.
    if (phase === "sent") onDone?.();
    else void discardUploads(uploaded.current, removeObjects);
    onOpenChange(false);
  };

  const send = async () => {
    if (!preview?.ok) return;
    setPhase("sending");
    const result = await runSend({
      eventId,
      buildInput: (addedFiles) =>
        buildSendQuoteInput({
          ...fields,
          subject,
          attachments: rows.filter((r) => !r.pending),
          previewAttachmentKeys: preview.attachments.map((a) => a.key),
          addedFiles,
          // The editing markers are for the preview only: the customer's email carries neither.
          htmlBody: editedHtml.current && removeEditableMarkers(editedHtml.current),
        }),
      pendingFiles: added,
      uploaded: uploaded.current,
      upload: (file) => uploadEventFileObject({ supabase, eventId, file }),
      onBeforeSend,
      post: (id, input) =>
        // The office on screen, so what goes out is what was previewed.
        postSendQuote(id, input, kind, preview.templateOffices?.selectedId),
      onSent: (input, addedFiles) => {
        setSentInput(input);
        return onSent(input, addedFiles);
      },
    });
    if (result.ok) {
      uploaded.current.clear(); // recorded in Files by the server: nothing to clean up
      setPhase("sent");
    } else if (result.stage === "upload") {
      // Nothing was sent: back to the form with everything as it was, so the person can remove the
      // failing file or press Send again. Files already uploaded are not uploaded twice.
      setFileError(result.message);
      setPhase("review");
    } else {
      setError(result.message);
      setPhase("error");
    }
  };

  const sendable = canSend({
    recipients: fields.to,
    preview,
    withinLimits: limits.ok,
    choosingTemplate: switchingOffice || pendingOffice !== null,
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent
        className="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-4 rounded-none border-0 sm:max-w-none"
        onEscapeKeyDown={(e) =>
          ignoreDialogEscape(phase, document.activeElement) && e.preventDefault()
        }
      >
        {phase === "review" && (
          <div className="grid min-h-0 flex-1 gap-6 md:grid-cols-[25%_1fr]">
            {preview?.ok ? (
              <SendQuoteReviewForm
                from={preview.from}
                fields={fields}
                onFieldsChange={setFields}
                suggestions={suggestions}
                subject={subject}
                onSubjectChange={setSubject}
                attachments={rows}
                onRemoveAttachment={removeAttachment}
                onAddFiles={addFiles}
                fileError={fileError}
                limitMessage={limits.ok ? null : limits.message}
                mobileView={mobileView}
                onMobileViewChange={setMobileView}
                sendable={sendable}
                onSend={send}
                onCancel={close}
                title={copy.title}
                description={copy.description}
                cancelLabel={copy.cancelLabel}
                templateOffice={
                  preview.templateOffices && (
                    <TemplateOfficePicker
                      choice={preview.templateOffices}
                      pendingId={pendingOffice}
                      loading={switchingOffice}
                      error={officeError}
                      onPick={pickOffice}
                      onConfirm={() => pendingOffice && void loadOfficeTemplate(pendingOffice)}
                      onKeep={() => setPendingOffice(null)}
                    />
                  )
                }
              />
            ) : (
              <div className="flex min-h-0 min-w-0 flex-col gap-4">
                <DialogHeader>
                  <DialogTitle>{copy.title}</DialogTitle>
                  <DialogDescription>Nothing is sent until you press Send.</DialogDescription>
                </DialogHeader>
                <div className="mt-auto flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={close}
                    className="flex-1 cursor-pointer rounded-sm border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
                  >
                    {copy.cancelLabel}
                  </button>
                  <button
                    type="button"
                    disabled
                    className="flex-1 cursor-not-allowed rounded-sm bg-darkBlue px-4 py-2 text-sm font-semibold text-white opacity-50"
                  >
                    Send
                  </button>
                </div>
              </div>
            )}

            <div className="flex min-h-[24rem] min-w-0 flex-col">
              {recipients.length === 0 ? (
                <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
                  No contact email found. Add a contact with an email address before sending.
                </p>
              ) : !preview || switchingOffice ? (
                <div className="flex items-center gap-2 py-10 text-sm text-gray-500">
                  <Loader2 className="h-5 w-5 animate-spin" /> Loading preview…
                </div>
              ) : !preview.ok ? (
                <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
                  {copy.notReady}: {preview.reason}
                </p>
              ) : (
                <>
                  <p className="mb-2 text-xs text-gray-500">
                    {hasEditableRegion(editedHtml.current ?? preview.htmlBody)
                      ? "Click in the message text to edit it. The rest of the email is fixed. Changes apply to this email only."
                      : "The text of this email cannot be edited: its template has no editable part."}
                  </p>
                  <EditableEmailPreview
                    key={previewSeq}
                    html={editedHtml.current ?? preview.htmlBody}
                    mobileView={mobileView}
                    onEdit={(html) => (editedHtml.current = html)}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {phase === "sending" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <DialogTitle className="sr-only">{copy.sending}</DialogTitle>
            <Loader2 className="h-10 w-10 animate-spin text-gray-400" />
            <p className="text-sm text-gray-500">{copy.sending}</p>
          </div>
        )}

        {phase === "sent" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <Lottie
              animationData={successAnimation}
              loop={false}
              style={{ width: 220, height: 220 }}
            />
            <DialogTitle className="text-base font-semibold">{copy.sent}</DialogTitle>
            <DialogDescription>Sent. {formatRecipientsLine(sentInput ?? fields)}</DialogDescription>
            <button
              type="button"
              onClick={close}
              className="mt-3 cursor-pointer rounded-sm bg-darkBlue px-6 py-2 text-sm text-white hover:bg-lightBlue"
            >
              Done
            </button>
          </div>
        )}

        {phase === "error" && (
          <>
            <DialogHeader>
              <DialogTitle>{copy.failed}</DialogTitle>
              <DialogDescription role="alert">{error}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <button
                type="button"
                data-testid="send-error-close"
                onClick={close}
                className="cursor-pointer rounded-sm border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={send}
                className="cursor-pointer rounded-sm bg-darkBlue px-4 py-2 text-sm font-semibold text-white hover:bg-lightBlue"
              >
                Try again
              </button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
