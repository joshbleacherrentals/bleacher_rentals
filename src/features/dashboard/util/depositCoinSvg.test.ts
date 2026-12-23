import { describe, it, expect } from "vitest";
import { DEPOSIT_COIN_FILL, DEPOSIT_COIN_SVG } from "./depositCoinSvg";

const paths = [...DEPOSIT_COIN_SVG.matchAll(/<path [^>]*>/g)].map((m) => m[0]);

describe("the deposit coin drawing", () => {
  it("is the badge outline and the two strokes of the dollar sign, badge first", () => {
    expect(paths).toHaveLength(3);
    // The scalloped badge outline of lucide `badge-dollar-sign`; the dollar sign is drawn after it.
    expect(paths[0]).toContain('d="M3.85 8.62');
  });

  it("fills the badge with an opaque colour, so the name under the coin does not show through", () => {
    expect(DEPOSIT_COIN_FILL).toMatch(/^#[0-9a-f]{6}$/i);
    expect(paths[0]).toContain(`fill="${DEPOSIT_COIN_FILL}"`);
    expect(paths[0]).not.toMatch(/opacity/);
  });

  it("draws the dollar sign as strokes only, on top of the filled badge", () => {
    expect(paths[1]).toContain('fill="none"');
    expect(paths[2]).toContain('fill="none"');
  });
});
