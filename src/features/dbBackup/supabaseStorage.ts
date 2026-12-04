/**
 * Copy every file in every Supabase Storage bucket to a local folder, for the backup.
 *
 * A database dump holds only the storage.objects rows (names, sizes), not the files themselves,
 * so contracts, photos and driver documents need this separate copy.
 *
 * Node built-ins only, for the same reason as googleDrive.ts.
 */
import { createWriteStream, mkdirSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

type FetchFn = typeof fetch;

export type StorageClient = { url: string; serviceRoleKey: string; fetchFn?: FetchFn };

/**
 * files: objects downloaded. skipped: names that would escape their folder on disk (see
 * safeLocalPath). failed: objects that still failed after every retry, with the reason.
 */
export type StorageBackupResult = {
  buckets: number;
  files: number;
  bytes: number;
  skipped: string[];
  failed: string[];
};

const PAGE_SIZE = 1000;

function headers(client: StorageClient): Record<string, string> {
  return { apikey: client.serviceRoleKey, Authorization: `Bearer ${client.serviceRoleKey}` };
}

export async function listBuckets(client: StorageClient): Promise<string[]> {
  const fetchFn = client.fetchFn ?? fetch;
  const res = await fetchFn(`${client.url}/storage/v1/bucket`, { headers: headers(client) });
  if (!res.ok) throw new Error(`List buckets failed: ${res.status} ${await res.text()}`);
  const buckets = (await res.json()) as { id: string }[];
  return buckets.map((b) => b.id);
}

/**
 * Every object path in a bucket. The list API returns one folder level at a time, and a folder
 * comes back as an entry with id null, so this walks down into each one.
 */
export async function listAllObjects(
  client: StorageClient,
  bucket: string,
  prefix = "",
): Promise<string[]> {
  const fetchFn = client.fetchFn ?? fetch;
  const paths: string[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const res = await fetchFn(
      `${client.url}/storage/v1/object/list/${encodeURIComponent(bucket)}`,
      {
        method: "POST",
        headers: { ...headers(client), "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix,
          limit: PAGE_SIZE,
          offset,
          sortBy: { column: "name", order: "asc" },
        }),
      },
    );
    if (!res.ok)
      throw new Error(`List ${bucket}/${prefix} failed: ${res.status} ${await res.text()}`);
    const entries = (await res.json()) as { name: string; id: string | null }[];

    for (const entry of entries) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) paths.push(...(await listAllObjects(client, bucket, path)));
      else paths.push(path);
    }
    if (entries.length < PAGE_SIZE) return paths;
  }
}

/**
 * Where an object lands on disk, or null when its name would escape the bucket's folder.
 * Object names come from uploads, so a name like "../../x" must never be written outside outDir.
 */
export function safeLocalPath(outDir: string, bucket: string, objectPath: string): string | null {
  const bucketDir = resolve(outDir, bucket);
  const target = resolve(bucketDir, objectPath);
  return target.startsWith(bucketDir + sep) ? target : null;
}

async function downloadObject(
  client: StorageClient,
  bucket: string,
  objectPath: string,
  target: string,
): Promise<number> {
  const fetchFn = client.fetchFn ?? fetch;
  const encoded = objectPath.split("/").map(encodeURIComponent).join("/");
  const res = await fetchFn(
    `${client.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`,
    {
      headers: headers(client),
    },
  );
  if (!res.ok || !res.body)
    throw new Error(`Download ${bucket}/${objectPath} failed: ${res.status}`);
  mkdirSync(dirname(target), { recursive: true });
  let bytes = 0;
  const body = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
  body.on("data", (chunk: Buffer) => (bytes += chunk.length));
  await pipeline(body, createWriteStream(target));
  return bytes;
}

/** Download every object of every bucket into outDir/<bucket>/<path>, a few at a time. */
export async function backupAllStorage(
  client: StorageClient,
  outDir: string,
  { concurrency = 8, retries = 3, retryDelayMs = 2000 } = {},
): Promise<StorageBackupResult> {
  const buckets = await listBuckets(client);
  const jobs: { bucket: string; path: string; target: string }[] = [];
  const skipped: string[] = [];
  for (const bucket of buckets) {
    for (const path of await listAllObjects(client, bucket)) {
      const target = safeLocalPath(outDir, bucket, path);
      if (target) jobs.push({ bucket, path, target });
      else skipped.push(`${bucket}/${path}`);
    }
  }

  let bytes = 0;
  let downloadedFiles = 0;
  const failed: string[] = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      // A storage row whose file is gone, or a passing network error, must not cost the backup of
      // every other file: retry, then record it and move on.
      for (let attempt = 1; ; attempt++) {
        try {
          // Await first, then add: `bytes += await …` reads bytes before the await and loses the
          // other workers' additions.
          const downloaded = await downloadObject(client, job.bucket, job.path, job.target);
          bytes += downloaded;
          downloadedFiles++;
          break;
        } catch (error) {
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
            continue;
          }
          failed.push(`${job.bucket}/${job.path}: ${(error as Error).message}`);
          break;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  return { buckets: buckets.length, files: downloadedFiles, bytes, skipped, failed };
}
