import { describe, expect, it } from "vitest";
import { isStoredKind, toCommunicationRow, type AlloItem } from "./toCommunicationRow";

const NOW = "2026-12-07T19:00:00.000Z";
const user = { id: "usr-1", name: "Sam Douglas", email: "sam@bleacherrentals.com" };

// Shapes as Allô returned them on 2026-12-07 (GET /v2/api/conversations/items/{id}).
const call: AlloItem = {
  id: "cll-1",
  type: "CALL",
  direction: "OUTBOUND",
  allo_number: "+19055813833",
  contact_number: "+17064904772",
  user,
  date: "2026-12-07T17:31:45Z",
  duration: 313,
  result: "ANSWERED",
  recording_duration: 290,
  summary: "# Summary",
  transcript: [{ source: "EXTERNAL", time: "2026-12-07T17:31:49Z", text: "Hello?" }],
};

const mms: AlloItem = {
  id: "msg-2",
  type: "SMS",
  direction: "INBOUND",
  allo_number: "+19055813833",
  contact_number: "+17064904772",
  user,
  date: "2026-12-07T17:59:35Z",
  content: "",
  status: "DELIVERED",
  message_type: "MMS",
  attachments: [
    {
      file_name: "photo.png",
      content_type: "image/png",
      file_size: 556500,
      download_url: "https://expires",
    },
  ],
};

describe("toCommunicationRow", () => {
  it("maps a call, keeping Allô's values and the whole item", () => {
    const out = toCommunicationRow(call, NOW)!;
    expect(out.row).toEqual({
      allo_id: "cll-1",
      kind: "CALL",
      direction: "OUTBOUND",
      occurred_at: "2026-12-07T17:31:45Z",
      allo_line_e164: "+19055813833",
      counterparty_e164: "+17064904772",
      handled_by_allo_user_id: "usr-1",
      handled_by_name: "Sam Douglas",
      handled_by_email: "sam@bleacherrentals.com",
      call_result: "ANSWERED",
      duration_seconds: 313,
      recording_duration_seconds: 290,
      summary: "# Summary",
      transcript: call.transcript,
      content: null,
      sms_status: null,
      message_type: null,
      raw: call,
      updated_at: NOW,
    });
    expect(out.attachments).toEqual([]);
  });

  it("maps a picture-only MMS with an empty body and its file, never the expiring link", () => {
    const out = toCommunicationRow(mms, NOW)!;
    expect(out.row).toMatchObject({
      kind: "SMS",
      content: "",
      sms_status: "DELIVERED",
      message_type: "MMS",
      call_result: null,
      summary: null,
      transcript: null,
    });
    expect(out.attachments).toEqual([
      { file_name: "photo.png", content_type: "image/png", file_size_bytes: 556500 },
    ]);
  });

  it("leaves call fields empty when Allô omits them (a missed call)", () => {
    const missed = { ...call, result: "CLOSED", summary: undefined, transcript: undefined };
    expect(toCommunicationRow(missed, NOW)!.row).toMatchObject({
      call_result: "CLOSED",
      summary: null,
      transcript: null,
    });
  });

  it("has no handler when Allô sends no user", () => {
    expect(toCommunicationRow({ ...call, user: null }, NOW)!.row).toMatchObject({
      handled_by_allo_user_id: null,
      handled_by_name: null,
      handled_by_email: null,
    });
  });

  it("skips faxes and unknown kinds", () => {
    expect(toCommunicationRow({ ...call, type: "FAX" }, NOW)).toBeNull();
    expect(isStoredKind({ type: "FAX" })).toBe(false);
    expect(isStoredKind({ type: "SMS" })).toBe(true);
  });

  it.each(["id", "direction", "date", "allo_number", "contact_number"] as const)(
    "skips an item without %s",
    (field) => {
      expect(toCommunicationRow({ ...call, [field]: undefined }, NOW)).toBeNull();
    },
  );
});
