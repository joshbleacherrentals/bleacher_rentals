"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { findRelease } from "../releases";
import { ReleasePage } from "./ReleasePage";

/**
 * A release's page over the whole app. Loaded only when it opens: it brings every release and its
 * examples with it.
 */
export default function ReleaseWindow({
  version,
  onClose,
}: {
  version: string;
  onClose: () => void;
}) {
  const release = findRelease(version);
  if (!release) return null;

  const onClick = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a");
    if (!link) return;
    const hash = link.getAttribute("href");
    if (hash?.startsWith("#")) {
      // A section of this release: scroll to it, and leave the address of the page behind alone.
      event.preventDefault();
      event.currentTarget.querySelector(`[id="${hash.slice(1)}"]`)?.scrollIntoView();
    } else if (link.target !== "_blank" && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      onClose();
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        data-testid="release-window"
        className="flex h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[calc(100vw-3rem)]"
        // Otherwise the first link gets the focus ring as if it were picked.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        onClick={onClick}
      >
        <DialogTitle className="sr-only">What&apos;s new: {release.title}</DialogTitle>
        <div className="min-h-0 flex-1">
          <ReleasePage release={release} basePath="/changelog" inWindow />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-white px-4 py-3">
          <Button asChild variant="outline">
            <Link href="/changelog">See all releases</Link>
          </Button>
          <PrimaryButton type="button" className="text-sm" onClick={onClose}>
            Got it
          </PrimaryButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
