"use client";

import { useMemo, useState } from "react";
import { DateTime } from "luxon";
import { KPI_TIMEZONE } from "@/features/accountantKpi/utils/collectionDays";
import { useCadUsdRates } from "@/features/dashboardAnalytics/hooks/useCadUsdRates";
import type { RoiRange } from "../utils/gpsCosts";
import { oldestCadDay } from "../utils/roiCurrency";
import { roiNumbers, type RoiNumbers } from "../utils/roiNumbers";
import { useRoiCostData } from "./useRoiCostData";
import { useRoiRevenueData } from "./useRoiRevenueData";

/**
 * Revenue, costs, profit, ROI and margin of every live bleacher for a range, in USD.
 * docs/specs/accountant-roi-04-numbers.md §2.3; D15, D16, D19, D20 and D22 of the plan.
 *
 * It only composes: the two data hooks (specs 02 and 03) read the local database and know no range,
 * the converter (Dashboard & Analytics) gives the CAD to USD rates, and `roiNumbers` does the sums.
 * So choosing another range runs `roiNumbers` again and nothing else. The converter is asked for
 * the oldest CAD day among every amount, not only those in the range, so a new range never asks
 * the rate service again. The rate service never gives an error: its failure is `unavailable`, which
 * D20 turns into the fixed rate 1.37.
 */
export function useRoiData(range: RoiRange): {
  numbers: RoiNumbers | undefined; // undefined while loading or after an error
  isLoading: boolean;
  error: Error | undefined;
} {
  const revenue = useRoiRevenueData();
  const cost = useRoiCostData();

  // The Toronto day of now, taken once when the tab mounts: a tab left open past midnight keeps
  // the old day until it is reloaded.
  const [today] = useState(() => DateTime.now().setZone(KPI_TIMEZONE).toISODate() ?? "");

  const { earnings, isLoading: revenueLoading, error: revenueError } = revenue;
  const { costs, bleachers, isLoading: costLoading, error: costError } = cost;

  // With no CAD amount this is null and the converter is idle: nothing is read or asked.
  const oldestDay = useMemo(() => oldestCadDay(earnings ?? [], costs ?? []), [earnings, costs]);
  const rates = useCadUsdRates({ oldestCadDay: oldestDay, today });
  const { rateFor } = rates;

  // Numbers converted with 1.37 for a moment and then changed would be a flicker of wrong numbers,
  // so the hook waits while no rate is known and a request is open.
  const isLoading = revenueLoading || costLoading || rates.status === "loading";
  const error = revenueError ?? costError;

  const numbers = useMemo(() => {
    if (isLoading || error || !earnings || !costs || !bleachers) return undefined;
    return roiNumbers({ bleachers, earnings, costs, range, today, rates: { rateFor } });
  }, [isLoading, error, earnings, costs, bleachers, range, today, rateFor]);

  return { numbers, isLoading, error };
}
