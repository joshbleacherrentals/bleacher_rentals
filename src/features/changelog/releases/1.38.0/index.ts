import type { Release } from "../types";

export const release: Release = {
  version: "1.38.0",
  releasedOn: "2026-12-07",
  title: "Parts inventory and bleacher values",
  blurb:
    "A new page lists the spare parts drivers hold. Each bleacher now has a model and a value.",
  changes: [
    {
      slug: "parts-inventory",
      title: "A new Parts Inventory page",
      area: "bleachers",
      summary: "What is on hand, who has it and what it is worth.",
      big: true,
      details: `There is a new **Parts Inventory** page in the sidebar, right after **Vendors**. It lists the spare parts drivers hold, so the team can see what is on hand without a spreadsheet.

- **The table** shows each part's Driver, Zone, Category, Description, Quantity, Notes, Unit Cost and Total Cost. Total Cost is worked out from the quantity and the unit cost.
- **Search** the list with the box above the table.
- **Totals** sit under the table: the total quantity, and the total cost, kept apart for each currency (USD and CAD are never added together).
- **Add or change a part** by clicking **Add part** or a row. The driver is optional. **Delete** hides the part from the list.
- **Categories** are created and renamed from the **Category** field of the part window. A category cannot be deleted from the app.

Account managers, viewers, accountants and drivers do not see this page.`,
    },
    {
      slug: "model-and-value",
      title: "Bleacher model and asset value (Assets page)",
      area: "bleachers",
      summary: "Two new columns on the Assets page.",
      big: true,
      details: `On **Assets → Bleachers** every bleacher now has a **Model** and an **Asset Value** (in US dollars), shown as two new columns in the list.

- In the bleacher form, pick the **Model** from the list. If a model is missing, press **+** next to the field, type it (for example \`TSP15-450\`) and press **Add**. Two spellings that differ only by capitals, spaces or hyphens count as the same model, so you cannot add a duplicate by accident.
- Type the bleacher's value in **Asset Value (USD)**.
- The models and values from Sam's inventory sheet are already filled in for the bleachers that match.
- A model cannot be renamed or removed from the app once it is added.
- The **Model number** on a repair's bleacher card and the models block of **Dashboard & Analytics** now use this same list.

The Model and Asset Value are not sent to the driver app.`,
    },
  ],
  permissions: `- **Parts Inventory:** admins and maintainers can open the page, add, change and delete parts, and create or rename categories.
- **Bleacher model and asset value:** admins and maintainers can set them. Account managers and viewers can see them on the Assets page but cannot change them.`,
};
