"use client";

import { PageHeader } from "@/components/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BudgetsTab } from "@/features/maintenanceSettings/components/BudgetsTab";
import { DamageCategoriesTab } from "@/features/maintenanceSettings/components/DamageCategoriesTab";

/**
 * Maintenance Settings, under Configuration. Open to an administrator and a maintainer only: the
 * path is in their `allowedPaths` (accessConfig.ts) and in nobody else's, so the redirect guard
 * sends everyone else back to their home page. Each tab is one setting: Damage Categories, then
 * Budget; the next ones are added here.
 */
export default function MaintenanceSettingsPage() {
  return (
    <main>
      <PageHeader
        title="Maintenance Settings"
        subtitle="Options for how maintenance works. Only administrators and maintainers can see this page."
      />
      <Tabs defaultValue="damage-categories">
        <TabsList className="mb-2">
          <TabsTrigger value="damage-categories">Damage Categories</TabsTrigger>
          <TabsTrigger value="budget">Budget</TabsTrigger>
        </TabsList>
        <TabsContent value="damage-categories">
          <DamageCategoriesTab />
        </TabsContent>
        <TabsContent value="budget">
          <BudgetsTab />
        </TabsContent>
      </Tabs>
    </main>
  );
}
