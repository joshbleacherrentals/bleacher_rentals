# Conversations 01: move the internal (event) chat onto Conversations

Status: **DRAFT, waiting for "Approved"** (3 open decisions in §2). Written 2026-12-16.
Series: **01 of 2.** 02 moves the backlog chat (`RoadmapTaskMessages` and friends, including the
driver app) onto the same tables and gets its own spec.
Scope: one migration, `AppSchema.ts`, the chat data layer, `../br_powersync/config/sync_rules.yaml`,
`dataDictionary.ts`. **No visible change for anybody:** same screens, same routes, same messages,
same unread badges.

## 0. Why

There are two chat systems that are copies of each other and have already drifted apart:

| Event chat (internal)      | Backlog chat                     |
| -------------------------- | -------------------------------- |
| `EventMessages`            | `RoadmapTaskMessages`            |
| `EventMessageMentions`     | —                                |
| `EventMessageReadReceipts` | `RoadmapTaskMessageReadReceipts` |
| `EventSubscriptions`       | `RoadmapTaskSubscriptions`       |
| `EventTypingIndicators`    | `RoadmapTaskTypingIndicators`    |

Each new chat feature (mentions, edits, replies) has to be built twice, so it only gets built once.
The goal is one set of generic tables that any parent (an event now, a backlog ticket in 02) points to.

## 1. Decisions already taken (user, 2026-12-16)

- **D1 — Access stays role-based, as it is today.** Admin, account manager, viewer and accountant can
  read every conversation. Admin, account manager and accountant can post. A subscription only means
  that you follow the conversation (inbox, unread badge, notifications). It is **not** an access list.
  There is no members table.
- **D2 — Nothing is written back to the old tables.** After the cutover the old `Event*` chat tables
  are deprecated: no new code reads or writes them, and they are dropped in a later release.
- **D3 — Two phases.** This spec covers the internal chat only. The backlog chat and the driver app
  come in spec 02.

## 2. Open decisions (answer before "Approved")

- **O1 — Where the link lives.** You suggested `Events.conversation_uuid`. **I recommend putting it on
  the other side instead: `Conversations.event_uuid`**, because:
  - Writing a column on every `Events` row in the backfill fires `recompute_quote_hashes_events`
    (`AFTER INSERT OR UPDATE` on any column). If a hash changes, `invalidate_signature_on_contract_change`
    runs on signed contracts. Even if the hashes do not change, every client re-downloads every event.
  - With the link on `Conversations`, the `Events` table is not touched at all.
  - Spec 02 then adds `Conversations.roadmap_task_uuid` the same way, and a future group chat has
    neither column.
- **O2 — Conversation id = event id.** An event's conversation gets `id = event_uuid`. Two offline
  devices that both open the chat on a new event create the **same** row, and the upsert merges them.
  With random ids the second insert would break the unique constraint, and PowerSync silently **drops**
  a 23xxx error from its upload queue, so that device's messages would be lost.
  Recommended: yes.
- **O3 — Forward writes that still land on the old tables.** Between the migration and the release,
  and from browser tabs still running the old bundle (including offline queues), writes will keep
  arriving in `EventMessages` and the other old tables. I recommend triggers on the old tables that
  copy each insert, update and delete into the new tables (old → new only, which keeps D2). They are
  dropped together with the old tables in spec 02. Without them, those messages exist only in the old
  tables and nobody sees them.
- **O4 (a pre-existing gap I found, not new work).** `EventMessageMentions` is in the sync rules
  **only for accountants**. RLS lets admins, account managers and viewers read mentions, but the rows
  never reach their devices. Should `ConversationMessageMentions` sync to all four roles (this would
  fix the gap), or keep exactly today's behavior? Recommended: all four roles.

## 3. Database (Supabase migration)

`supabase/migrations/2026121xxxxxxx_conversations.sql`. Booleans are `0/1` locally, as usual.

```sql
create table public."Conversations" (
  id          uuid        primary key,                 -- = event_uuid for kind 'event' (O2)
  kind        text        not null check (kind in ('event')),  -- 02 adds 'backlog'
  event_uuid  uuid        unique references public."Events"(id) on delete cascade,
  created_at  timestamptz not null default now(),
  constraint conversations_event_kind check (
    (kind = 'event' and event_uuid is not null and id = event_uuid)
  )
);

create table public."ConversationMessages" (
  id                   uuid        primary key default gen_random_uuid(),
  conversation_uuid    uuid        not null references public."Conversations"(id) on delete cascade,
  user_uuid            uuid        not null references public."Users"(id),
  body                 text        not null,
  is_system            boolean     not null default false,
  reply_to_message_id  uuid        references public."ConversationMessages"(id) on delete set null,
  edited_at            timestamptz,
  created_at           timestamptz not null default now()
);  -- index (conversation_uuid, created_at)

create table public."ConversationMessageMentions" (
  id uuid pk, message_id uuid not null → ConversationMessages on delete cascade,
  mentioned_user_uuid uuid not null → Users, created_at timestamptz,
  unique (message_id, mentioned_user_uuid)
);

create table public."ConversationMessageReadReceipts" (
  id uuid pk, message_id uuid not null → ConversationMessages on delete cascade,
  user_uuid uuid not null → Users, read_at timestamptz not null default now(),
  unique (message_id, user_uuid)
);

create table public."ConversationSubscriptions" (
  id uuid pk, conversation_uuid uuid not null → Conversations on delete cascade,
  user_uuid uuid not null → Users, unread boolean not null default false,
  created_at timestamptz not null default now(),
  unique (conversation_uuid, user_uuid)
);

create table public."ConversationTypingIndicators" (
  id uuid pk, conversation_uuid uuid not null → Conversations on delete cascade,
  user_uuid uuid not null → Users, is_typing boolean, updated_at timestamptz
);
```

**RLS:** a 1:1 copy of today's final policies (`20260604110000_send_quotes.sql` as amended by
`20260702…`, `20260710…`, `20261004180000_accountant_internal_chat.sql`), with `event_uuid` replaced
by `conversation_uuid`. `is_subscribed_to_event()` gets a twin, `is_subscribed_to_conversation()`.
`Conversations` itself: select for the four roles, insert for admin, account manager and accountant
(so that a client can create one, O2), and no update or delete from clients.
**Insert policies must not be stricter than today's.** PowerSync drops a 42501 error silently.

**Triggers:**

- `auto_subscribe_event_owner_to_chat()` is rewritten: it upserts the conversation
  (`id = NEW.id, kind 'event'`) and then the owner's `ConversationSubscriptions` row. Every new event
  therefore has a conversation on the server.
- (O3) The old tables get `forward_*_to_conversations` triggers (upsert by the same id, delete by id).
  They must ensure the conversation exists first.

**Backfill, in the same migration and the same transaction:**

1. One `Conversations` row for **every** event (`id = event_uuid`), deleted events included, so that
   old chats stay readable as they are today.
2. Copy messages, mentions, read receipts and subscriptions **with the same ids**. That keeps replies,
   unread state, read receipts and the links in `/messages/internal/[eventId]` intact. Typing
   indicators are not copied (they are short-lived).
3. Check row counts at the end: if any count differs from its old table, `raise exception`, and the
   whole migration rolls back.

## 4. PowerSync

- `AppSchema.ts`: add the 6 tables with indexes (`conversation_uuid`, `message_id`, `user_uuid`,
  `event_uuid`).
- `../br_powersync/config/sync_rules.yaml`: add the new tables to the admin, account manager, viewer
  and accountant web buckets, with the same `JOIN` as the `Event*` lines (and mentions per O4).
- **Release order:**
  1. Migration.
  2. Sync rules with **both** the old and the new tables.
  3. The app release.
  4. A later release removes the old tables from the sync rules and from `AppSchema.ts`.

## 5. TypeScript

A new data layer, `src/features/conversations/`, keyed by `conversationUuid`. The UI in
`src/features/eventChat/` stays and calls it with `conversationUuid = eventUuid` (O2).

```ts
// src/features/conversations/types.ts
export type ConversationKind = "event";

export interface Conversation {
  id: string;
  kind: ConversationKind;
  eventUuid: string | null;
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  conversationUuid: string;
  userUuid: string;
  body: string;
  isSystem: boolean;
  replyToMessageId: string | null;
  editedAt: string | null;
  createdAt: string;
}

/** The conversation of an event always has the event's id (spec O2). */
export function eventConversationId(eventUuid: string): string;

// db/ (writes through typedExecute / typedWriteTransaction)
export function ensureEventConversation(tx: Transaction, eventUuid: string): Promise<string>;
// Upsert: idempotent. It runs inside the transaction of every write that needs the conversation
// (first message, join, add member).
```

The old `db/*.ts` and `hooks/*.ts` in `eventChat` are rewritten against the `Conversation*` tables,
keeping their public signatures so that the components do not change. Consumers to re-point:

- `src/app/messages/internal/*`
- `src/components/Header.tsx` (unread badge)
- `src/features/activityTimeline/*`
- `src/features/quotesAndBookings/components/*`
- `src/features/accountantCollections/components/*` (Messages tab)
- `src/features/userAccess/logic/*`

**Done means:** `grep -rE "Event(Messages|MessageMentions|MessageReadReceipts|Subscriptions|TypingIndicators)" src`
returns only `AppSchema.ts`, `dataDictionary.ts` and its snapshot.

## 6. Data dictionary and permissions

- `dataDictionary.ts`: an entry for each new table (`Conversations.kind`, and the rule that
  `id = event_uuid` for event conversations). The 5 `Event*` chat entries get _"DEPRECATED
  2026-12: replaced by Conversation_; do not query."\*, and the column snapshot gets updated.
- `permissionPageData.ts`: **no change**, because who can do what does not change (D1). The "Event
  Chat" row still describes the behavior correctly.

## 7. Tests

**pgTAP** (`supabase/tests/conversations.test.sql`, modeled on `accountant_internal_chat.test.sql`):

- RLS per role (read, post, edit own or any message, join, leave, remove someone else) gives the same
  results as on the old tables.
- After the backfill, the counts match and a message keeps its id.
- A new event gets a conversation and its owner's subscription.
- (O3) A write to an old table shows up in the new tables.
- Hard-deleting an event cascades to its conversation.

**Vitest:**

- Port the existing `eventChat` unit tests and the `*.differential.test.ts` tests to the new tables.
- `ensureEventConversation` is idempotent: run twice, and run in two transactions.
- `eventConversationId`.

**Playwright** (behavior that must not change; run only with your OK):

- `internalChat.am.spec.ts`: an AM opens a quote, posts, edits, replies and @mentions; the header
  badge shows unread for a subscribed AM.
- `accountantChat.accountant.spec.ts`: an accountant joins, posts, cannot add or remove anyone.
- New: a message created **before** the migration (seed) is visible with its reply and read state.
- New: a viewer reads a chat and has no composer.

## 8. Edge cases

| Case                                                            | Behavior                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| An event is created offline and its chat is opened before sync  | `ensureEventConversation` creates it locally; the upload upserts it (O2). |
| Two offline devices create the same conversation                | Same id, so the upserts merge. No error.                                  |
| An old browser tab or offline queue writes `EventMessages`      | The O3 trigger forwards it, so it is not lost.                            |
| An event is soft-deleted (`deleted = true`)                     | The chat stays readable, as today.                                        |
| An event is hard-deleted                                        | Its conversation and all children cascade, as today.                      |
| The Clerk token expires while the upload queue still has writes | PowerSync retries after the token refresh. Nothing is specific to this.   |
| An RLS refusal on upload (42501)                                | Dropped by PowerSync. Hence the rule in §3: never stricter than today.    |
| The backfill count does not match                               | The migration raises and rolls back. Nothing is half-migrated.            |
| A reply to a message that is later deleted                      | `reply_to_message_id` becomes null (`on delete set null`), as today.      |

## 9. Estimate

About 2–3 focused days: migration and pgTAP (1), data layer and consumers (1), sync rules,
dictionary and tests (½–1).
