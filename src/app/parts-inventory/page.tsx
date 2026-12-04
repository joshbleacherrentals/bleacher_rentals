import { PageHeader } from "@/components/PageHeader";

/**
 * Parts Inventory, in the sidebar right after Vendors. Open to an administrator and a maintainer
 * only: the path is in their `allowedPaths` (accessConfig.ts) and in nobody else's, so the redirect
 * guard sends everyone else back to their home page. The page is empty for now.
 */
export default function PartsInventoryPage() {
  return (
    <main>
      <PageHeader
        title="Parts Inventory"
        subtitle="Only administrators and maintainers can see this page."
      />
      <p className="text-sm text-muted-foreground">This page is empty for now.</p>
    </main>
  );
}
