import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The dark theme is one CSS filter over the page (docs/STYLE_GUIDE.md, "Dark theme"). What has to
// stay dark is named in the CSS and marked in the components; these check that the two still agree.

const read = (path: string) => readFileSync(resolve(__dirname, "../..", path), "utf8");
const css = read("app/globals.css");

describe("dark theme", () => {
  it("keeps the media viewer dark, backdrop and window", () => {
    const viewer = read("components/media/MediaViewer.tsx");
    expect(viewer.match(/^\s*data-theme-keep$/gm)).toHaveLength(2);
    expect(css).toContain('html[data-theme="dark"] [data-theme-keep] {');
    // Or its pictures, inverted back once for the page, would be inverted a third time.
    expect(css).toContain('html[data-theme="dark"] [data-theme-keep] :is(img, video, iframe)');
  });

  it("dims the page behind a window instead of lightening it", () => {
    expect(css).toContain('.inset-0[class*="bg-black/"]:not([class*="bg-black/0"])');
    for (const file of ["components/ui/dialog.tsx", "components/ui/alert-dialog.tsx"]) {
      expect(read(file)).toMatch(/fixed inset-0 z-50 bg-black\/50/);
    }
  });

  it("casts dark shadows, not a light glow", () => {
    expect(css).toMatch(/html\[data-theme="dark"\] \* \{\s*--tw-shadow-color:/);
  });
});
