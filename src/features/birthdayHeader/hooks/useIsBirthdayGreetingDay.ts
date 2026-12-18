import { useEffect, useState } from "react";
import { isBirthdayGreetingDay } from "../birthdayHeader.logic";

/**
 * True on the days the birthday greeting shows. It starts false and settles after mount, so the
 * server's HTML and the first client render always agree, whatever the clock says.
 */
export function useIsBirthdayGreetingDay(): boolean {
  const [birthday, setBirthday] = useState(false);
  useEffect(() => {
    setBirthday(isBirthdayGreetingDay(new Date()));
  }, []);
  return birthday;
}
