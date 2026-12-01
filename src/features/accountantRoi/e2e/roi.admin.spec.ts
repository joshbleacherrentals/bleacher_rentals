import { defineRoiTests } from "./helpers/roiTests";

// docs/specs/accountant-roi-05-tab.md §4, S1 to S13, as an administrator. The seeded E2E admin user
// has no `Users` row in the local database, so this spec cannot run there (see CLAUDE.md, E2E test
// users & roles). Written, not run locally (project rule).
defineRoiTests("admin");
