"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { currencySymbol } from "@/features/quotesAndBookings/utils/formatMoney";
import { createPart, deletePart, updatePart } from "../db/partsDb";
import {
  emptyPartForm,
  formFromRow,
  formToWrite,
  formTotalCents,
  parseQuantity,
  parseUnitCost,
  partFormErrors,
  type PartFormValues,
} from "../utils/partForm";
import {
  driverSelectOptions,
  formatCentsBig,
  partDriverLabel,
  zoneSelectOptions,
  type CategoryOption,
  type Currency,
  type DriverOption,
  type PartRow,
  type SelectOption,
  type ZoneOption,
} from "../utils/partRows";
import { CategoryPicker } from "./CategoryPicker";

// The category windows open over this window, which sits on the page at the dialog's own layer.
const CATEGORY_LAYER_CLASS = "z-[60]";

export type PartWindowStep = "form" | "confirmDelete";

export function partWindowTitle(editing: boolean, step: PartWindowStep): string {
  if (step === "confirmDelete") return "Delete this part?";
  return editing ? "Edit Part" : "Add Part";
}

const LABEL = "mb-1 block text-sm font-medium text-gray-700";
const INPUT = "h-[40px] w-full rounded border px-3 text-sm";
const ERROR = "mt-1 text-xs text-red-600";

type BodyProps = {
  editing: boolean;
  step: PartWindowStep;
  values: PartFormValues;
  onChange: <K extends keyof PartFormValues>(key: K, value: PartFormValues[K]) => void;
  zoneOptions: SelectOption[];
  driverOptions: SelectOption[];
  /** Every stored category, switched off or not. */
  categories: readonly CategoryOption[];
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
  onAskDelete: () => void;
  onBackToForm: () => void;
  onConfirmDelete: () => void;
};

/**
 * What is inside the window (docs/specs/parts-inventory-page.md §3.5): the form, or the question
 * before a delete, which is another view of the same window and not a second window. Drawn apart
 * from the Dialog around it, so a test can render it without a browser.
 */
export function PartWindowBody({
  editing,
  step,
  values,
  onChange,
  zoneOptions,
  driverOptions,
  categories,
  saving,
  onCancel,
  onSave,
  onAskDelete,
  onBackToForm,
  onConfirmDelete,
}: BodyProps) {
  if (step === "confirmDelete") {
    return (
      <div className="mt-2 space-y-4">
        <p className="text-sm text-gray-600">
          It is hidden from the list and from the totals. Only a developer can bring it back.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onBackToForm}
            disabled={saving}
            className="cursor-pointer rounded-sm border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirmDelete}
            disabled={saving}
            className="cursor-pointer rounded-sm bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    );
  }

  const quantityTyped = values.quantity.trim() !== "";
  const quantity = parseQuantity(values.quantity);
  const unitCost = parseUnitCost(values.unitCost);
  const total = formTotalCents(values);
  const canSave = !saving && partFormErrors(values).length === 0;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) onSave();
      }}
      className="mt-2 space-y-3"
    >
      <div>
        <label className={LABEL}>Zone *</label>
        <SearchableSelect
          options={zoneOptions}
          selected={values.zoneId}
          onSelect={(value) => onChange("zoneId", value)}
          placeholder="Select zone"
          searchPlaceholder="Search zones..."
        />
      </div>

      <div>
        <label className={LABEL}>Driver</label>
        <SearchableSelect
          options={driverOptions}
          selected={values.driverId}
          onSelect={(value) => onChange("driverId", value)}
          placeholder="Select driver (optional)"
          searchPlaceholder="Search drivers..."
        />
      </div>

      <div>
        <label className={LABEL}>Category *</label>
        <CategoryPicker
          value={values.categoryId}
          categories={categories}
          onChange={(categoryId) => onChange("categoryId", categoryId)}
          layerClassName={CATEGORY_LAYER_CLASS}
        />
      </div>

      <div>
        <label htmlFor="part-description" className={LABEL}>
          Description
        </label>
        <input
          id="part-description"
          type="text"
          value={values.description}
          onChange={(e) => onChange("description", e.target.value)}
          className={INPUT}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="part-quantity" className={LABEL}>
            Quantity *
          </label>
          <input
            id="part-quantity"
            type="text"
            inputMode="numeric"
            value={values.quantity}
            onChange={(e) => onChange("quantity", e.target.value)}
            aria-invalid={quantityTyped && !quantity.ok ? true : undefined}
            className={INPUT}
          />
          {quantityTyped && !quantity.ok && (
            <p role="alert" className={ERROR}>
              {quantity.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="part-currency" className={LABEL}>
            Currency
          </label>
          <select
            id="part-currency"
            value={values.currency}
            onChange={(e) => onChange("currency", e.target.value as Currency)}
            className={INPUT}
          >
            <option value="USD">USD</option>
            <option value="CAD">CAD</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="part-unit-cost" className={LABEL}>
            Unit Cost
          </label>
          <div className="relative">
            <span
              data-testid="unit-cost-symbol"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-gray-500"
            >
              {currencySymbol(values.currency)}
            </span>
            <input
              id="part-unit-cost"
              type="text"
              inputMode="decimal"
              value={values.unitCost}
              onChange={(e) => onChange("unitCost", e.target.value)}
              aria-invalid={!unitCost.ok ? true : undefined}
              className={`${INPUT} pl-9`}
            />
          </div>
          {!unitCost.ok && (
            <p role="alert" className={ERROR}>
              {unitCost.message}
            </p>
          )}
        </div>
        <div>
          <span className={LABEL}>Total Cost</span>
          <div
            data-testid="part-total"
            className="flex h-[40px] items-center rounded border border-gray-200 bg-gray-50 px-3 text-sm text-gray-900"
          >
            {total == null ? "—" : formatCentsBig(total, values.currency)}
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="part-notes" className={LABEL}>
          Notes
        </label>
        <textarea
          id="part-notes"
          value={values.notes}
          onChange={(e) => onChange("notes", e.target.value)}
          rows={3}
          className="w-full rounded border px-3 py-2 text-sm"
        />
      </div>

      <div className="flex items-center justify-between pt-2">
        {editing ? (
          <button
            type="button"
            onClick={onAskDelete}
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
          >
            Delete Part
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="cursor-pointer rounded-sm border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="part-save"
            disabled={!canSave}
            className="cursor-pointer rounded-sm bg-darkBlue px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-lightBlue disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : editing ? "Save Changes" : "Add Part"}
          </button>
        </div>
      </div>
    </form>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
  /** The part being edited, as it was when its row was clicked; null opens the window to add one. */
  part: PartRow | null;
  zones: readonly ZoneOption[];
  drivers: readonly DriverOption[];
  /** Every stored category, switched off or not. */
  categories: readonly CategoryOption[];
};

/**
 * The window to add a part, change one or delete one (docs/specs/parts-inventory-page.md §3.5). It
 * works from a snapshot of the row taken at the click, so a sync that changes the list does not
 * reset what is being typed.
 */
export function PartWindow({ open, onClose, part, zones, drivers, categories }: Props) {
  const [values, setValues] = useState<PartFormValues>(emptyPartForm);
  const [step, setStep] = useState<PartWindowStep>("form");
  const [saving, setSaving] = useState(false);

  // Every opening starts from the stored part (or an empty form), on the form, not the question.
  useEffect(() => {
    if (!open) return;
    setValues(part ? formFromRow(part) : emptyPartForm());
    setStep("form");
    setSaving(false);
  }, [open, part]);

  const zoneOptions = useMemo(() => zoneSelectOptions(zones), [zones]);
  const driverOptions = useMemo(
    () =>
      driverSelectOptions(
        drivers,
        part?.driverId
          ? { id: part.driverId, label: partDriverLabel(part) || "Unnamed driver" }
          : null,
      ),
    [drivers, part],
  );

  const handleSave = async () => {
    if (saving) return;
    const write = formToWrite(values);
    if (!write) return;
    setSaving(true);
    try {
      if (part) {
        await updatePart(part.id, write);
      } else {
        await createPart(write);
      }
      createSuccessToast([part ? "Part updated." : "Part added."]);
      onClose();
    } catch (e) {
      createErrorToast(["Failed to save the part.", String(e)]);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (saving || !part) return;
    setSaving(true);
    try {
      await deletePart(part.id);
      createSuccessToast(["Part deleted."]);
      onClose();
    } catch (e) {
      createErrorToast(["Failed to delete the part.", String(e)]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{partWindowTitle(part !== null, step)}</DialogTitle>
        </DialogHeader>
        <PartWindowBody
          editing={part !== null}
          step={step}
          values={values}
          onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
          zoneOptions={zoneOptions}
          driverOptions={driverOptions}
          categories={categories}
          saving={saving}
          onCancel={onClose}
          onSave={handleSave}
          onAskDelete={() => setStep("confirmDelete")}
          onBackToForm={() => setStep("form")}
          onConfirmDelete={handleDelete}
        />
      </DialogContent>
    </Dialog>
  );
}
