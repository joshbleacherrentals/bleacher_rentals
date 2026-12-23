import {
  Calculator,
  FileText,
  LayoutDashboard,
  type LucideIcon,
  MessageCircle,
  Sparkles,
  Truck,
  Wrench,
} from "lucide-react";

/** The tags of a change. A short, fixed list, so that nobody adds a near-duplicate. */
export const AREAS = {
  quotes: { label: "Quotes & Bookings", icon: FileText },
  "work-trackers": { label: "Work Trackers", icon: Truck },
  accounting: { label: "Accounting", icon: Calculator },
  bleachers: { label: "Bleachers & Repairs", icon: Wrench },
  messages: { label: "Messages", icon: MessageCircle },
  dashboard: { label: "Dashboard", icon: LayoutDashboard },
  general: { label: "General", icon: Sparkles },
} satisfies Record<string, { label: string; icon: LucideIcon }>;

export type AreaKey = keyof typeof AREAS;
export const AREA_KEYS = Object.keys(AREAS) as AreaKey[];
