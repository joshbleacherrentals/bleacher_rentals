import { describe, expect, it } from "vitest";
import {
  callResult,
  formatDuration,
  formatFileSize,
  formatLine,
  groupByDay,
  parseTranscript,
  toCallView,
  toTextView,
  type CommunicationRow,
} from "./communicationView";

const row = (over: Partial<CommunicationRow>): CommunicationRow => ({
  id: "row-1",
  allo_id: "cll-1",
  kind: "CALL",
  direction: "OUTBOUND",
  occurred_at: "2026-12-07T17:31:45Z",
  allo_line_e164: "+19055813833",
  handled_by_name: "Sam Douglas",
  call_result: "ANSWERED",
  duration_seconds: 313,
  recording_duration_seconds: 290,
  summary: "# Summary",
  transcript: JSON.stringify([
    { source: "EXTERNAL", time: "2026-12-07T17:31:49Z", text: "Hello?" },
    { source: "USER", time: "2026-12-07T17:31:50Z", text: "Hey Heath," },
  ]),
  content: null,
  sms_status: null,
  message_type: null,
  ...over,
});

describe("callResult", () => {
  it("words Allô's results and counts both kinds of missed call as missed", () => {
    expect(callResult("ANSWERED")).toEqual({ label: "Answered", tone: "good" });
    expect(callResult("RECEIVED").tone).toBe("missed");
    expect(callResult("CLOSED").tone).toBe("missed");
    expect(callResult("FAILED_EXTERNAL")).toEqual({ label: "Failed", tone: "bad" });
  });

  it("still shows a result Allô adds later", () => {
    expect(callResult("SENT_TO_QUEUE")).toEqual({ label: "Sent to queue", tone: "neutral" });
    expect(callResult(null)).toEqual({ label: "Unknown", tone: "neutral" });
  });
});

describe("formatting", () => {
  it.each([
    [313, "5:13"],
    [59, "0:59"],
    [3725, "1:02:05"],
    [0, null],
    [null, null],
  ])("duration %s → %s", (s, text) => expect(formatDuration(s)).toBe(text));

  it("formats North American lines and leaves others alone", () => {
    expect(formatLine("+19055813833")).toBe("905-581-3833");
    expect(formatLine("+442079460958")).toBe("+442079460958");
    expect(formatLine(null)).toBeNull();
  });

  it.each([
    [512, "512 B"],
    [556500, "543 KB"],
    [5 * 1024 * 1024, "5.0 MB"],
    [null, null],
  ])("file size %s → %s", (bytes, text) => expect(formatFileSize(bytes)).toBe(text));
});

describe("parseTranscript", () => {
  it("labels our side and theirs and drops empty lines", () => {
    const json = JSON.stringify([
      { source: "USER", time: "t1", text: "Hi" },
      { source: "EXTERNAL", time: "t2", text: "  " },
      { source: "EXTERNAL", text: "Hello" },
    ]);
    expect(parseTranscript(json)).toEqual([
      { speaker: "us", time: "t1", text: "Hi" },
      { speaker: "them", time: null, text: "Hello" },
    ]);
  });

  it.each([null, "", "not json", '{"a":1}'])("gives no lines for %j", (json) =>
    expect(parseTranscript(json)).toEqual([]),
  );
});

describe("toCallView", () => {
  it("builds what the Calls tab shows", () => {
    expect(toCallView(row({}))).toEqual({
      id: "row-1",
      alloId: "cll-1",
      direction: "outbound",
      occurredAt: "2026-12-07T17:31:45Z",
      resultLabel: "Answered",
      resultTone: "good",
      durationText: "5:13",
      handledBy: "Sam Douglas",
      ourLine: "905-581-3833",
      summary: "# Summary",
      transcript: [
        { speaker: "them", time: "2026-12-07T17:31:49Z", text: "Hello?" },
        { speaker: "us", time: "2026-12-07T17:31:50Z", text: "Hey Heath," },
      ],
      hasRecording: true,
    });
  });

  it("has no recording, summary or transcript for a missed call", () => {
    const view = toCallView(
      row({
        call_result: "CLOSED",
        duration_seconds: 39,
        recording_duration_seconds: null,
        summary: " ",
        transcript: "[]",
      }),
    );
    expect(view).toMatchObject({ hasRecording: false, summary: null, transcript: [] });
  });
});

describe("toTextView", () => {
  const text = row({
    allo_id: "msg-1",
    kind: "SMS",
    direction: "INBOUND",
    content: "",
    sms_status: "DELIVERED",
    message_type: "MMS",
  });

  it("builds a picture-only MMS with no problem shown", () => {
    const view = toTextView(text, [
      {
        allo_communication_uuid: "row-1",
        file_name: "photo.png",
        content_type: "image/png",
        file_size_bytes: 556500,
      },
    ]);
    expect(view).toMatchObject({ direction: "inbound", body: "", problem: null });
    expect(view.attachments).toEqual([
      { fileName: "photo.png", contentType: "image/png", isImage: true, sizeText: "543 KB" },
    ]);
  });

  it("shows a status that is not delivered", () => {
    expect(toTextView({ ...text, sms_status: "FAILED" }, []).problem).toBe("Failed");
  });
});

describe("groupByDay", () => {
  it("groups by Toronto day, keeping order", () => {
    const items = [
      { occurredAt: "2026-12-07T18:00:00Z" },
      { occurredAt: "2026-12-07T05:30:00Z" }, // 00:30 in Toronto, still the 7th
      { occurredAt: "2026-12-07T04:30:00Z" }, // 23:30 on the 6th in Toronto
    ];
    expect(groupByDay(items).map((g) => [g.day, g.items.length])).toEqual([
      ["2026-12-07", 2],
      ["2026-12-06", 1],
    ]);
  });
});
