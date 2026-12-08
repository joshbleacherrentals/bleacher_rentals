"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** The choice a URL's query names under `key`; the fallback when it names none or an unknown one. */
export function queryChoiceFrom<T extends string>(
  search: string,
  key: string,
  choices: readonly T[],
  fallback: T,
): T {
  const value = new URLSearchParams(search).get(key);
  return choices.includes(value as T) ? (value as T) : fallback;
}

/** The URL with `key` set to `value`, keeping the rest of the query; the fallback leaves no key. */
export function queryChoiceHref(
  pathname: string,
  search: string,
  key: string,
  value: string,
  fallback: string,
): string {
  const params = new URLSearchParams(search);
  if (value === fallback) params.delete(key);
  else params.set(key, value);
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * A choice (which tab is open, which contact is shown) kept in the URL under `key`, so a refresh or
 * a shared link opens the same one. Changing it replaces the URL rather than adding history.
 */
export function useQueryChoice<T extends string>(
  key: string,
  choices: readonly T[],
  fallback: T,
): [T, (next: string) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const value = queryChoiceFrom(search, key, choices, fallback);

  const setValue = (next: string) => {
    if (!choices.includes(next as T)) return;
    router.replace(queryChoiceHref(pathname, search, key, next, fallback), { scroll: false });
  };
  return [value, setValue];
}
