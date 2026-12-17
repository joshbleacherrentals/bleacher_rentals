"use client";
import { create } from "zustand";

type DepositOverdueState = {
  /** Event id → days the deposit has been overdue. An event with no overdue deposit is absent. */
  byEventUuid: Map<string, number>;
};

/**
 * Filled by `usePsDepositOverdue`, read by the PixiJS grid (`Events.ts`) the same way the alert
 * counts are: the grid is not React, so the reactive query pushes its result into a store the
 * grid subscribes to.
 */
export const useDepositOverdueStore = create<DepositOverdueState>(() => ({
  byEventUuid: new Map(),
}));
