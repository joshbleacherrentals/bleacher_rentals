import { expect, it } from "vitest";
import { typingText } from "./typingText";

it("names one or two people, and no more", () => {
  expect(typingText([])).toBe("");
  expect(typingText(["Ann Lee"])).toBe("Ann Lee is typing");
  expect(typingText(["Ann Lee", "Sam Reed"])).toBe("Ann Lee and Sam Reed are typing");
  expect(typingText(["Ann Lee", "Sam Reed", "Joe Fox"])).toBe("Several people are typing");
});
