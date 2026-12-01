import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// docs/specs/accountant-roi-05-tab.md §1.1, §2.1 and §6 (D19): the ROI tab's range lives in
// `roifrom` and `roito`; a URL with neither opens on All time and writes that once; every change is
// a replace; the KPI and Audit ranges are neither read nor written.

const router = { replace: vi.fn() };
let search = "";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/accountant",
  useSearchParams: () => new URLSearchParams(search),
}));
// The opening write is an effect; it must run in a static render.
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useEffect: (f: () => void) => f(),
}));

import { useRoiRange } from "./useRoiRange";

let seen: ReturnType<typeof useRoiRange> | null = null;
function Probe() {
  seen = useRoiRange();
  return null;
}
const render = () => renderToStaticMarkup(<Probe />);

const replacedUrl = (n = 0) => {
  const url = new URL(router.replace.mock.calls[n][0] as string, "http://localhost");
  return { pathname: url.pathname, params: url.searchParams };
};

beforeEach(() => {
  router.replace.mockReset();
  search = "tab=roi&roifrom=2026-11-01&roito=2026-11-30";
  seen = null;
});

describe("reading the URL", () => {
  it("gives the range of roifrom and roito and writes nothing", () => {
    render();
    expect(seen!.range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(seen!.isInverted).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("does not read the KPI tab's kfrom and kto or the Audit tab's from and to", () => {
    search =
      "tab=roi&roifrom=2026-11-01&roito=2026-11-30&kfrom=2026-10-01&kto=2026-10-31&from=2026-01-01&to=2026-01-31";
    render();
    expect(seen!.range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("roifrom= and roito= present but empty is All time and is left alone (D19)", () => {
    search = "tab=roi&roifrom=&roito=";
    render();
    expect(seen!.range).toEqual({ from: null, to: null });
    expect(seen!.isInverted).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("the page's own write of its parameters leaves the range, and nothing is written again", () => {
    // What the page's URL code leaves after it writes the tab and its own parameters.
    search = "tab=roi&roifrom=&roito=&q=acme&showDeleted=1";
    render();
    expect(seen!.range).toEqual({ from: null, to: null });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("one end alone: the other has no limit and nothing is written", () => {
    search = "tab=roi&roifrom=2026-11-01";
    render();
    expect(seen!.range).toEqual({ from: "2026-11-01", to: null });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("flags From after To", () => {
    search = "tab=roi&roifrom=2026-11-30&roito=2026-11-01";
    render();
    expect(seen!.isInverted).toBe(true);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("the opening range (D19)", () => {
  it("a URL with neither parameter opens on All time and writes it once, by replace", () => {
    search = "tab=roi";
    render();
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace.mock.calls[0][1]).toEqual({ scroll: false });
    const { pathname, params } = replacedUrl();
    expect(pathname).toBe("/accountant");
    expect(params.has("roifrom")).toBe(true);
    expect(params.get("roifrom")).toBe("");
    expect(params.has("roito")).toBe(true);
    expect(params.get("roito")).toBe("");
    expect(params.get("tab")).toBe("roi");
    // And the tab already shows All time, before the URL catches up.
    expect(seen!.range).toEqual({ from: null, to: null });
    expect(seen!.isInverted).toBe(false);
  });

  it("is not satisfied by the KPI or Audit range: the ROI tab still gets its own", () => {
    search = "tab=roi&kfrom=2026-10-01&kto=2026-10-31&from=2026-01-01&to=2026-01-31";
    render();
    expect(router.replace).toHaveBeenCalledTimes(1);
    const { params } = replacedUrl();
    expect(params.get("roifrom")).toBe("");
    expect(params.get("roito")).toBe("");
    // The other tabs' ranges are carried over as they were.
    expect(params.get("kfrom")).toBe("2026-10-01");
    expect(params.get("kto")).toBe("2026-10-31");
    expect(params.get("from")).toBe("2026-01-01");
    expect(params.get("to")).toBe("2026-01-31");
  });
});

describe("a change of the range", () => {
  it("is written by replace and keeps every other parameter", () => {
    search =
      "tab=roi&roifrom=2026-11-01&roito=2026-11-30&kfrom=2026-10-01&kto=2026-10-31&from=2026-01-01&to=2026-01-31&apage=2";
    render();
    seen!.setRange({ from: "2026-10-01", to: null });
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace.mock.calls[0][1]).toEqual({ scroll: false });
    const { params } = replacedUrl();
    expect(params.get("roifrom")).toBe("2026-10-01");
    expect(params.get("roito")).toBe(""); // present but empty: no limit
    expect(params.get("kfrom")).toBe("2026-10-01");
    expect(params.get("kto")).toBe("2026-10-31");
    expect(params.get("from")).toBe("2026-01-01");
    expect(params.get("to")).toBe("2026-01-31");
    expect(params.get("apage")).toBe("2");
    expect(params.get("tab")).toBe("roi");
  });

  it("choosing All time writes roifrom=&roito=", () => {
    render();
    seen!.setRange({ from: null, to: null });
    const { params } = replacedUrl();
    expect(params.get("roifrom")).toBe("");
    expect(params.get("roito")).toBe("");
    expect(params.has("roifrom")).toBe(true);
  });
});
