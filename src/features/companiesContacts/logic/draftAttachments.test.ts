import { describe, expect, it } from "vitest";
import {
  acceptFiles,
  attachmentStoragePath,
  formatFileSize,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENTS_BYTES,
  uploadPartId,
} from "./draftAttachments";

const MB = 1024 * 1024;

describe("formatFileSize", () => {
  it("writes sizes the way Gmail does", () => {
    expect(formatFileSize(512)).toBe("512B");
    expect(formatFileSize(51 * 1024)).toBe("51K");
    expect(formatFileSize(1.2 * MB)).toBe("1.2M");
    expect(formatFileSize(2 * MB)).toBe("2M");
    expect(formatFileSize(14.6 * MB)).toBe("15M");
    expect(formatFileSize(null)).toBe("");
  });
});

describe("acceptFiles", () => {
  it("takes files until the 25 MB limit, saying why the rest cannot go", () => {
    const files = [
      { name: "a.pdf", size: 10 * MB },
      { name: "b.pdf", size: 10 * MB },
      { name: "c.pdf", size: 1 * MB },
    ];
    const { accepted, refused } = acceptFiles(files, 6 * MB, 1);

    expect(accepted.map((f) => f.name)).toEqual(["a.pdf", "c.pdf"]);
    expect(refused).toEqual([
      { file: files[1], reason: "b.pdf would take the email over Gmail's 25 MB limit for files." },
    ]);
  });

  it("allows exactly the limit, and refuses empty files and too many files", () => {
    expect(acceptFiles([{ name: "x", size: MAX_ATTACHMENTS_BYTES }], 0, 0).accepted).toHaveLength(
      1,
    );
    expect(acceptFiles([{ name: "e.txt", size: 0 }], 0, 0).refused[0].reason).toBe(
      "e.txt is empty.",
    );
    expect(acceptFiles([{ name: "x", size: 1 }], 0, MAX_ATTACHMENTS).refused[0].reason).toMatch(
      /at most 50 files/,
    );
  });
});

describe("attachmentStoragePath", () => {
  it("files it under the writer's folder, the draft and the file, with a safe name", () => {
    expect(attachmentStoragePath("u1", "d1", "f1", "Lien discharge.pdf")).toBe(
      "u1/d1/f1/Lien discharge.pdf",
    );
    expect(attachmentStoragePath("u1", "d1", "f1", "../a/b\\c.pdf")).toBe("u1/d1/f1/__a_b_c.pdf");
    expect(attachmentStoragePath("u1", "d1", "f1", "")).toBe("u1/d1/f1/file");
  });

  it("keeps only what Supabase Storage takes in a key (a Mac screenshot has a narrow space)", () => {
    expect(
      attachmentStoragePath("u1", "d1", "f1", "Screenshot 2026-12-08 at 10.00.55\u202fAM.png"),
    ).toBe("u1/d1/f1/Screenshot 2026-12-08 at 10.00.55_AM.png");
    expect(attachmentStoragePath("u1", "d1", "f1", "Résumé #2 [final].pdf")).toBe(
      "u1/d1/f1/R_sum_ _2 _final_.pdf",
    );
  });
});

describe("uploadPartId", () => {
  it("marks an uploaded file, which has no Gmail part yet", () => {
    expect(uploadPartId("f1")).toBe("upload:f1");
  });
});
