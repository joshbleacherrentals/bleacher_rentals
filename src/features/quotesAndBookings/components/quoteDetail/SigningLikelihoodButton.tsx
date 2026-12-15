"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Minus, Percent, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { changeSigningLikelihood } from "../../db/changeSigningLikelihood";
import {
  SIGNING_LIKELIHOOD_ERROR,
  SIGNING_LIKELIHOOD_PRESETS,
  formatSigningLikelihood,
  parseSigningLikelihood,
  shownSigningLikelihood,
  signingLikelihoodCaughtUp,
  stepSigningLikelihood,
  typedSigningLikelihoodChange,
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

const STEPPER_BUTTON =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-default";

/**
 * What the popover holds: five quick buttons (0, 25, 50, 75, 100), then the field with − and +
 * around it for any other number, the error line, and Clear. There is no Save: a quick button and
 * − and + save at once, a typed number with Enter or when the window closes. It only draws; the
 * button below owns the state. The field stays a plain text field on purpose, so that `12abc` and `37.5`
 * remain visible and are refused with the message (spec §3.3). ArrowUp and ArrowDown step by 1,
 * with Shift by 10.
 */
export function SigningLikelihoodForm({
  text,
  touched,
  canClear,
  onTextChange,
  onPreset,
  onStep,
  onClear,
  onSubmit,
}: {
  text: string;
  touched: boolean;
  canClear: boolean;
  onTextChange: (text: string) => void;
  onPreset: (value: number) => void;
  onStep: (delta: number) => void;
  onClear: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const parsed = parseSigningLikelihood(text);
  const valid = parsed.ok;
  const current = parsed.ok ? parsed.value : null;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const size = event.shiftKey ? 10 : 1;
    onStep(event.key === "ArrowUp" ? size : -size);
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <label htmlFor="signing-likelihood-input" className="text-xs font-medium text-gray-600">
        {LABEL} (0–100)
      </label>
      <div className="grid w-full grid-cols-5 gap-1.5">
        {SIGNING_LIKELIHOOD_PRESETS.map((preset) => {
          const selected = current === preset;
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={selected}
              onClick={() => onPreset(preset)}
              className={`flex h-10 min-w-0 items-center justify-center rounded-sm border p-0 text-sm cursor-pointer ${
                selected
                  ? "border-blue-300 bg-blue-50 text-blue-700"
                  : "border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              {preset}%
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex w-full items-center gap-2">
        <button
          type="button"
          aria-label="Decrease by 1"
          onClick={() => onStep(-1)}
          className={STEPPER_BUTTON}
        >
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            id="signing-likelihood-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            placeholder="0–100"
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            onKeyDown={onKeyDown}
            aria-invalid={touched && !valid}
            aria-describedby="signing-likelihood-error"
            className="h-10 w-full rounded-sm border border-gray-300 px-8 text-center text-lg"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500"
          >
            %
          </span>
        </div>
        <button
          type="button"
          aria-label="Increase by 1"
          onClick={() => onStep(1)}
          className={STEPPER_BUTTON}
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <p id="signing-likelihood-error" role="alert" className="min-h-4 text-xs text-red-600">
        {touched && !valid ? SIGNING_LIKELIHOOD_ERROR : ""}
      </p>
      <div className="flex border-t border-gray-200 pt-3">
        <button
          type="button"
          disabled={!canClear}
          onClick={onClear}
          className="px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-sm hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-default"
        >
          Clear
        </button>
      </div>
    </form>
  );
}

/**
 * The signing likelihood of a quote, in the Contract tab's action row: `Signing likelihood: 40%`,
 * and a dash when none is set. For someone who may edit it is a bordered button (the look of the
 * Booked button) that opens a small window with quick buttons, a number field with − and +, and
 * Clear, and saves at once; for anyone else it is plain text. The page decides who may edit and for which statuses it draws it at all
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
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  // The value last saved from this window, shown at once: the page reads it back from the local
  // database a moment later (about a second on a slow machine). It is let go when the page holds
  // the same number, and until then the page's older value, or an older write still arriving,
  // does not take over.
  const [saved, setSaved] = useState<{ to: number | null } | null>(null);
  // The last value written, kept apart from the state so that two clicks in a row compare against
  // the first one's result and not against a render that has not happened yet.
  const written = useRef(value);
  useEffect(() => {
    if (signingLikelihoodCaughtUp(saved, value)) {
      setSaved(null);
      written.current = value;
    }
  }, [saved, value]);

  const shown = shownSigningLikelihood(saved, value);
  const caption = `${LABEL}: ${formatSigningLikelihood(canEdit ? shown : value)}`;

  if (!canEdit) {
    return <span className="text-sm font-medium text-gray-700">{caption}</span>;
  }

  /** Writes `entered` (null clears). Returns whether it is stored, so the caller may close. */
  const commit = async (entered: string | null): Promise<boolean> => {
    const result = await saveSigningLikelihood({
      eventId,
      from: written.current,
      text: entered,
    });
    if (result.status === "saved") {
      const parsed = entered === null ? null : parseSigningLikelihood(entered);
      const to = parsed && parsed.ok ? parsed.value : null;
      written.current = to;
      setSaved({ to });
      return true;
    }
    if (result.status === "invalid") setTouched(true);
    return false;
  };

  const onOpenChange = (next: boolean) => {
    if (next) {
      // Open on the stored value, not on what was left in the field the last time.
      setText(shown == null ? "" : String(shown));
      setTouched(false);
    } else if (typedSigningLikelihoodChange(text, written.current) !== null) {
      // A number typed and not yet saved is saved when the window closes, not lost.
      void commit(text);
    }
    setOpen(next);
  };

  const pick = async (entered: string) => {
    setText(entered);
    setTouched(true);
    if (await commit(entered)) setOpen(false);
  };

  const step = (delta: number) => {
    const next = stepSigningLikelihood(text, delta);
    setText(next);
    setTouched(true);
    void commit(next);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (await commit(text)) setOpen(false);
  };

  const clear = async () => {
    if (await commit(null)) setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 border border-gray-300 rounded-sm hover:bg-gray-50 transition cursor-pointer disabled:opacity-50"
        >
          <Percent className="w-4 h-4" aria-hidden />
          {caption}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Change the signing likelihood" className="w-80 p-4">
        <SigningLikelihoodForm
          text={text}
          touched={touched}
          canClear={shown != null}
          onTextChange={(next) => {
            setText(next);
            setTouched(true);
          }}
          onPreset={(preset) => void pick(String(preset))}
          onStep={step}
          onClear={() => void clear()}
          onSubmit={(event) => void onSubmit(event)}
        />
      </PopoverContent>
    </Popover>
  );
}
