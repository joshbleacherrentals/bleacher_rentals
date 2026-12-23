import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTooltipStore } from "../state/useTooltipStore";
import { AlertTooltipSession } from "./alertTooltipSession";
import type { AlertDetailRow } from "./alertTooltip";

type Deferred = { promise: Promise<AlertDetailRow[]>; resolve: (rows: AlertDetailRow[]) => void };

function deferred(): Deferred {
  let resolve!: (rows: AlertDetailRow[]) => void;
  const promise = new Promise<AlertDetailRow[]>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const ROWS: AlertDetailRow[] = [{ title: "No Transportation", message: "Far from the event." }];

/** Lets the promise callbacks of the session run. */
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  useTooltipStore.setState({ content: null, x: 0, y: 0 });
});

describe("AlertTooltipSession", () => {
  it("shows the alerts of the target at the pointer once they are read", async () => {
    const load = vi.fn().mockResolvedValue(ROWS);
    const session = new AlertTooltipSession(load);

    session.enter({ eventUuid: "ev-1" }, 100, 200);
    await flush();

    expect(load).toHaveBeenCalledWith({ eventUuid: "ev-1" });
    const { content, x, y } = useTooltipStore.getState();
    expect(content).toEqual({
      kind: "alerts",
      items: [{ title: "No Transportation", message: "Far from the event." }],
      more: 0,
    });
    expect([x, y]).toEqual([100, 200]);
  });

  it("shows nothing when the pointer left before the alerts were read", async () => {
    const pending = deferred();
    const session = new AlertTooltipSession(() => pending.promise);

    session.enter({ eventUuid: "ev-1" }, 10, 10);
    session.leave();
    pending.resolve(ROWS);
    await flush();

    expect(useTooltipStore.getState().content).toBeNull();
  });

  it("shows the alerts of the newest target, not of one that was left", async () => {
    const first = deferred();
    const second = deferred();
    const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const session = new AlertTooltipSession(load);

    session.enter({ eventUuid: "ev-1" }, 10, 10);
    session.enter({ eventUuid: "ev-2" }, 20, 20);
    second.resolve([{ title: "Second", message: null }]);
    first.resolve([{ title: "First", message: null }]);
    await flush();

    const content = useTooltipStore.getState().content;
    expect(content?.kind === "alerts" && content.items[0].title).toBe("Second");
  });

  it("shows the tooltip at the place the pointer has moved to meanwhile", async () => {
    const pending = deferred();
    const session = new AlertTooltipSession(() => pending.promise);

    session.enter({ eventUuid: "ev-1" }, 10, 10);
    session.move(55, 66);
    pending.resolve(ROWS);
    await flush();

    const { x, y } = useTooltipStore.getState();
    expect([x, y]).toEqual([55, 66]);
  });

  it("moves the tooltip with the pointer once it is shown", async () => {
    const session = new AlertTooltipSession(() => Promise.resolve(ROWS));
    session.enter({ eventUuid: "ev-1" }, 10, 10);
    await flush();

    session.move(70, 80);

    const { content, x, y } = useTooltipStore.getState();
    expect(content?.kind).toBe("alerts");
    expect([x, y]).toEqual([70, 80]);
  });

  it("hides the tooltip when the pointer leaves", async () => {
    const session = new AlertTooltipSession(() => Promise.resolve(ROWS));
    session.enter({ eventUuid: "ev-1" }, 10, 10);
    await flush();

    session.leave();

    expect(useTooltipStore.getState().content).toBeNull();
  });

  it("leaves the tooltip of another icon alone", async () => {
    const session = new AlertTooltipSession(() => Promise.resolve(ROWS));
    useTooltipStore.setState({ content: { kind: "text", text: "Deposit overdue — 3 days" } });

    session.leave();
    session.move(1, 2);

    expect(useTooltipStore.getState().content).toEqual({
      kind: "text",
      text: "Deposit overdue — 3 days",
    });
  });

  it("shows nothing for an alert-free target", async () => {
    const session = new AlertTooltipSession(() => Promise.resolve([]));

    session.enter({ eventUuid: "ev-1" }, 10, 10);
    await flush();

    expect(useTooltipStore.getState().content).toBeNull();
  });

  it("shows nothing and does not fail when the alerts cannot be read", async () => {
    const session = new AlertTooltipSession(() => Promise.reject(new Error("db closed")));

    session.enter({ eventUuid: "ev-1" }, 10, 10);
    await flush();

    expect(useTooltipStore.getState().content).toBeNull();
  });
});
