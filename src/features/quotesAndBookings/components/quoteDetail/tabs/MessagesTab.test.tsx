import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The tab hands the quote and whether its user may use the internal chat to the quote's timeline
// (PowerSync), stubbed to a marker.
vi.mock("./QuoteActivities", () => ({
  QuoteActivities: ({
    quoteId,
    canUseInternalChat,
  }: {
    quoteId: string;
    canUseInternalChat: boolean;
  }) => (
    <div data-testid="quote-activities" data-chat={String(canUseInternalChat)}>
      {quoteId}
    </div>
  ),
}));

import { MessagesTab } from "./MessagesTab";

const render = (useInternalChat: boolean) =>
  renderToStaticMarkup(<MessagesTab quoteId="evt-1" can={{ useInternalChat }} />);

describe("MessagesTab", () => {
  it("shows this quote's timeline, passing on whether the internal chat can be used", () => {
    expect(render(true)).toContain('data-chat="true"');
    expect(render(false)).toContain('data-chat="false"');
    expect(render(true)).toContain("evt-1");
  });
});
