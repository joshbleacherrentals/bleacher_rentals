"use client";

import { useCallback, useState } from "react";
import { powerSyncDb } from "@/components/providers/SystemProvider";
import { waitForEmptyUploadQueue } from "@/features/quotesAndBookings/utils/requestInvoiceCheck";
import { saveContactEmails } from "../db/saveContactEmails";
import { saveBodiesUntilDone, type ContactBodiesCall } from "../logic/contactBodies";
import type { PulledEmail } from "../logic/emailActivity";

export type PullState =
  | { status: "idle" }
  | { status: "searching" }
  | { status: "saving"; found: number }
  /** The emails are saved; the server is saving their bodies. `left` is null until it says. */
  | { status: "bodies"; found: number; added: number; left: number | null }
  | { status: "error"; message: string }
  | {
      status: "done";
      /** Emails Gmail returned for the address. */
      found: number;
      /** Of those, how many were new to our database. */
      added: number;
      mailboxesSearched: number;
      /** Mailboxes Gmail would not search (no longer served, ...). */
      mailboxesFailed: number;
      /** Emails whose body was not saved this time: each loads from Gmail when first opened. */
      bodiesLeft: number;
    };

type EndpointBody = {
  error?: string;
  messages?: PulledEmail[];
  mailboxes?: { error?: string }[];
};

/** How long to wait for the saved emails to reach the server before asking it for their bodies. */
const UPLOAD_WAIT_MS = 30_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The server saves the bodies of the contact's emails that have none, a call at a time, each
 * picking up where the last stopped (see contactBodies.ts). Never throws: what is not saved here
 * is saved when the email is opened. Returns how many are left.
 */
async function saveBodies(contactUuid: string, onProgress: (left: number) => void) {
  try {
    // The server reads Supabase, so the emails just saved here must be uploaded first.
    await waitForEmptyUploadQueue({
      pending: async () => (await powerSyncDb.getUploadQueueStats()).count,
      sleep,
      maxMs: UPLOAD_WAIT_MS,
    });
    const { left } = await saveBodiesUntilDone({
      onProgress,
      call: async (skip) => {
        const res = await fetch("/api/gmail/contact-bodies", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contactUuid, skip }),
        });
        const body = (await res.json().catch(() => null)) as
          | (ContactBodiesCall & { error?: string })
          | null;
        if (!res.ok || !body) throw new Error(body?.error ?? `HTTP ${res.status}`);
        return body;
      },
    });
    return left;
  } catch (error) {
    console.error("Could not save the pulled emails' bodies:", error);
    return null;
  }
}

/**
 * Pulls every email involving an address from Gmail (all company mailboxes) and saves them for the
 * contact in the local database, then has the server save their bodies, so opening one is quick.
 * The list on the page reads them back from there, so this hook only reports progress and counts.
 */
export function usePullContactEmails() {
  const [state, setState] = useState<PullState>({ status: "idle" });

  const pull = useCallback(async (params: { contactUuid: string; address: string }) => {
    setState({ status: "searching" });

    let messages: PulledEmail[];
    let mailboxes: { error?: string }[];
    try {
      const res = await fetch(
        `/api/gmail/contact-emails?email=${encodeURIComponent(params.address)}`,
      );
      const body: EndpointBody | null = await res.json().catch(() => null);

      if (!res.ok) {
        setState({
          status: "error",
          message: body?.error ?? `Could not pull emails (${res.status}).`,
        });
        return;
      }
      messages = body?.messages ?? [];
      mailboxes = body?.mailboxes ?? [];
    } catch {
      setState({ status: "error", message: "Could not reach the server. Try again." });
      return;
    }

    setState({ status: "saving", found: messages.length });
    try {
      const { added } = await saveContactEmails(params.contactUuid, messages);
      setState({ status: "bodies", found: messages.length, added, left: null });
      const left = await saveBodies(params.contactUuid, (left) =>
        setState({ status: "bodies", found: messages.length, added, left }),
      );
      setState({
        status: "done",
        found: messages.length,
        added,
        mailboxesSearched: mailboxes.length,
        mailboxesFailed: mailboxes.filter((m) => m.error).length,
        bodiesLeft: left ?? 0,
      });
    } catch (error: any) {
      setState({
        status: "error",
        message: `Found ${messages.length} emails but could not save them: ${error?.message ?? "unknown error"}`,
      });
    }
  }, []);

  return { state, pull };
}
