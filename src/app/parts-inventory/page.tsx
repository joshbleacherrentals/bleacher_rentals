import PartsInventoryPage from "@/features/partsInventory/components/PartsInventoryPage";

/**
 * Parts Inventory, in the sidebar right after Vendors. Open to an administrator and a maintainer
 * only: the path is in their `allowedPaths` (accessConfig.ts) and in nobody else's, so the redirect
 * guard sends everyone else back to their home page. The page itself is in
 * `src/features/partsInventory` (docs/specs/parts-inventory-page.md).
 */
export default function Page() {
  return <PartsInventoryPage />;
}
