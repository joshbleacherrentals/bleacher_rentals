"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCreateQuoteStore } from "../state/useCreateQuoteStore";
import { fetchTaxPercent } from "../db/fetchTaxPercent";
import { planTaxRequest, scheduleTaxRequest } from "../utils/taxRequest";
import { useSalesOffices } from "./useSalesOffices";

export type { CountryMismatch } from "../utils/taxRequest";
import type { CountryMismatch } from "../utils/taxRequest";

export function useAutoTax() {
  const salesOfficeId = useCreateQuoteStore((s) => s.salesOfficeId);
  const eventAddressData = useCreateQuoteStore((s) => s.eventAddressData);
  const lineItems = useCreateQuoteStore((s) => s.lineItems);
  const setField = useCreateQuoteStore((s) => s.setField);
  const [qboError, setQboError] = useState(false);
  const [countryMismatch, setCountryMismatch] = useState<CountryMismatch>(null);
  // Bumped by retry(): the effect below runs again and asks QuickBooks once more.
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const { salesOffices, isLoading: officesLoading } = useSalesOffices();

  const subtotal = useMemo(
    () =>
      lineItems
        .filter((i) => i.category !== "discounts")
        .reduce((sum, i) => sum + i.lineTotalCents, 0),
    [lineItems],
  );

  useEffect(() => {
    const plan = planTaxRequest({
      salesOfficeId,
      address: eventAddressData,
      officesLoading,
      offices: salesOffices,
    });

    if (plan.kind === "waiting-for-offices") {
      setField("taxLoading", true);
      return;
    }

    if (plan.kind === "idle" || plan.kind === "country-mismatch") {
      setField("taxPercent", null);
      setField("taxLoading", false);
      setQboError(false);
      setCountryMismatch(plan.kind === "country-mismatch" ? plan.mismatch : null);
      return;
    }

    setCountryMismatch(null);
    setField("taxLoading", true);
    setQboError(false);
    // A request that a newer one (or a retry, or leaving the page) has replaced must not write its
    // answer: it would put an old address's rate in the form and clear the loading flag while the
    // new request is still running. Cancelling in the cleanup makes it write nothing.
    return scheduleTaxRequest({
      delayMs: 1500,
      ask: () =>
        fetchTaxPercent({
          connectionId: plan.connectionId,
          address: eventAddressData!,
          subtotal: subtotal > 0 ? subtotal / 100 : 100,
        }),
      onRate: (result) => {
        setField("taxPercent", result.taxPercent);
        setQboError(false);
      },
      onFailure: () => {
        setField("taxPercent", null);
        setQboError(true);
      },
      onSettled: () => setField("taxLoading", false),
    });
  }, [salesOfficeId, eventAddressData, subtotal, salesOffices, officesLoading, attempt, setField]);

  return { qboError, countryMismatch, retry };
}
