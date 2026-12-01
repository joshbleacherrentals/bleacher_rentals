import { defineRoiTests } from "./helpers/roiTests";

// docs/specs/accountant-roi-05-tab.md §4, S1 to S13, as an accountant. S13 needs the sync rules of
// docs/specs/accountant-roi-01-access.md to be deployed. Written, not run locally (project rule).
defineRoiTests("accountant");
