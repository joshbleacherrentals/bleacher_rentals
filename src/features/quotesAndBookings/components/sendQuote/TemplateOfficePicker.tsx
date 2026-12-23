import type { TemplateOfficeChoice } from "../../utils/sendQuote";

export type TemplateOfficePickerProps = {
  choice: TemplateOfficeChoice;
  /** Picked, but it would replace the person's changes, so it waits for a yes. */
  pendingId: string | null;
  loading: boolean;
  error: string | null;
  onPick: (officeId: string) => void;
  onConfirm: () => void;
  onKeep: () => void;
};

/**
 * Which office's "Quote lost" template to send, shown only when the quote has no sales office.
 * It chooses the text of this email; it does not give the quote an office.
 */
export function TemplateOfficePicker(props: TemplateOfficePickerProps) {
  const { choice, pendingId } = props;
  return (
    <div>
      <label
        htmlFor="send-template-office"
        className="mb-1 block text-xs font-semibold text-gray-500"
      >
        Template from
      </label>
      <select
        id="send-template-office"
        value={pendingId ?? choice.selectedId}
        disabled={props.loading}
        onChange={(e) => props.onPick(e.target.value)}
        className="w-full cursor-pointer rounded border border-gray-300 bg-white px-2 py-1.5 text-sm focus:border-lightBlue focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        {choice.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      {pendingId && (
        <div role="alert" className="mt-2 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p>Replace your changes to the subject and message with this office&apos;s template?</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={props.onConfirm}
              className="cursor-pointer rounded-sm bg-darkBlue px-3 py-1 text-xs font-semibold text-white hover:bg-lightBlue"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={props.onKeep}
              className="cursor-pointer rounded-sm border border-gray-300 bg-white px-3 py-1 text-xs hover:bg-gray-50"
            >
              Keep my changes
            </button>
          </div>
        </div>
      )}
      {props.error && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {props.error}
        </p>
      )}
    </div>
  );
}
