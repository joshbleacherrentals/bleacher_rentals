import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// docs/specs/accountant-roi-09-currency-switch.md §2.1 and §5 (D51): the shown currency lives in the
// URL as `roicur`; USD without it; a change is a replace that keeps every other parameter and does
// not move the page.

const router = { replace: vi.fn() };
let search = "";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/accountant",
  useSearchParams: () => new URLSearchParams(search),
}));

import { useRoiCurrency } from "./useRoiCurrency";

let seen: ReturnType<typeof useRoiCurrency> | null = null;
function Probe() {
  seen = useRoiCurrency();
  return null;
}
const render = () => renderToStaticMarkup(<Probe />);

const replacedUrl = (n = 0) => {
  const url = new URL(router.replace.mock.calls[n][0] as string, "http://localhost");
  return { pathname: url.pathname, params: url.searchParams };
};

beforeEach(() => {
  router.replace.mockReset();
  search = "tab=roi&roifrom=&roito=";
  seen = null;
});

describe("reading the URL", () => {
  it("is USD with no roicur, and writes nothing", () => {
    render();
    expect(seen!.currency).toBe("USD");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("is CAD for roicur=cad, and writes nothing", () => {
    search = "tab=roi&roifrom=&roito=&roicur=cad";
    render();
    expect(seen!.currency).toBe("CAD");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("is USD for roicur=usd, an empty value and a value nobody knows", () => {
    for (const value of ["usd", "", "eur", "nonsense"]) {
      search = `tab=roi&roicur=${value}`;
      render();
      expect(seen!.currency, value).toBe("USD");
    }
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("does not write roicur on its own: the tab opens in USD with a clean URL", () => {
    search = "tab=roi";
    render();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("changing the currency", () => {
  it("setCurrency(CAD) is one router.replace of the same page with roicur=cad", () => {
    render();
    seen!.setCurrency("CAD");
    expect(router.replace).toHaveBeenCalledTimes(1);
    const { pathname, params } = replacedUrl();
    expect(pathname).toBe("/accountant");
    expect(params.get("roicur")).toBe("cad");
  });

  it("setCurrency(USD) writes roicur=usd", () => {
    search = "tab=roi&roicur=cad";
    render();
    seen!.setCurrency("USD");
    expect(replacedUrl().params.get("roicur")).toBe("usd");
    expect(replacedUrl().params.getAll("roicur")).toEqual(["usd"]);
  });

  it("keeps the range, the tab and every other parameter", () => {
    search = "tab=roi&roifrom=2026-11-01&roito=2026-11-30&kfrom=2026-09-01&q=acme";
    render();
    seen!.setCurrency("CAD");
    const { params } = replacedUrl();
    expect(params.get("tab")).toBe("roi");
    expect(params.get("roifrom")).toBe("2026-11-01");
    expect(params.get("roito")).toBe("2026-11-30");
    expect(params.get("kfrom")).toBe("2026-09-01");
    expect(params.get("q")).toBe("acme");
  });

  it("does not scroll the page", () => {
    render();
    seen!.setCurrency("CAD");
    expect(router.replace.mock.calls[0][1]).toEqual({ scroll: false });
  });

  it("is a replace, never a push: the history gets no step", () => {
    render();
    seen!.setCurrency("CAD");
    expect(router.replace).toHaveBeenCalledTimes(1);
  });
});
