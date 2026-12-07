"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import {
  usePartCategories,
  usePartDrivers,
  usePartRows,
  usePartZones,
} from "../hooks/usePartsInventory";
import { filterParts, orderParts, totalsOf, type PartRow } from "../utils/partRows";
import { PartWindow } from "./PartWindow";
import { PartsTable } from "./PartsTable";

export type PartsInventoryPageViewProps = {
  /** Every part that is not deleted; the view searches and orders them itself. */
  rows: readonly PartRow[];
  isLoading: boolean;
  search: string;
  onSearchChange: (search: string) => void;
  onAdd: () => void;
  onOpen: (row: PartRow) => void;
};

/**
 * The page without its state or its window: the header with Add, the search box, the table and the
 * row of totals, drawn from the rows it is given and the text of the search. Plain props, so it is
 * tested without React state.
 */
export function PartsInventoryPageView({
  rows,
  isLoading,
  search,
  onSearchChange,
  onAdd,
  onOpen,
}: PartsInventoryPageViewProps) {
  const shown = useMemo(() => orderParts(filterParts(rows, search)), [rows, search]);
  const totals = useMemo(() => totalsOf(shown), [shown]);

  return (
    <div>
      <PageHeader
        title="Parts Inventory"
        subtitle="Only administrators and maintainers can see this page."
        action={
          <Button onClick={onAdd} className="bg-greenAccent hover:bg-greenAccent/90">
            <Plus className="size-4" aria-hidden="true" />
            Add part
          </Button>
        }
      />
      <div className="mb-3">
        <div className="relative min-w-[220px] sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search parts"
            placeholder="Search parts..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="block h-9 w-full rounded-md border border-gray-300 bg-white pr-3 pl-8 text-sm text-gray-900 focus:ring-2 focus:ring-greenAccent focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
          />
        </div>
      </div>
      {isLoading && rows.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <p className="text-gray-500">Loading parts...</p>
        </div>
      ) : (
        <PartsTable
          rows={shown}
          totals={totals}
          emptyMessage={rows.length === 0 ? "No parts yet." : "No parts found."}
          onOpen={onOpen}
        />
      )}
    </div>
  );
}

/**
 * The Parts Inventory page (docs/specs/parts-inventory-page.md): the list of the on-hand parts with
 * a search and a row of totals, and the window to add, change and delete a part. The path is in the
 * `allowedPaths` of an administrator and a maintainer only (accessConfig.ts), so both may do
 * everything here. The search lives in memory (§3.1). The window gets a snapshot of the part taken
 * at the click.
 */
export default function PartsInventoryPage() {
  const { rows, isLoading } = usePartRows();
  const { categories } = usePartCategories();
  const zones = usePartZones();
  const drivers = usePartDrivers();

  const [search, setSearch] = useState("");
  const [windowOpen, setWindowOpen] = useState(false);
  const [selected, setSelected] = useState<PartRow | null>(null);

  const openPart = (row: PartRow) => {
    setSelected(row);
    setWindowOpen(true);
  };
  const addPart = () => {
    setSelected(null);
    setWindowOpen(true);
  };

  return (
    <>
      <PartsInventoryPageView
        rows={rows}
        isLoading={isLoading}
        search={search}
        onSearchChange={setSearch}
        onAdd={addPart}
        onOpen={openPart}
      />
      <PartWindow
        open={windowOpen}
        onClose={() => setWindowOpen(false)}
        part={selected}
        zones={zones}
        drivers={drivers}
        categories={categories}
      />
    </>
  );
}
