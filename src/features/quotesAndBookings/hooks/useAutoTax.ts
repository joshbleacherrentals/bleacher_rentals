"use client";

import { useCallback, useEffect, useRef, useMemo, useState } from "react";
import { useCreateQuoteStore } from "../state/useCreateQuoteStore";
import { fetchTaxPercent } from "../db/fetchTaxPercent";
import { isCanadianProvince } from "../utils/canadianTaxRates";
import { useSalesOffices } from "./useSalesOffices";

/** Which way a sales office and event address disagree on country. */
export type CountryMismatch = "cad-office-us-address" | "usd-office-ca-address" | null;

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
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const subtotal = useMemo(
    () =>
      lineItems
        .filter((i) => i.category !== "discounts")
        .reduce((sum, i) => sum + i.lineTotalCents, 0),
    [lineItems],
  );

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    if (!salesOfficeId || !eventAddressData) {
      setField("taxPercent", null);
      setField("taxLoading", false);
      setQboError(false);
      setCountryMismatch(null);
      return;
    }

    // The offices come from the local database a moment after the form opens. Until they are there
    // it is not known whether this office has a QuickBooks connection, so the rate is still to
    // come: not "nothing to ask", which would let a Save through with no tax.
    if (officesLoading) {
      setField("taxLoading", true);
      return;
    }

    const office = salesOffices.find((o) => o.id === salesOfficeId);
    if (!office?.quickbookUuid) {
      setField("taxPercent", null);
      setField("taxLoading", false);
      setQboError(false);
      setCountryMismatch(null);
      return;
    }

    if (!eventAddressData.street && !eventAddressData.city && !eventAddressData.stateProvince) {
      setField("taxPercent", null);
      setField("taxLoading", false);
      setQboError(false);
      setCountryMismatch(null);
      return;
    }

    // Tax follows place of supply, so a Canadian event address uses Canadian
    // rates even from a US office. But the quote is billed in the office's
    // currency and lands in that office's QBO file, so a cross-border pairing
    // is a data-entry mistake rather than something to silently price.
    const officeIsCanadian = isCanadianProvince(office.stateProvince);
    const eventIsCanadian = isCanadianProvince(eventAddressData.stateProvince);
    if (eventAddressData.stateProvince && officeIsCanadian !== eventIsCanadian) {
      setField("taxPercent", null);
      setField("taxLoading", false);
      setQboError(false);
      setCountryMismatch(officeIsCanadian ? "cad-office-us-address" : "usd-office-ca-address");
      return;
    }
    setCountryMismatch(null);

    // A request that a newer one (or a retry, or leaving the page) has replaced must not write its
    // answer: it would put an old address's rate in the form and clear the loading flag while the
    // new request is still running.
    let cancelled = false;
    setField("taxLoading", true);
    setQboError(false);
    timerRef.current = setTimeout(async () => {
      try {
        const result = await fetchTaxPercent({
          connectionId: office.quickbookUuid!,
          address: eventAddressData,
          subtotal: subtotal > 0 ? subtotal / 100 : 100,
        });

        if (cancelled) return;
        if (result) {
          setField("taxPercent", result.taxPercent);
          setQboError(false);
        } else {
          setField("taxPercent", null);
          setQboError(true);
        }
      } catch (e) {
        if (cancelled) return;
        console.error("Auto-tax fetch failed:", e);
        setField("taxPercent", null);
        setQboError(true);
      }
      setField("taxLoading", false);
    }, 1500);

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [salesOfficeId, eventAddressData, subtotal, salesOffices, officesLoading, attempt, setField]);

  return { qboError, countryMismatch, retry };
}
