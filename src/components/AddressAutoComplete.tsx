"use client";

import { useCurrentEventStore } from "@/features/eventConfiguration/state/useCurrentEventStore";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import usePlacesAutocomplete, {
  getGeocode,
  getLatLng,
  type Suggestion,
} from "use-places-autocomplete";
import { parseGoogleAddressComponents } from "./parseGoogleAddressComponents";

interface AddressData {
  address: string;
  city?: string;
  state?: string;
  postalCode?: string;
  lat?: number;
  lng?: number;
  placeId?: string;
  country?: string;
  /**
   * The business/POI name Google attached to this result (its
   * `structured_formatting.main_text` when `types` marks it as an
   * establishment or point of interest), e.g. "Jester King Brewery" for a
   * brewery address. Undefined for a plain street address — most results.
   * Callers that want to prefill a name field (a Venue's name, say) from
   * this should still let the user freely overwrite it; it's a suggestion,
   * not the address itself.
   */
  businessName?: string;
}

/**
 * The one line an address ever shows in this field: street, city,
 * state/province, zip/postal — joined with ", ", blank pieces dropped.
 * Used both for a fresh Google selection (below) and by every caller of
 * `AddressAutocomplete` to build `initialValue`, so a stored address reads
 * exactly the same whether it was just picked or loaded from the database.
 * Building this by hand at a call site is how city/state/zip quietly go
 * missing from a "prepopulated" address — always go through this instead.
 */
export function formatAddressLine(fields: {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}): string {
  return [fields.street, fields.city, fields.state, fields.postalCode].filter(Boolean).join(", ");
}

/**
 * True when the field holds text that was typed but never picked from the list. Only a picked
 * suggestion becomes an address (`onAddressSelect`); typed text alone is silently dropped, so a
 * form that saves it would keep the old address. An empty field is not this case: leaving the
 * address blank is allowed.
 */
export function hasUnselectedAddressText(inputText: string, committedLine: string): boolean {
  const typed = inputText.trim();
  return typed !== "" && typed !== committedLine.trim();
}

interface AddressAutocompleteProps {
  onAddressSelect: (data: AddressData) => void;
  /**
   * Opt in to refusing typed-but-not-picked text. The field turns red with a message once it loses
   * focus, and `onUnselectedTextChange` tells the form whether it is in that state so it can block
   * Save. Off by default: other forms keep their current behavior.
   */
  requireSelection?: boolean;
  onUnselectedTextChange?: (unselected: boolean) => void;
  initialValue?: string;
  /**
   * Like `initialValue`, but also actively fetches suggestions right away
   * instead of just sitting there as static text — for seeding the field
   * with free text the user already typed somewhere else (a search box,
   * say) so a dropdown of real addresses shows immediately. Set once when
   * the field first appears; typing after that behaves normally either
   * way. Pass at most one of `initialValue` / `initialSearchQuery`.
   */
  initialSearchQuery?: string;
  className?: string;
}

export default function AddressAutocomplete({
  onAddressSelect,
  requireSelection = false,
  onUnselectedTextChange,
  initialValue,
  initialSearchQuery,
  className = "",
}: AddressAutocompleteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // True from focus-out until the field is focused again, so the message appears when the user
  // leaves the field, not while they are still typing.
  const [leftField, setLeftField] = useState(false);
  // True while a clicked suggestion is being geocoded: the field then shows the suggestion's raw
  // text, which is on its way to becoming the address rather than unselected text.
  const [selecting, setSelecting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [suggestionPos, setSuggestionPos] = useState({ top: 0, left: 0, width: 0 });
  const addressData = useCurrentEventStore().addressData;
  const {
    ready,
    value,
    setValue,
    suggestions: { status, data },
    clearSuggestions,
  } = usePlacesAutocomplete({
    defaultValue: initialValue,
    debounce: 300,
  });

  useEffect(() => {
    if (initialValue) {
      setValue(initialValue, false);
    } else {
      setValue(addressData?.address ?? "", false);
    }
  }, [initialValue, addressData]);

  // Separate from the effect above: this one fetches (shouldFetchData=true)
  // so suggestions actually populate right away, rather than just filling
  // the box with text and waiting for the next keystroke.
  useEffect(() => {
    if (initialSearchQuery) {
      setValue(initialSearchQuery, true);
    }
  }, [initialSearchQuery]);

  // The text the effect above puts in the field: what counts as "already chosen".
  const committedLine = initialValue ? initialValue : (addressData?.address ?? "");
  const unselected =
    requireSelection && !selecting && hasUnselectedAddressText(value, committedLine);
  const showError = unselected && leftField;

  // Report to the form, and report "no" when the field goes away so a stale flag cannot block Save.
  useEffect(() => {
    onUnselectedTextChange?.(unselected);
  }, [unselected, onUnselectedTextChange]);
  useEffect(() => () => onUnselectedTextChange?.(false), [onUnselectedTextChange]);

  useEffect(() => {
    if (status === "OK" && inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      setSuggestionPos({
        top: rect.bottom + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width,
      });
    }
  }, [status]);

  const handleSelect = async (suggestion: Suggestion) => {
    const { place_id: placeId, description } = suggestion;
    setSelecting(true);
    setValue(description, false);
    clearSuggestions();

    try {
      // Geocode the specific place the user picked, not the raw suggestion
      // text — forward-geocoding a compound string like "Business Name,
      // Street, City, Province, Country" leaves Google guessing at which
      // part is which, and it guesses wrong often enough (a rural/business
      // result's county ending up in `city` instead of its actual town).
      const results = await getGeocode({ placeId });
      const { lat, lng } = await getLatLng(results[0]);
      const { address, city, state, postalCode, country } = parseGoogleAddressComponents(
        results[0].address_components,
        description,
      );

      // Replace the raw suggestion text (which can lead with a business/POI
      // name, e.g. "Jester King Brewery, Fitzhugh Road, Austin, TX, USA")
      // with the plain parsed address — this is an address field, not a
      // place-name field.
      setValue(formatAddressLine({ street: address, city, state, postalCode }), false);

      const isPlace = suggestion.types?.some(
        (t: string) => t === "establishment" || t === "point_of_interest",
      );
      const businessName = isPlace ? suggestion.structured_formatting?.main_text : undefined;

      onAddressSelect({
        address,
        city,
        state,
        postalCode,
        lat,
        lng,
        placeId,
        country,
        businessName,
      });
    } catch (error) {
      console.error("Error fetching address details:", error);
    } finally {
      setSelecting(false);
    }
  };

  return (
    <>
      <div ref={containerRef} className="relative w-full">
        <input
          ref={inputRef}
          className={`w-full p-2 border rounded ${className} ${showError ? "border-red-500" : ""}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setLeftField(false)}
          onBlur={() => setLeftField(true)}
          disabled={!ready}
          placeholder="Enter address..."
          aria-invalid={showError || undefined}
        />
        {showError && (
          <p role="alert" className="mt-1 text-sm text-red-600">
            Choose an address from the list.
          </p>
        )}
      </div>

      {typeof window !== "undefined" &&
        createPortal(
          status === "OK" ? (
            <ul
              className="absolute bg-white border shadow-lg rounded z-[9999]"
              style={{
                top: suggestionPos.top,
                left: suggestionPos.left,
                width: suggestionPos.width,
                position: "absolute",
                pointerEvents: "auto",
              }}
            >
              {data.map((suggestion) => (
                <li
                  key={suggestion.place_id}
                  className="p-2 cursor-pointer hover:bg-gray-200 text-sm"
                  // Keep focus in the input: otherwise the click first blurs it and the error
                  // flashes up before the pick registers.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(suggestion)}
                >
                  {suggestion.description}
                </li>
              ))}
            </ul>
          ) : null,
          document.body,
        )}
    </>
  );
}
