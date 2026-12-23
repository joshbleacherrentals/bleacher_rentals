"use client";

import { useEffect, useState } from "react";
import { heicAsJpeg } from "@/lib/files/heic";
import { attachmentUrl, type EmailAttachmentView } from "../logic/emailAttachments";

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Fetched images, by mailbox, email and part, kept for the session: reopening an email shows its
// pictures at once instead of asking Gmail again. A file in an email never changes.
const fetched = new Map<string, Promise<string>>();
const MAX_KEPT = 200;

function fetchDataUrl(source: { mailbox: string; googleId: string }, partId: string) {
  const id = `${source.mailbox}|${source.googleId}|${partId}`;
  let url = fetched.get(id);
  if (!url) {
    url = fetch(attachmentUrl({ ...source, partId })).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return readAsDataUrl(await heicAsJpeg(await res.blob()));
    });
    // A failure is not kept, so the next open tries again.
    url.catch(() => fetched.delete(id));
    if (fetched.size >= MAX_KEPT) fetched.delete(fetched.keys().next().value!);
    fetched.set(id, url);
  }
  return url;
}

/**
 * The images an email's body shows inline, fetched as data: URLs by content id. The email's frame
 * cannot load them itself (it may only show data: images, see emailFrame.ts), so the page fetches
 * them and they are written into the body. Null while they load: the body is shown meanwhile, with
 * blank space where they go. An image that fails is left out and the body shows it as missing.
 */
export function useInlineImages(
  source: { mailbox: string; googleId: string },
  images: EmailAttachmentView[],
): ReadonlyMap<string, string> | null {
  const key = images.map((i) => `${i.partId}:${i.contentId}`).join("|");
  const [loaded, setLoaded] = useState<{ key: string; urls: Map<string, string> } | null>(null);

  useEffect(() => {
    if (images.length === 0) return;
    let cancelled = false;
    void Promise.allSettled(
      images.map(
        async (image) => [image.contentId!, await fetchDataUrl(source, image.partId)] as const,
      ),
    ).then((results) => {
      if (cancelled) return;
      const urls = new Map<string, string>();
      for (const r of results) if (r.status === "fulfilled") urls.set(r.value[0], r.value[1]);
      setLoaded({ key, urls });
    });
    return () => {
      cancelled = true;
    };
    // `key` stands for `images`; the source is part of the email, which `key` belongs to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, source.mailbox, source.googleId]);

  if (images.length === 0) return EMPTY;
  return loaded?.key === key ? loaded.urls : null;
}

const EMPTY: ReadonlyMap<string, string> = new Map();
