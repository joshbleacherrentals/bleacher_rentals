import type { AlertTooltipItem } from "../state/useTooltipStore";

/**
 * What an alert badge says when the pointer rests on it: each alert with its title and its
 * message (what exactly is wrong), and how many more there are than are listed.
 */
export function AlertsTooltipBody({ items, more }: { items: AlertTooltipItem[]; more: number }) {
  return (
    <div className="space-y-1.5">
      {items.map((item, i) => (
        <div key={i}>
          <div className="font-semibold">{item.title}</div>
          {item.message && <div className="text-gray-300">{item.message}</div>}
        </div>
      ))}
      {more > 0 && <div className="text-gray-400">+{more} more</div>}
    </div>
  );
}
