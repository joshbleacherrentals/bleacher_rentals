"use client";

import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const ID = "app-updated";

/** The corner message in a tab that still runs the version from before an announced release. */
export function showUpdateMessage(title: string) {
  toast.custom(
    (id) => (
      <div
        role="status"
        className="flex w-full items-start gap-3 rounded-lg border border-gray-200 bg-white p-4 text-gray-900 shadow-lg"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Dash was updated</p>
          <p className="mt-0.5 text-sm text-gray-700">{title}</p>
          <p className="mt-0.5 text-xs text-gray-500">Save what you are working on first.</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 cursor-pointer"
            onClick={() => window.location.reload()}
          >
            Refresh to see what&apos;s new
          </Button>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={() => toast.dismiss(id)}
          className="cursor-pointer rounded-md p-1 text-gray-500 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
        >
          <X className="size-4" />
        </button>
      </div>
    ),
    { id: ID, duration: Infinity },
  );
}
