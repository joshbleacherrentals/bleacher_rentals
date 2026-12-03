import { PageHeader } from "@/components/PageHeader";

/**
 * Maintenance Settings, under Configuration. Open to an administrator and a maintainer only: the
 * path is in their `allowedPaths` (accessConfig.ts) and in nobody else's, so the redirect guard
 * sends everyone else back to their home page. It is empty for now; the options that only these
 * two roles may set will be added here.
 */
export default function MaintenanceSettingsPage() {
  return (
    <PageHeader
      title="Maintenance Settings"
      subtitle="Options for how maintenance works. Only administrators and maintainers can see this page."
    />
  );
}
