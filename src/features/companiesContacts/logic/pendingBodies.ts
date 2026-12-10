// The bodies of emails sent from this tab, kept until the server has saved their bodies. A sent
// email appears in the thread at once (its row is written locally and synced), but its body is
// saved by the server only once Gmail has taken it, and bodies are read from Supabase, not synced.
// So for those few seconds the email shows what was typed (with the signature, as it is sent). Lost on reload, which is fine:
// by then the server has saved it.

export type PendingBody = { text: string; html: string | null };

const bodies = new Map<string, PendingBody>();

export function rememberPendingBody(emailMessageUuid: string, body: PendingBody): void {
  bodies.set(emailMessageUuid, body);
}

export function pendingBody(emailMessageUuid: string): PendingBody | null {
  return bodies.get(emailMessageUuid) ?? null;
}
