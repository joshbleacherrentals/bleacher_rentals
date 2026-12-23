"use client";

import { useState } from "react";
import { AudioCard } from "@/components/media/AudioCard";
import { FileCard } from "@/components/media/FileCard";
import { MediaViewer, isViewable, type MediaItem } from "@/components/media/MediaViewer";
import { fileKind } from "@/lib/files/files";
import { attachmentUrl, canPreview, type EmailAttachmentView } from "../logic/emailAttachments";

// An email's files as Gmail shows them: a row of cards under the body. Clicking one opens pictures
// and PDFs in the media viewer over the page, and downloads anything else. Audio plays in its card.

type Source = { mailbox: string; googleId: string };

const urlOf = (source: Source, file: EmailAttachmentView, download = false) =>
  attachmentUrl({ ...source, partId: file.partId, download });

function viewerItem(source: Source, file: EmailAttachmentView): MediaItem[] {
  const kind = fileKind(file.contentType, file.fileName);
  if (!canPreview(kind) || !isViewable(kind)) return [];
  return [
    {
      id: file.id,
      name: file.fileName,
      kind,
      url: urlOf(source, file),
      downloadUrl: urlOf(source, file, true),
    },
  ];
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
  const [openAt, setOpenAt] = useState<number | null>(null);
  if (files.length === 0) return null;
  const source = { mailbox, googleId };
  const items = files.flatMap((file) => viewerItem(source, file));

  const open = (file: EmailAttachmentView) => {
    const at = items.findIndex((item) => item.id === file.id);
    if (at !== -1) {
      setOpenAt(at);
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
        {files.map((file) => {
          const kind = fileKind(file.contentType, file.fileName);
          if (kind === "audio") {
            return (
              <AudioCard
                key={file.id}
                name={file.fileName}
                contentType={file.contentType}
                url={urlOf(source, file)}
                downloadUrl={urlOf(source, file, true)}
                fetchOnPlay
              />
            );
          }
          return (
            <FileCard
              key={file.id}
              name={file.fileName}
              kind={kind}
              sizeBytes={file.sizeBytes}
              thumbnailUrl={kind === "image" ? urlOf(source, file) : null}
              downloadUrl={urlOf(source, file, true)}
              onOpen={() => open(file)}
            />
          );
        })}
      </div>
      {openAt !== null && (
        <MediaViewer items={items} startIndex={openAt} onClose={() => setOpenAt(null)} />
      )}
    </div>
  );
}
