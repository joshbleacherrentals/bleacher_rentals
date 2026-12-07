import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { backupAllStorage, listAllObjects, safeLocalPath } from "./supabaseStorage";

type Entry = { name: string; id: string | null };

/** A fake Storage API: bucket → folder prefix → entries; file contents are the object path. */
function fakeStorage(tree: Record<string, Record<string, Entry[]>>) {
  const calls: string[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    calls.push(url);
    const path = url.replace("https://sb.test/storage/v1/", "");
    if (path === "bucket") return Response.json(Object.keys(tree).map((id) => ({ id })));
    if (path.startsWith("object/list/")) {
      const bucket = decodeURIComponent(path.slice("object/list/".length));
      const { prefix, offset, limit } = JSON.parse(String(init?.body));
      return Response.json((tree[bucket][prefix] ?? []).slice(offset, offset + limit));
    }
    const [bucket, ...rest] = path.slice("object/".length).split("/");
    return new Response(`${decodeURIComponent(bucket)}:${rest.map(decodeURIComponent).join("/")}`);
  };
  return {
    client: { url: "https://sb.test", serviceRoleKey: "k", fetchFn: fetchFn as typeof fetch },
    calls,
  };
}

const file = (name: string): Entry => ({ name, id: `id-${name}` });
const folder = (name: string): Entry => ({ name, id: null });

describe("listAllObjects", () => {
  it("walks into folders", async () => {
    const { client } = fakeStorage({
      contracts: {
        "": [folder("2026"), file("a.pdf")],
        "2026": [folder("12"), file("b.pdf")],
        "2026/12": [file("c.pdf")],
      },
    });
    expect(await listAllObjects(client, "contracts")).toEqual([
      "2026/12/c.pdf",
      "2026/b.pdf",
      "a.pdf",
    ]);
  });

  it("pages through more than 1000 entries", async () => {
    const many = Array.from({ length: 2500 }, (_, i) => file(`f${i}`));
    const { client } = fakeStorage({ photos: { "": many } });
    expect(await listAllObjects(client, "photos")).toHaveLength(2500);
  });
});

describe("safeLocalPath", () => {
  it("keeps normal names inside the bucket folder", () => {
    expect(safeLocalPath("/out", "docs", "a/b.pdf")).toBe("/out/docs/a/b.pdf");
  });

  it("refuses names that climb out of the bucket folder", () => {
    expect(safeLocalPath("/out", "docs", "../other/x")).toBeNull();
    expect(safeLocalPath("/out", "docs", "../../etc/passwd")).toBeNull();
  });
});

describe("backupAllStorage", () => {
  it("downloads every file of every bucket and skips escaping names", async () => {
    const out = mkdtempSync(join(tmpdir(), "storage-test-"));
    const { client } = fakeStorage({
      contracts: { "": [folder("ev 1"), file("../evil")], "ev 1": [file("signed.pdf")] },
      photos: { "": [file("p.jpg")] },
    });

    const result = await backupAllStorage(client, out);

    expect(result).toMatchObject({ buckets: 2, files: 2, skipped: ["contracts/../evil"] });
    expect(readFileSync(join(out, "contracts/ev 1/signed.pdf"), "utf8")).toBe(
      "contracts:ev 1/signed.pdf",
    );
    expect(readFileSync(join(out, "photos/p.jpg"), "utf8")).toBe("photos:p.jpg");
    expect(existsSync(join(out, "evil"))).toBe(false);
    expect(result.bytes).toBe("contracts:ev 1/signed.pdf".length + "photos:p.jpg".length);
    expect(result.failed).toEqual([]);
  });

  it("retries a failing file, then records it and still copies the rest", async () => {
    const out = mkdtempSync(join(tmpdir(), "storage-test-"));
    const { client } = fakeStorage({
      photos: { "": [file("gone.jpg"), file("ok.jpg"), file("flaky.jpg")] },
    });
    let flakyCalls = 0;
    const base = client.fetchFn;
    client.fetchFn = (async (url: string, init?: RequestInit) => {
      if (url.endsWith("/gone.jpg")) return new Response("missing", { status: 500 });
      if (url.endsWith("/flaky.jpg") && ++flakyCalls === 1)
        return new Response("blip", { status: 503 });
      return base(url, init);
    }) as typeof fetch;

    const result = await backupAllStorage(client, out, { retries: 3, retryDelayMs: 0 });

    expect(result.files).toBe(2);
    expect(result.failed).toEqual(["photos/gone.jpg: Download photos/gone.jpg failed: 500"]);
    expect(readFileSync(join(out, "photos/ok.jpg"), "utf8")).toBe("photos:ok.jpg");
    expect(readFileSync(join(out, "photos/flaky.jpg"), "utf8")).toBe("photos:flaky.jpg");
  });
});
