"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Download,
  File,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  X,
  type LucideIcon,
} from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import {
  attachmentUrl,
  canPreview,
  fileKind,
  formatFileSize,
  type EmailAttachmentView,
  type FileKind,
} from "../logic/emailAttachments";

// An email's files as Gmail shows them: a row of cards under the body, each with a picture of the
// file (or its type's icon) and its name. Hovering shows the size and a download button; clicking
// opens pictures and PDFs in a dark preview over the page, and downloads anything else.

const KIND_ICON: Record<FileKind, { icon: LucideIcon; color: string }> = {
  image: { icon: ImageIcon, color: "text-red-500" },
  pdf: { icon: FileText, color: "text-red-600" },
  sheet: { icon: FileSpreadsheet, color: "text-green-600" },
  doc: { icon: FileText, color: "text-blue-600" },
  other: { icon: File, color: "text-gray-500" },
};

type Source = { mailbox: string; googleId: string };

const urlOf = (source: Source, file: EmailAttachmentView, download = false) =>
  attachmentUrl({ ...source, partId: file.partId, download });

function AttachmentCard({
  source,
  file,
  onOpen,
}: {
  source: Source;
  file: EmailAttachmentView;
  onOpen: () => void;
}) {
  const kind = fileKind(file.contentType, file.fileName);
  const { icon: Icon, color } = KIND_ICON[kind];
  const [thumbFailed, setThumbFailed] = useState(false);
  const size = formatFileSize(file.sizeBytes);

  return (
    <div className="group relative h-[120px] w-[180px] overflow-hidden rounded-md border border-gray-200 bg-white">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${file.fileName}`}
        className="flex h-full w-full cursor-pointer flex-col text-left"
      >
        <span className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-gray-100">
          {kind === "image" && !thumbFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={urlOf(source, file)}
              alt=""
              loading="lazy"
              onError={() => setThumbFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <Icon className={`size-10 ${color}`} strokeWidth={1.5} />
          )}
        </span>
        <span className="flex h-9 shrink-0 items-center gap-2 border-t border-gray-200 px-2.5">
          <Icon className={`size-4 shrink-0 ${color}`} />
          <span className="truncate text-xs font-medium text-gray-700">{file.fileName}</span>
        </span>
      </button>

      {/* Gmail's hover: the name and size over a dark veil, with a download button. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gray-900/70 p-2.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <div className="min-w-0">
          <p className="line-clamp-2 break-words text-xs font-medium text-white">{file.fileName}</p>
          {size && <p className="mt-0.5 text-[11px] text-gray-300">{size}</p>}
        </div>
        <div className="flex justify-end">
          <AppTooltip content="Download">
            <a
              href={urlOf(source, file, true)}
              download={file.fileName}
              aria-label={`Download ${file.fileName}`}
              className="pointer-events-auto flex size-8 items-center justify-center rounded-full bg-white/90 text-gray-700 transition-colors hover:bg-white"
            >
              <Download className="size-4" />
            </a>
          </AppTooltip>
        </div>
      </div>
    </div>
  );
}

function AttachmentPreview({
  source,
  file,
  onClose,
}: {
  source: Source;
  file: EmailAttachmentView;
  onClose: () => void;
}) {
  const kind = fileKind(file.contentType, file.fileName);
  const { icon: Icon } = KIND_ICON[kind];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={file.fileName}
      onClick={onClose}
      className="fixed inset-0 z-[1000] flex flex-col bg-gray-950/85"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-14 shrink-0 items-center gap-3 bg-gradient-to-b from-black/60 to-transparent px-4 text-white"
      >
        <Icon className="size-5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.fileName}</span>
        <AppTooltip content="Download" side="bottom">
          <a
            href={urlOf(source, file, true)}
            download={file.fileName}
            aria-label="Download"
            className="flex size-10 items-center justify-center rounded-full hover:bg-white/15"
          >
            <Download className="size-5" />
          </a>
        </AppTooltip>
        <AppTooltip content="Close" side="bottom">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-10 cursor-pointer items-center justify-center rounded-full hover:bg-white/15"
          >
            <X className="size-5" />
          </button>
        </AppTooltip>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        {kind === "pdf" ? (
          <iframe
            title={file.fileName}
            src={urlOf(source, file)}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-5xl rounded bg-white"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={urlOf(source, file)}
            alt={file.fileName}
            onClick={(e) => e.stopPropagation()}
            className="max-h-full max-w-full object-contain shadow-2xl"
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The cards under an email's body. Renders nothing when the email has no files to show. */
export function EmailAttachments({
  mailbox,
  googleId,
  files,
}: {
  mailbox: string;
  googleId: string;
  files: EmailAttachmentView[];
}) {
  const [previewing, setPreviewing] = useState<EmailAttachmentView | null>(null);
  if (files.length === 0) return null;
  const source = { mailbox, googleId };

  const open = (file: EmailAttachmentView) => {
    if (canPreview(fileKind(file.contentType, file.fileName))) {
      setPreviewing(file);
      return;
    }
    const a = document.createElement("a");
    a.href = urlOf(source, file, true);
    a.download = file.fileName;
    a.click();
  };

  return (
    <div className="px-6 pb-4 pl-18">
      <div className="mb-3 border-t border-gray-200 pt-3 text-sm font-medium text-gray-600">
        {files.length === 1 ? "One attachment" : `${files.length} attachments`}
      </div>
      <div className="flex flex-wrap gap-3">
        {files.map((file) => (
          <AttachmentCard key={file.id} source={source} file={file} onOpen={() => open(file)} />
        ))}
      </div>
      {previewing && (
        <AttachmentPreview source={source} file={previewing} onClose={() => setPreviewing(null)} />
      )}
    </div>
  );
}
