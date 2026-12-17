import { useEffect, useState } from "react";
import { isChristmasSeason } from "../christmasHeader.logic";

/**
 * True during the festive season. It starts false and settles after mount, so the server's HTML
 * and the first client render always agree, whatever the clock says.
 */
export function useIsChristmasSeason(): boolean {
  const [festive, setFestive] = useState(false);
  useEffect(() => {
    setFestive(isChristmasSeason(new Date()));
  }, []);
  return festive;
}
