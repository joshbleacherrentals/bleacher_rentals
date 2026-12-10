import type { ReactNode } from "react";
import type { DriverRatesView } from "../util/describeDriverRates";

/**
 * The "Driver rates" block of the Work Tracker window, shown to a maintainer while they type the
 * amount of a Repair / Maintenance tracker (docs/specs/repair-work-tracker.md §4.5, D9, D18).
 * Read-only. Never shows the driver's tax.
 */
const UNIT_LABEL: Record<DriverRatesView["unit"], string> = { KM: "km", MI: "mi", HR: "hr" };

function money(cents: number, currency: string): string {
  return "$" + (cents / 100).toFixed(2) + " " + currency;
}

function perUnit(cents: number, view: DriverRatesView): string {
  return money(cents, view.currency) + " per " + UNIT_LABEL[view.unit];
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 py-0.5">
      <dt className="w-24 shrink-0 text-gray-500">{label}</dt>
      <dd className="min-w-0 text-gray-900">{children}</dd>
    </div>
  );
}

export function DriverRatesPanel({
  view,
  isError,
}: {
  view: DriverRatesView | null;
  isError: boolean;
}) {
  return (
    <section
      data-testid="driver-rates"
      className="mb-3 rounded border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
    >
      <h3 className="mb-1 font-semibold text-gray-800">Driver rates</h3>
      {isError ? (
        <p className="text-gray-600">Rates are not available.</p>
      ) : !view ? (
        <p className="text-gray-600">Loading rates…</p>
      ) : (
        <dl>
          <Row label="Rate">
            {view.flatRateCents > 0 ? perUnit(view.flatRateCents, view) : "Not set"}
          </Row>
          <Row label="Tiers">
            {view.bands.length === 0 ? (
              "None"
            ) : (
              <ul>
                {view.bands.map((band) => {
                  const unit = UNIT_LABEL[view.unit];
                  const range =
                    band.maxValue === null
                      ? band.minValue + "+ " + unit
                      : band.minValue + " – " + band.maxValue + " " + unit;
                  return (
                    <li key={band.minValue}>{range + ": " + perUnit(band.rateCents, view)}</li>
                  );
                })}
              </ul>
            )}
          </Row>
          <Row label="Deadhead">
            {view.deadheadCents > 0 ? perUnit(view.deadheadCents, view) : "Not set"}
          </Row>
          <Row label="Setup">
            {view.setupCents === null ? "Not set" : money(view.setupCents, view.currency)}
          </Row>
          <Row label="Teardown">
            {view.teardownCents === null ? "Not set" : money(view.teardownCents, view.currency)}
          </Row>
        </dl>
      )}
    </section>
  );
}
