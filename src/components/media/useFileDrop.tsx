"use client";

import { useRef, useState, type DragEvent } from "react";

const carriesFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/**
 * Files dropped on an area. Spread `dropProps` on a `relative` element and show `FileDropOverlay` in
 * it while `dragging`. Enter and leave fire for every child, so a count says when the drag has
 * really left the area.
 */
export function useFileDrop(onFiles: (files: File[]) => void, enabled = true) {
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);

  const dropProps = {
    onDragEnter: (event: DragEvent) => {
      if (!enabled || !carriesFiles(event)) return;
      event.preventDefault();
      depth.current += 1;
      setDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (enabled && carriesFiles(event)) event.preventDefault();
    },
    onDragLeave: (event: DragEvent) => {
      if (!enabled || !carriesFiles(event)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      if (!enabled || !carriesFiles(event)) return;
      event.preventDefault();
      depth.current = 0;
      setDragging(false);
      onFiles(Array.from(event.dataTransfer.files));
    },
  };

  return { dragging: dragging && enabled, dropProps };
}

/** "Drop files here", over the whole area. It covers any iframe in it, which would take the drag. */
export function FileDropOverlay() {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center rounded border-2 border-dashed border-blue-400 bg-blue-50/90 text-base font-medium text-blue-700">
      Drop files here
    </div>
  );
}
