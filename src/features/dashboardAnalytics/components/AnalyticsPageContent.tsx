"use client";

import { useMemo } from "react";
import { AnalyticsCards } from "./AnalyticsCards";
import { CadConvertedNote, RateMissingNote } from "./AnalyticsNotes";
import { LABEL_CLASS } from "./AnalyticsBlock";
import { AnalyticsSkeleton } from "./AnalyticsSkeleton";
import { CategoriesTable } from "./CategoriesTable";
import { CategorySpendChart } from "./CategorySpendChart";
import { CompletedCostsTable } from "./CompletedCostsTable";
import { ModelsTable } from "./ModelsTable";
import { PeriodDropdown } from "./PeriodDropdown";
import { VendorsTable } from "./VendorsTable";
import { ZonesTable } from "./ZonesTable";
import type { CadUsdRatesState } from "../hooks/useCadUsdRates";
import { analyticsYears, resolvePeriod } from "../utils/analyticsPeriod";
import type { AnalyticsInputs, Period } from "../utils/analyticsTypes";
import { buildAnalytics } from "../utils/buildAnalytics";
import { periodFromValue, periodLabel, periodOptions } from "../utils/periodOptions";

// docs/specs/dashboard-analytics-05-page.md §2.1. The body of the page: the header with the period
// dropdown, and then either the loading state or the notes, the six cards, the four tables, the
// chart and, last, the block of spec 08. It takes what the page has read (the inputs, the rates and the chosen period) as props, so
// each period and state can be drawn on its own in a test. It holds no state of its own.

type AnalyticsPageContentProps = {
  inputs: AnalyticsInputs;
  /** True until the eight local queries have all answered. */
  isLoading: boolean;
  rates: Pick<CadUsdRatesState, "status" | "rateFor">;
  currentYear: number;
  /** What the reader chose; it is replaced by the current year when its year has gone (§2.7). */
  choice: Period;
  onChoose: (period: Period) => void;
};

export function AnalyticsPageContent({
  inputs,
  isLoading,
  rates,
  currentYear,
  choice,
  onChoose,
}: AnalyticsPageContentProps) {
  const years = useMemo(
    () => analyticsYears(inputs.repairs, currentYear),
    [inputs.repairs, currentYear],
  );
  const period = useMemo(
    () => resolvePeriod(choice, years, currentYear),
    [choice, years, currentYear],
  );
  const options = useMemo(() => periodOptions(years, period), [years, period]);

  // The numbers show at once when the browser remembers rates (`ready`), even while newer days are
  // being asked for. They wait only while no rate is known and a request is open, or the data loads.
  const loading = isLoading || rates.status === "loading";
  const figures = useMemo(
    () => (loading ? null : buildAnalytics({ inputs, period, rateFor: rates.rateFor })),
    [loading, inputs, period, rates.rateFor],
  );

  const handleChange = (value: string) => {
    const next = periodFromValue(value);
    if (next !== null) onChoose(next);
  };

  return (
    <div data-testid="analytics-page" className="flex flex-col gap-6">
      {/* The header of the board: the title block (with the grey note about converted CAD repairs) and
          the period dropdown, vertically centred and wrapping on a narrow screen. */}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-darkBlue">Dashboard & Analytics</h1>
          <p className="text-sm text-[#6b7280]">
            Maintenance spend, readiness and cost breakdowns across the bleachers
          </p>
          {figures !== null && <CadConvertedNote converted={figures.cad.converted} />}
        </div>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className={LABEL_CLASS}>
            Period
          </span>
          <PeriodDropdown label={periodLabel(period)} options={options} onChange={handleChange} />
        </div>
      </header>
      {figures === null ? (
        <AnalyticsSkeleton />
      ) : (
        <>
          <RateMissingNote withoutRate={figures.cad.withoutRate} />
          <AnalyticsCards figures={figures} />
          <ZonesTable zones={figures.zones} />
          <ModelsTable models={figures.models} period={period} />
          <CategoriesTable categories={figures.categories} />
          <CategorySpendChart rows={figures.categories.rows} period={period} />
          <VendorsTable vendors={figures.vendors} period={period} />
          <CompletedCostsTable costs={figures.completedRepairCosts} />
        </>
      )}
    </div>
  );
}
