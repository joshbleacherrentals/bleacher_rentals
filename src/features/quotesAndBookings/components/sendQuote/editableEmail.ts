/**
 * The message body of the send dialog can be edited right in the preview (spec D15), but only in
 * the part of the template marked `data-editable`. Everything outside it is fixed. Inside it, a
 * tag with the class `untouchable` is fixed again. A template with no marker cannot be edited.
 *
 * The preview is an iframe whose marked parts are switched to `contenteditable`; this turns the
 * edited iframe document back into the HTML that is sent, keeping its shape so the email looks the
 * same as the preview, with no margin added.
 */

/** The parts of a browser `Document` the serializer reads, so it can be tested without a DOM. */
export type EditedDocument = {
  head: { innerHTML: string };
  body: { innerHTML: string };
  documentElement: { outerHTML: string };
};

/** True when the HTML carries its own html, head or body tag (not <header>, which is a section). */
export function isFullDocument(html: string): boolean {
  return /<(?:html|head|body)[\s>/]/i.test(html);
}

/**
 * The HTML to send for an edited preview.
 *
 * The office templates are fragments (no html/head/body). The browser wraps a fragment in those
 * tags to show it, so sending the whole document would add a body, and with it a default margin
 * around the email in some mail apps. A fragment therefore goes back as a fragment: the styles the
 * browser moved into the head (a leading <style>) followed by the body's content. A template that
 * was a full document goes back as a full document.
 */
export function serializeEditedEmail(original: string, edited: EditedDocument): string {
  if (!isFullDocument(original)) {
    return removeAttributes(edited.head.innerHTML + edited.body.innerHTML, ["contenteditable"]);
  }
  const html = removeAttributes(edited.documentElement.outerHTML, ["contenteditable"]);
  return /^\s*<!doctype/i.test(original) ? `<!DOCTYPE html>\n${html}` : html;
}

/** True when a tag carries the `data-editable` marker: the only part of the email that can be edited. */
export function hasEditableRegion(html: string): boolean {
  return /<[a-z][^>]*?\sdata-editable(?=[\s=>/])/i.test(html);
}

/** The html with the editing markers taken off every tag: what the customer's email carries. */
export function removeEditableMarkers(html: string): string {
  return removeAttributes(html, ["data-editable", "contenteditable"]);
}

/** Removes the named attributes from every tag (not from text), in any case, with or without a value. */
function removeAttributes(html: string, names: string[]): string {
  const attribute = new RegExp(
    `\\s(?:${names.join("|")})(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>"']+))?(?=[\\s>/])`,
    "gi",
  );
  return html.replace(/<[a-zA-Z][^>]*>/g, (tag) => tag.replace(attribute, ""));
}
