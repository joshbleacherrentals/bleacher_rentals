// The text of emails sent from this tab, kept until the server has saved their bodies. A sent
// email appears in the thread at once (its row is written locally and synced), but its body is
// saved by the server only once Gmail has taken it, and bodies are read from Supabase, not synced.
// So for those few seconds the email shows the text that was typed. Lost on reload, which is fine:
// by then the server has saved it.

const bodies = new Map<string, string>();

export function rememberPendingBody(emailMessageUuid: string, text: string): void {
  bodies.set(emailMessageUuid, text);
}

export function pendingBody(emailMessageUuid: string): string | null {
  return bodies.get(emailMessageUuid) ?? null;
}
