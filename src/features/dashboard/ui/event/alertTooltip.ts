import { AlertTooltipSession } from "../../util/alertTooltipSession";
import { loadAlertDetails } from "../../db/hooks/powersync/alertDetailsQuery";

/**
 * The alert tooltip of the grid. One for the whole dashboard, because only one badge is under the
 * pointer at a time. It reads the alerts from the local database, so it works offline.
 */
export const alertTooltip = new AlertTooltipSession(loadAlertDetails);
