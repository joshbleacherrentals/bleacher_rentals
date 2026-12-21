import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AlertsTooltipBody } from "./AlertsTooltipBody";

const html = (props: Parameters<typeof AlertsTooltipBody>[0]) =>
  renderToStaticMarkup(<AlertsTooltipBody {...props} />);

describe("AlertsTooltipBody", () => {
  it("shows the title and the message of each alert", () => {
    const out = html({
      items: [
        { title: "No Transportation", message: "Last known location: Toronto." },
        { title: "Scheduling Conflict", message: "Double booked." },
      ],
      more: 0,
    });

    expect(out).toContain("No Transportation");
    expect(out).toContain("Last known location: Toronto.");
    expect(out).toContain("Scheduling Conflict");
    expect(out).toContain("Double booked.");
  });

  it("shows the title of an alert that has no message", () => {
    const out = html({ items: [{ title: "Event Requirements Not Met", message: null }], more: 0 });

    expect(out).toContain("Event Requirements Not Met");
  });

  it("says how many alerts are not listed", () => {
    expect(html({ items: [{ title: "A", message: null }], more: 3 })).toContain("+3 more");
  });

  it("does not mention more alerts when all are listed", () => {
    expect(html({ items: [{ title: "A", message: null }], more: 0 })).not.toContain("more");
  });

  it("shows the text as text, not as markup", () => {
    const out = html({ items: [{ title: "<b>Bold</b>", message: "<i>x</i>" }], more: 0 });

    expect(out).not.toContain("<b>Bold</b>");
    expect(out).toContain("&lt;b&gt;Bold&lt;/b&gt;");
  });
});
