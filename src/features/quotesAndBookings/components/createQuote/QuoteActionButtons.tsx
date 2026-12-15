"use client";

import { type TaxSaveBlock, taxBlockMessage } from "../../utils/taxSaveGate";

type Props = {
  saving: boolean;
  /** Why saving must wait for the tax; null when it may go ahead. */
  taxBlock: TaxSaveBlock;
  canSendDirectly: boolean;
  onCancel: () => void;
  onSave: () => void;
  onPreviewPdf: () => void;
  onSendQuote: () => void;
};

const OUTLINE_BUTTON =
  "px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-sm hover:bg-gray-50 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

/**
 * The bottom bar of the quote form. Every button that writes the quote (Save, Preview PDF and
 * Send Quote all save it first) is off while the tax is not known; Cancel is never off.
 */
export function QuoteActionButtons({
  saving,
  taxBlock,
  canSendDirectly,
  onCancel,
  onSave,
  onPreviewPdf,
  onSendQuote,
}: Props) {
  const blocked = taxBlock !== null;
  const hint = taxBlockMessage(taxBlock);

  return (
    <div className="flex items-center justify-between pt-6 pb-4 mt-8 border-t border-gray-200">
      <button
        onClick={onCancel}
        className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-sm hover:bg-gray-50 transition cursor-pointer"
      >
        Cancel
      </button>
      <div className="flex items-center gap-3">
        {hint && (
          <span
            data-testid="tax-save-hint"
            role="status"
            className={`text-xs ${taxBlock === "loading" ? "text-gray-500" : "text-red-700"}`}
          >
            {hint}
          </span>
        )}
        <button onClick={onSave} disabled={saving || blocked} className={OUTLINE_BUTTON}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button onClick={onPreviewPdf} disabled={saving || blocked} className={OUTLINE_BUTTON}>
          Preview PDF
        </button>
        {canSendDirectly && (
          <button
            onClick={onSendQuote}
            disabled={saving || blocked}
            className="px-4 py-2 text-sm font-semibold text-white bg-darkBlue rounded-sm shadow-md hover:bg-lightBlue transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Send Quote →"}
          </button>
        )}
      </div>
    </div>
  );
}
