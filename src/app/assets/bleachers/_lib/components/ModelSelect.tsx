"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Dropdown } from "@/components/DropDown";
import { addBleacherModel, addModelMessage, type BleacherModelOption } from "../models";

// The Model field of the bleacher form: a select of the list of models, and (for a form that can
// be edited, i.e. admin and maintainer) a + button that adds a model to the list and chooses it.
// docs/specs/bleacher-models-and-asset-value.md §3.2.

const addInputClass =
  "min-w-0 flex-1 rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-2 text-sm font-medium text-gray-800 transition-colors placeholder:text-gray-400 focus:bg-white focus:border-darkBlue/40 focus:outline-none focus:ring-2 focus:ring-darkBlue/20";

type Props = {
  models: BleacherModelOption[];
  /** The chosen model's id; null = none. */
  value: string | null;
  onChange: (modelUuid: string | null) => void;
  /** Whether the + button is shown (the form can be edited). */
  canAdd: boolean;
};

export function ModelSelect({ models, value, onChange, canAdd }: Props) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const closeAddRow = () => {
    setAdding(false);
    setName("");
    setMessage(null);
  };

  const add = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const created = await addBleacherModel(name);
      onChange(created.id);
      closeAddRow();
    } catch (error) {
      setMessage(addModelMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Dropdown<string | null>
            options={[
              { label: "None", value: null },
              ...models.map((model) => ({ label: model.name, value: model.id })),
            ]}
            // No value, or a model this device has not synced yet: the placeholder, not "None".
            selected={value ?? undefined}
            onSelect={onChange}
            placeholder="Select model (optional)"
          />
        </div>
        {canAdd && (
          <button
            type="button"
            data-testid="add-model-button"
            title="Add model"
            aria-label="Add model"
            onClick={() => setAdding(true)}
            className="flex h-[40px] w-10 shrink-0 items-center justify-center rounded border border-gray-200 bg-white text-darkBlue transition-colors hover:bg-gray-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      {canAdd && adding && (
        <div data-testid="add-model-row" className="mt-2 space-y-1.5">
          <div className="flex gap-2">
            <input
              autoFocus
              type="text"
              value={name}
              placeholder="New model, e.g. TSP15-450"
              aria-label="New model name"
              onChange={(e) => {
                setName(e.target.value);
                setMessage(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void add();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  closeAddRow();
                }
              }}
              className={addInputClass}
            />
            <button
              type="button"
              onClick={() => void add()}
              disabled={busy}
              className="rounded-lg bg-darkBlue px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-lightBlue disabled:opacity-60 cursor-pointer"
            >
              Add
            </button>
            <button
              type="button"
              onClick={closeAddRow}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          {message && (
            <p role="alert" data-testid="add-model-message" className="text-xs text-red-600">
              {message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
