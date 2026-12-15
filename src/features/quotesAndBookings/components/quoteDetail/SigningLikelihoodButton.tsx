"use client";

import { useState, type FormEvent } from "react";
import { Percent } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { changeSigningLikelihood } from "../../db/changeSigningLikelihood";
import {
  SIGNING_LIKELIHOOD_ERROR,
  formatSigningLikelihood,
  parseSigningLikelihood,
} from "../../utils/signingLikelihood";

/**
 * Saves what was typed in the popover, or clears the value when `text` is null. A refused entry
 * (anything but a whole number from 0 to 100) writes nothing and comes back with the message; a
 * failed write shows only an error toast. Returns whether the window may close.
 */
export async function saveSigningLikelihood(params: {
  eventId: string;
  from: number | null;
  text: string | null;
}): Promise<{ status: "saved" } | { status: "invalid"; message: string } | { status: "error" }> {
  let to: number | null = null;
  if (params.text !== null) {
    const parsed = parseSigningLikelihood(params.text);
    if (!parsed.ok) return { status: "invalid", message: SIGNING_LIKELIHOOD_ERROR };
    to = parsed.value;
  }
  try {
    await changeSigningLikelihood({ eventId: params.eventId, from: params.from, to });
    return { status: "saved" };
  } catch (error) {
    createErrorToastNoThrow([
      (error as Error).message || "Could not change the signing likelihood.",
    ]);
    return { status: "error" };
  }
}

const LABEL = "Signing likelihood";

/**
 * The signing likelihood of a quote, in the Contract tab's action row: `Signing likelihood: 40%`,
 * and a dash when none is set. For someone who may edit it is a bordered button (the look of the
 * Booked button) that opens a small window with a number field, Save and Clear; for anyone else it
 * is plain text. The page decides who may edit and for which statuses it draws it at all
 * (docs/specs/signing-likelihood.md).
 */
export function SigningLikelihoodButton({
  eventId,
  value,
  canEdit,
}: {
  eventId: string;
  /** `Events.signing_likelihood`, as stored. */
  value: number | null;
  canEdit: boolean;
}) {
  const caption = `${LABEL}: ${formatSigningLikelihood(value)}`;

  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!canEdit) {
    return <span className="text-sm font-medium text-gray-700">{caption}</span>;
  }

  const valid = parseSigningLikelihood(text).ok;

  const onOpenChange = (next: boolean) => {
    // Open on the stored value, not on what was left in the field the last time.
    if (next) {
      setText(value == null ? "" : String(value));
      setTouched(false);
    }
    setOpen(next);
  };

  const run = async (entered: string | null) => {
    if (saving) return;
    setSaving(true);
    const result = await saveSigningLikelihood({ eventId, from: value, text: entered });
    setSaving(false);
    if (result.status === "saved") setOpen(false);
    else if (result.status === "invalid") setTouched(true);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(text);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={saving}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 border border-gray-300 rounded-sm hover:bg-gray-50 transition cursor-pointer disabled:opacity-50"
        >
          <Percent className="w-4 h-4" aria-hidden />
          {caption}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Change the signing likelihood" className="w-64 p-3">
        <form onSubmit={onSubmit} className="flex flex-col gap-2">
          <label htmlFor="signing-likelihood-input" className="text-xs font-medium text-gray-600">
            {LABEL} (0–100)
          </label>
          <div className="flex items-center gap-1">
            <input
              id="signing-likelihood-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setTouched(true);
              }}
              aria-invalid={touched && !valid}
              aria-describedby="signing-likelihood-error"
              className="w-full px-2 py-1 text-sm border border-gray-300 rounded-sm"
            />
            <span className="text-sm text-gray-500">%</span>
          </div>
          <p id="signing-likelihood-error" role="alert" className="min-h-4 text-xs text-red-600">
            {touched && !valid ? SIGNING_LIKELIHOOD_ERROR : ""}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={saving || value == null}
              onClick={() => void run(null)}
              className="px-3 py-1 text-sm text-gray-700 border border-gray-300 rounded-sm hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-default"
            >
              Clear
            </button>
            <button
              type="submit"
              disabled={saving || !valid}
              className="px-3 py-1 text-sm text-white bg-gray-800 rounded-sm hover:bg-gray-700 cursor-pointer disabled:opacity-50 disabled:cursor-default"
            >
              Save
            </button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
