import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createServiceAccountJwt,
  findOrCreateDayFolder,
  getAccessToken,
  pickExpiredDayFolders,
  trashExpiredDayFolders,
  uploadToSharedDrive,
} from "./googleDrive";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const key = {
  client_email: "db-backup@example.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
};

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());

describe("createServiceAccountJwt", () => {
  it("signs RS256 claims for the Drive scope that expire after an hour", () => {
    const jwt = createServiceAccountJwt(key, 1_000);
    const [header, claims, signature] = jwt.split(".");

    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decode(claims)).toEqual({
      iss: key.client_email,
      scope: "https://www.googleapis.com/auth/drive",
      aud: "https://oauth2.googleapis.com/token",
      iat: 1_000,
      exp: 4_600,
    });
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${header}.${claims}`);
    expect(verifier.verify(publicKey, Buffer.from(signature, "base64url"))).toBe(true);
  });
});

describe("getAccessToken", () => {
  it("trades the JWT for a token", async () => {
    const fetchFn = vi.fn(async () => Response.json({ access_token: "tok" }));
    expect(await getAccessToken(key, fetchFn as typeof fetch, 1_000)).toBe("tok");
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(String(init.body)).toContain(
      "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer",
    );
  });

  it("throws on a refused key", async () => {
    const fetchFn = vi.fn(async () => new Response("invalid_grant", { status: 400 }));
    await expect(getAccessToken(key, fetchFn as typeof fetch)).rejects.toThrow("400");
  });
});

describe("uploadToSharedDrive", () => {
  const file = join(mkdtempSync(join(tmpdir(), "drive-test-")), "backup.age");
  writeFileSync(file, "encrypted-bytes");

  function driveFetch(storedSize: string) {
    const sent: string[] = [];
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response(null, {
          status: 200,
          headers: { location: "https://upload.example/session" },
        });
      }
      sent.push(await new Response(init?.body).text());
      return Response.json({ id: "file1", name: "backup.age", size: storedSize });
    });
    return Object.assign(fetchFn, { sent });
  }

  it("puts the file in the Shared Drive and streams the bytes", async () => {
    const fetchFn = driveFetch("15");
    const result = await uploadToSharedDrive({
      accessToken: "tok",
      parentId: "FOLDER",
      filePath: file,
      name: "backup.age",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result).toEqual({ id: "file1", name: "backup.age", size: 15 });

    const [startUrl, startInit] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(startUrl).toContain("supportsAllDrives=true");
    expect(JSON.parse(String(startInit.body))).toEqual({ name: "backup.age", parents: ["FOLDER"] });
    const [putUrl] = fetchFn.mock.calls[1] as unknown as [string];
    expect(putUrl).toBe("https://upload.example/session");
    expect(fetchFn.sent).toEqual(["encrypted-bytes"]);
  });

  it("fails when Drive stored a different size", async () => {
    await expect(
      uploadToSharedDrive({
        accessToken: "tok",
        parentId: "FOLDER",
        filePath: file,
        name: "backup.age",
        fetchFn: driveFetch("3") as unknown as typeof fetch,
      }),
    ).rejects.toThrow("expected 15");
  });

  it("asks Drive to turn a CSV into a Google Sheet, with no size check", async () => {
    const fetchFn = driveFetch("");
    const result = await uploadToSharedDrive({
      accessToken: "tok",
      parentId: "FOLDER",
      filePath: file,
      name: "signed_events",
      asGoogleSheet: true,
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result.id).toBe("file1");
    const [, startInit] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(startInit.body))).toEqual({
      name: "signed_events",
      parents: ["FOLDER"],
      mimeType: "application/vnd.google-apps.spreadsheet",
    });
    expect((startInit.headers as Record<string, string>)["X-Upload-Content-Type"]).toBe("text/csv");
  });
});

describe("pickExpiredDayFolders", () => {
  const folders = (...names: string[]) => names.map((name) => ({ id: name, name }));

  it("keeps today and the 30 days before it, picks older ones", () => {
    const all = folders("2026-12-04", "2026-11-04", "2026-11-03", "2026-10-01");
    expect(pickExpiredDayFolders(all, "2026-12-04", 30).map((f) => f.name)).toEqual([
      "2026-11-03",
      "2026-10-01",
    ]);
  });

  it("counts across month and year ends", () => {
    const all = folders("2025-12-31", "2025-12-01", "2025-11-30");
    expect(pickExpiredDayFolders(all, "2025-12-31", 30).map((f) => f.name)).toEqual(["2025-11-30"]);
    expect(pickExpiredDayFolders(folders("2025-12-15"), "2026-01-15", 30)).toHaveLength(1);
  });

  it("never picks a folder that is not named YYYY-MM-DD", () => {
    const all = folders("archive", "2020-1-1", "2020-01-01 old", "keep 2020-01-01", "2020-01-01");
    expect(pickExpiredDayFolders(all, "2026-12-04", 30).map((f) => f.name)).toEqual(["2020-01-01"]);
  });

  it("refuses a malformed today", () => {
    expect(() => pickExpiredDayFolders([], "2026-12-4", 30)).toThrow("YYYY-MM-DD");
  });
});

describe("findOrCreateDayFolder", () => {
  it("returns an existing folder without creating one", async () => {
    const fetchFn = vi.fn(async () => Response.json({ files: [{ id: "f1", name: "2026-12-04" }] }));
    const id = await findOrCreateDayFolder({
      accessToken: "tok",
      driveId: "DRIVE",
      name: "2026-12-04",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(id).toBe("f1");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url] = fetchFn.mock.calls[0] as unknown as [string];
    const q = new URL(url).searchParams.get("q");
    expect(q).toContain("'DRIVE' in parents");
    expect(q).toContain("name = '2026-12-04'");
    expect(q).toContain("trashed = false");
  });

  it("creates the folder at the drive root when missing", async () => {
    const fetchFn = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? Response.json({ id: "new", name: "2026-12-04" })
        : Response.json({ files: [] }),
    );
    const id = await findOrCreateDayFolder({
      accessToken: "tok",
      driveId: "DRIVE",
      name: "2026-12-04",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(id).toBe("new");
    const createBody = JSON.parse(
      String((fetchFn.mock.calls[1] as unknown as [string, RequestInit])[1].body),
    );
    expect(createBody).toEqual({
      name: "2026-12-04",
      mimeType: "application/vnd.google-apps.folder",
      parents: ["DRIVE"],
    });
  });

  it("refuses a name that is not a day", async () => {
    await expect(
      findOrCreateDayFolder({ accessToken: "t", driveId: "D", name: "../x", fetchFn: vi.fn() }),
    ).rejects.toThrow("Not a day folder name");
  });
});

describe("trashExpiredDayFolders", () => {
  it("trashes only expired day folders, across pages", async () => {
    const patched: string[] = [];
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        expect(JSON.parse(String(init.body))).toEqual({ trashed: true });
        patched.push(new URL(url).pathname.split("/").pop()!);
        return Response.json({});
      }
      const page = new URL(url).searchParams.get("pageToken");
      return page
        ? Response.json({
            files: [
              { id: "old2", name: "2026-10-01" },
              { id: "x", name: "notes" },
            ],
          })
        : Response.json({
            files: [
              { id: "old1", name: "2026-11-01" },
              { id: "keep", name: "2026-12-01" },
            ],
            nextPageToken: "p2",
          });
    });

    const trashed = await trashExpiredDayFolders({
      accessToken: "tok",
      driveId: "DRIVE",
      today: "2026-12-04",
      keepDays: 30,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(trashed).toEqual(["2026-11-01", "2026-10-01"]);
    expect(patched).toEqual(["old1", "old2"]);
  });
});
