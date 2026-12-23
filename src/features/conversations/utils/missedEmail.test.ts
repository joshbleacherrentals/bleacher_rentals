import { describe, expect, it } from "vitest";
import { buildMissedEmail, type MissedMessage } from "./missedEmail";

const message = (more: Partial<MissedMessage> = {}): MissedMessage => ({
  conversationUuid: "c1",
  chatName: "Event: Spring Fair",
  senderName: "Ann Lee",
  body: "can you check?",
  gifTitle: null,
  files: [],
  ...more,
});

describe("buildMissedEmail", () => {
  it("names the sender and the chat, and links to it", () => {
    const email = buildMissedEmail([message()], "https://app.test/");
    expect(email.subject).toBe("Ann Lee is waiting for you in Event: Spring Fair");
    expect(email.html).toContain('href="https://app.test/messages/internal/c1"');
    expect(email.text).toContain(
      "Ann Lee in Event: Spring Fair:\ncan you check?\nhttps://app.test/messages/internal/c1",
    );
  });

  it("puts several messages in one email", () => {
    const email = buildMissedEmail(
      [message(), message({ conversationUuid: "c2", body: "", gifTitle: "thumbs up" })],
      "https://app.test",
    );
    expect(email.subject).toBe("2 chat messages are waiting for you");
    expect(email.html).toContain("GIF: thumbs up");
    expect(email.html).toContain("/messages/internal/c2");
  });

  it("escapes what people wrote, and names files", () => {
    const { html } = buildMissedEmail(
      [
        message({
          senderName: "<b>",
          body: "",
          files: [{ fileName: "a&b.pdf", contentType: null }],
        }),
      ],
      "https://app.test",
    );
    expect(html).toContain("&lt;b&gt;");
    expect(html).toContain("File: a&amp;b.pdf");
  });
});
