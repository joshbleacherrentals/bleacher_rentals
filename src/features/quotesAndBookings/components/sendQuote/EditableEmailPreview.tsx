"use client";

import { useRef, useState, type SyntheticEvent } from "react";
import { serializeEditedEmail } from "./editableEmail";

export type EditableEmailPreviewProps = {
  /** The email as it is when the preview opens: the template's, or the person's edit on a remount. */
  html: string;
  mobileView: boolean;
  /** Called with the whole edited message body after each change. */
  onEdit: (html: string) => void;
};

/**
 * The email preview, where the person can edit the part of the template marked `data-editable`
 * (spec D15). The rest of the email, and any `untouchable` tag inside the marked part, is fixed. A
 * template with no marker cannot be edited at all.
 *
 * It is the same iframe the person already saw, with `contenteditable` switched on for the marked
 * parts once it has loaded, so nothing about its layout changes: what is on screen is what is sent.
 * `allow-same-origin` lets this page reach into the frame; scripts stay off (no `allow-scripts`),
 * so the template's own HTML cannot run anything.
 *
 * The frame is loaded from `html` once, when it mounts. The edits live in the frame, and the
 * parent keeps the latest serialized copy, so a change of `html` later does not reload the frame
 * and throw the typing away. Give it a new `key` to start over from another message.
 */
export function EditableEmailPreview({ html, mobileView, onEdit }: EditableEmailPreviewProps) {
  const [initial] = useState(html);
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;

  const makeEditable = (e: SyntheticEvent<HTMLIFrameElement>) => {
    const doc = e.currentTarget.contentDocument;
    if (!doc) return;
    doc.querySelectorAll<HTMLElement>("[data-editable]").forEach((el) => {
      el.contentEditable = "true";
    });
    doc.querySelectorAll<HTMLElement>("[data-editable] .untouchable").forEach((el) => {
      el.contentEditable = "false";
    });
    doc.addEventListener("input", () => onEditRef.current(serializeEditedEmail(initial, doc)));
    // Pasted text arrives as plain text: copied web or Word content would bring its own fonts,
    // widths and margins into the email and move the layout.
    doc.addEventListener("paste", (event) => {
      event.preventDefault();
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (text) doc.execCommand("insertText", false, text);
    });
    // A link in the preview must not take the frame to another page.
    doc.addEventListener("click", (event) => {
      if ((event.target as Element | null)?.closest("a")) event.preventDefault();
    });
  };

  return (
    <iframe
      title="Email preview"
      sandbox="allow-same-origin"
      srcDoc={initial}
      onLoad={makeEditable}
      style={{ width: mobileView ? 375 : "100%", maxWidth: "100%" }}
      className="mx-auto block min-h-0 flex-1 rounded border border-gray-200 bg-white"
    />
  );
}
