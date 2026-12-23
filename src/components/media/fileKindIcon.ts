import {
  File,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  type LucideIcon,
} from "lucide-react";
import type { FileKind } from "@/lib/files/files";

/** The icon and color of each kind of file, the same everywhere a file is listed. */
export const FILE_KIND_ICON: Record<FileKind, { icon: LucideIcon; color: string }> = {
  image: { icon: ImageIcon, color: "text-red-500" },
  video: { icon: Film, color: "text-purple-600" },
  audio: { icon: Music, color: "text-amber-600" },
  pdf: { icon: FileText, color: "text-red-600" },
  sheet: { icon: FileSpreadsheet, color: "text-green-600" },
  doc: { icon: FileText, color: "text-blue-600" },
  other: { icon: File, color: "text-gray-500" },
};
