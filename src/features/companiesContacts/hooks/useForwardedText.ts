"use client";

import { forwardableText } from "../logic/emailForward";
import { useEmailBody } from "./useEmailBody";
import { useEmailMessage } from "./useEmailMessage";

/**
 * The text of the email a forward carries (see forwardedMessageText). When `enabled`, its body is
 * loaded the way opening the email does (useEmailBody, which shares a load already under way).
 * `text` is null until the body is there, then the email's text (empty for an email with no body).
 * `error` is set when the body could not be loaded.
 */
export function useForwardedText(
  emailMessageUuid: string,
  enabled: boolean,
): { text: string | null; error: string | null } {
  const { email } = useEmailMessage(emailMessageUuid);
  const { body, error } = useEmailBody(email, enabled);

  return {
    text: enabled && body ? forwardableText(body) : null,
    error: enabled ? error : null,
  };
}
