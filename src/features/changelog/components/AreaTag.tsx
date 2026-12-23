import { AREAS, type AreaKey } from "../releases/areas";

export function AreaTag({ area }: { area: AreaKey }) {
  const { label, icon: Icon } = AREAS[area];
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs whitespace-nowrap text-gray-700">
      <Icon className="size-3" aria-hidden />
      {label}
    </span>
  );
}
