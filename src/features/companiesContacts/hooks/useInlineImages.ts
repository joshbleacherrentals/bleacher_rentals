"use client";

import { useEffect, useState } from "react";
import { attachmentUrl, type EmailAttachmentView } from "../logic/emailAttachments";

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * The images an email's body shows inline, fetched as data: URLs by content id. The email's frame
 * cannot load them itself (it may only show data: images, see emailFrame.ts), so the page fetches
 * them and they are written into the body. Null while they load, so the frame is built once; an
 * image that fails is left out and the body shows it as missing.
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
      images.map(async (image) => {
        const res = await fetch(attachmentUrl({ ...source, partId: image.partId }));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return [image.contentId!, await readAsDataUrl(await res.blob())] as const;
      }),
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
