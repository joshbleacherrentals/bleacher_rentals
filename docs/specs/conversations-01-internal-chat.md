# Conversations 01: move the internal (event) chat onto Conversations

Status: **APPROVED 2026-12-16** (O2, O3 and O4 accepted as recommended; release order corrected by
the user). Written 2026-12-16, revised 2026-12-16 (D4 and D5) and 2026-12-17 (D5: a conversation cannot be deleted at all, by
the user).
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

- **D1 — Access stays role-based, as it is today.** _Changed on 2026-12-17 (the user): every account, drivers
  included, may read and post in every conversation (migration
  `20261217140000_conversations_open_to_everyone.sql`); the chat's screens open for every role that
  syncs events, and developers and drivers get them with the backlog chat._ As shipped in 1.47.0: Admin, account manager, viewer and accountant can
  read every conversation. Admin, account manager and accountant can post. A subscription only means
  that you follow the conversation (inbox, unread badge, notifications). It is **not** an access list.
  There is no members table.
- **D2 — Nothing is written back to the old tables.** After the cutover the old `Event*` chat tables
  are deprecated: no new code reads or writes them, and they are dropped in a later release.
- **D3 — Two phases.** This spec covers the internal chat only. The backlog chat and the driver app
  come in spec 02.
- **D4 — The link lives on the parent: `Events.conversation_uuid`** (was O1). The reason is that
  `Conversations` should not get one column per kind of thing that can have a conversation. Spec 02
  adds `RoadmapTasks.conversation_uuid` the same way. Checked: `recompute_quote_hashes` hashes named
  fields only, so a new `Events` column does not change any quote hash (see §3, backfill). Every
  device re-downloading every event once after the backfill is accepted.
- **D5 — Conversations are never deleted; messages are soft-deleted.** A conversation or a message
  is never removed from the database: there is no `DELETE` policy on either table. A conversation
  cannot be soft-deleted either, so `Conversations` has no `deleted_at` (nothing in the app deletes
  one, and an event restored after a delete should find its chat as it was). "Deleting" a message
  sets `deleted_at`. The chat then shows a placeholder or hides the message
  (the UI detail is decided when it is built).
  - Today no app code deletes an `EventMessages` row, even though the RLS allows it and the
    permissions page says admins can "delete" any message. So D5 changes the rule, not a screen.

## 2. Decisions taken at approval (O2–O4 accepted as recommended, 2026-12-16)

- **O2 — Conversation id = event id.** An event's conversation gets `id = Events.id`, so
  `Events.conversation_uuid = Events.id` for every event. Two offline devices that both open the chat
  on a new event create the **same** `Conversations` row and write the same `conversation_uuid`.
  PowerSync uploads both as upserts, which merge. Their offline messages have their own random ids
  and all point at that one conversation, so they end up in one chat, ordered by `created_at`. With
  random conversation ids, the device that syncs last would win `Events.conversation_uuid`, and the
  other device's messages would sit in a conversation nothing points to.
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
  id          uuid        primary key,                 -- = Events.id for kind 'event' (O2)
  kind        text        not null check (kind in ('event')),  -- 02 adds 'backlog'
  created_at  timestamptz not null default now()      -- D5: never deleted, no deleted_at
);

-- D4: the parent points at its conversation. RESTRICT: a conversation in use can never be removed.
alter table public."Events"
  add column conversation_uuid uuid unique
  references public."Conversations"(id) on delete restrict;

create table public."ConversationMessages" (
  id                   uuid        primary key default gen_random_uuid(),
  conversation_uuid    uuid        not null references public."Conversations"(id) on delete restrict,
  user_uuid            uuid        not null references public."Users"(id),
  body                 text        not null,
  is_system            boolean     not null default false,
  reply_to_message_id  uuid        references public."ConversationMessages"(id) on delete restrict,
  edited_at            timestamptz,
  deleted_at           timestamptz,                    -- D5: soft delete only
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
and update (so that a client can create one, O2; a PowerSync PUT is an upsert), and no delete.
**D5:** `Conversations` and `ConversationMessages` get **no `DELETE` policy**. Setting a message's
`deleted_at` goes through the existing update policy, so the same people who may edit a message may
delete it: an admin any message, an account manager or accountant only their own. Setting
`Events.conversation_uuid` is covered by the existing `Events` update policies; the accountant fence
on `Events` (`20261202130000_accountant_changes_event_status.sql`) must let that one column through.
Mentions, read receipts, subscriptions and typing indicators keep their hard deletes: they are state
(who follows, who has read, who is typing), not content.
**Insert policies must not be stricter than today's.** PowerSync drops a 42501 error silently.

**Triggers:**

- `auto_subscribe_event_owner_to_chat()` is rewritten: it upserts the conversation
  (`id = NEW.id, kind 'event'`), sets `Events.conversation_uuid = NEW.id` if it is null, and then
  upserts the owner's `ConversationSubscriptions` row. Every new event therefore has a conversation
  on the server.
- (O3) The old tables get `forward_*_to_conversations` triggers (upsert by the same id, delete by id).
  They must ensure the conversation exists first.

**Backfill, in the same migration and the same transaction:**

1. One `Conversations` row for **every** event (`id = Events.id`), deleted events included, so that
   old chats stay readable as they are today. Then `Events.conversation_uuid = Events.id` for every
   event. During this one update, the migration disables the `Events` triggers that react to any
   change (`recompute_quote_hashes_events`, `events_auto_subscribe_owner` and any other `AFTER UPDATE` trigger). `conversation_uuid` is not part of
   any quote hash, but an event whose stored hash predates a later change to the hash formula would
   otherwise get a new hash and lose its signature.
2. Copy messages, mentions, read receipts and subscriptions **with the same ids**. That keeps replies,
   unread state, read receipts and the links in `/messages/internal/[eventId]` intact. Typing
   indicators are not copied (they are short-lived).
3. Check row counts at the end: if any count differs from its old table, `raise exception`, and the
   whole migration rolls back.

## 4. PowerSync

- `AppSchema.ts`: add the 6 tables with indexes (`conversation_uuid`, `message_id`, `user_uuid`,
  `deleted_at`). `Events` gets the `conversation_uuid` column.
- `../br_powersync/config/sync_rules.yaml`: add the new tables to the admin, account manager, viewer
  and accountant web buckets, with the same `JOIN` as the `Event*` lines (and mentions per O4).
- **Release order:**
  1. Sync rules (`br_powersync`) with **both** the old and the new tables. Releasing sync rules that
     name tables the database does not have yet is fine; the user always releases PowerSync first.
  2. This repository: the migration and the app ship together.
  3. A later release removes the old tables from the sync rules and from `AppSchema.ts`.

## 5. TypeScript

A new data layer, `src/features/conversations/`, keyed by `conversationUuid`. The UI in
`src/features/eventChat/` stays and calls it with `conversationUuid = eventUuid` (O2).

```ts
// src/features/conversations/types.ts
export type ConversationKind = "event";

export interface Conversation {
  id: string;
  kind: ConversationKind;
  createdAt: string; // never deleted, so no deletedAt (D5)
}

export interface ConversationMessage {
  id: string;
  conversationUuid: string;
  userUuid: string;
  body: string;
  isSystem: boolean;
  replyToMessageId: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
}

/** The conversation of an event always has the event's id (spec O2). */
export function eventConversationId(eventUuid: string): string;

// db/ (writes through typedExecute / typedWriteTransaction)
export function ensureEventConversation(tx: Transaction, eventUuid: string): Promise<string>;
// Inserts the Conversations row if it is missing locally. It never writes Events:
// Events.conversation_uuid is set by the server, in a BEFORE INSERT trigger (no client may change
// it, and the accountant fence on Events would refuse it). Idempotent. It runs inside the
// transaction of every write that needs the conversation (first message, join, add member).

export function softDeleteConversationMessage(messageId: string): Promise<void>; // sets deleted_at

// Every read of messages filters `deleted_at is null`, or returns the row marked as deleted for
// the placeholder. No code ever issues DELETE on Conversations or ConversationMessages.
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

- `dataDictionary.ts`: an entry for each new table (`Conversations.kind`, `Events.conversation_uuid`,
  the rule that it equals `Events.id`, and a business rule that soft-deleted messages,
  `deleted_at is not null`, are excluded). The 5 `Event*` chat entries get _"DEPRECATED
  2026-12: replaced by Conversation_; do not query."\*, and the column snapshot gets updated.
- `permissionPageData.ts`: who can do what does not change (D1). The "Event Chat" row's admin note
  says "delete … any message". Re-word it if the delete button ships with this spec, so the page
  says that a deleted message is hidden, not erased.

## 7. Tests

**pgTAP** (`supabase/tests/conversations.test.sql`, modeled on `accountant_internal_chat.test.sql`):

- RLS per role (read, post, edit own or any message, join, leave, remove someone else) gives the same
  results as on the old tables.
- After the backfill, the counts match and a message keeps its id.
- A new event gets a conversation and its owner's subscription.
- (O3) A write to an old table shows up in the new tables.
- No role can `DELETE` a conversation or a message. Hard-deleting an event keeps its conversation
  and messages as they are, and `Conversations` has no `deleted_at`. (Refusing the delete would break the e2e and
  pgTAP cleanups that hard-delete their test events.)
- Setting `deleted_at` on a message follows the edit rules: an admin any message, others only their own.
- After the backfill, no event's `content_hash` or `contract_hash` has changed, and no signature was
  invalidated.

**Vitest:**

- Port the existing `eventChat` unit tests and the `*.differential.test.ts` tests to the new tables.
- `ensureEventConversation` is idempotent: run twice, and run in two transactions.
- `eventConversationId`.
- Message reads leave out soft-deleted rows (or mark them for the placeholder).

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
| An event is hard-deleted                                        | Its conversation and messages are kept as they are (D5).                  |
| A message is deleted                                            | `deleted_at` is set; the row and its replies stay.                        |
| The Clerk token expires while the upload queue still has writes | PowerSync retries after the token refresh. Nothing is specific to this.   |
| An RLS refusal on upload (42501)                                | Dropped by PowerSync. Hence the rule in §3: never stricter than today.    |
| The backfill count does not match                               | The migration raises and rolls back. Nothing is half-migrated.            |
| A reply to a message that is later deleted                      | The reply keeps its link; the quoted message shows as deleted.            |

## 9. Estimate

About 2–3 focused days: migration and pgTAP (1), data layer and consumers (1), sync rules,
dictionary and tests (½–1).

## 10. Phase 2: the backlog chat (added 2026-12-17)

Written into this spec at the user's request, and built without waiting for approval, also at the
user's request. The backlog and roadmap ticket chat (`RoadmapTaskMessages`,
`RoadmapTaskMessageReadReceipts`, `RoadmapTaskSubscriptions`, `RoadmapTaskTypingIndicators`) moves
onto the same `Conversation*` tables as a second kind, `'backlog'`. Access needs no change: every
account already reads and posts in every conversation (D1, as changed).

**Database** (`20261217150000_conversations_backlog.sql`):

- `Conversations.kind` allows `'backlog'`. `RoadmapTasks.conversation_uuid` references
  `Conversations`, unique, equal to the task id (O2), set by a `BEFORE INSERT` trigger that also
  creates the conversation, and frozen once set, exactly as on `Events`. A hard-deleted task keeps its
  conversation.
- Backfill, `conversations_backfill_from_backlog_chat()`: a conversation for every task, then messages,
  read receipts and subscriptions with the same ids (`unread = false`; the backlog has no unread flag).
  It raises, rolling the migration back, if any count differs. `RoadmapTasks` has no hashes; the
  `conversation_uuid` update runs with the task's user triggers disabled, so `updated_at` and
  `completed_at` do not move, and then re-enables exactly those.
- Forwarding triggers from the old tables (insert, update, and delete as a soft delete for messages;
  insert and delete for receipts and subscriptions). Nothing is written back. Typing is not forwarded.
- **The driver app does not change.** It writes `is_system` notices into `RoadmapTaskMessages` and reads
  back only its own. The forwarding trigger copies each notice into the new chat; the phone keeps
  reading the old table, which keeps the driver's own rows. The old tables are dropped only after the
  driver app moves too.

**App:**

- `kinds/backlog.ts`: the title is the ticket title, the link opens the ticket (`/roadmap/backlog?task=`
  for a backlog ticket), and the chat is hidden when the ticket is soft-deleted or gone.
  `subscribedSubjectsQuery` unions both kinds, so Messages → Internal lists event and backlog chats
  together, a backlog one with a "Backlog" tag.
- The adapter gains `notifyNewMessage`, called after every message: the backlog emails every other
  subscriber through `/api/roadmap/task-message-notify`, as it does today; the event chat has none.
  The backlog's `notifyMentions` does nothing; mentions show on the bell.
- The roadmap's `TaskChat` and its hooks and db helpers are replaced by `ConversationChat` in the task
  modal; `TaskMessageBadge`, the subscription hooks and `taskActivity.ts` (creation notices,
  auto-subscribing developers) read and write the new tables. A user who is not in a ticket's chat
  joins it before posting, as in the event chat.
- `/api/roadmap/task-message-notify` reads `ConversationSubscriptions`.
- The developer gets Messages → Internal and the chat's screens. Their sync gets `Users`, for names.

**Ticket notices are system lines** (changed on 2026-12-18, the user): "X created a ticket." and
"X made changes to the ticket." are posted with `is_system = true`, the small grey text of "X added
Y to the chat", and the ticket's badge counts only real messages. Migration
`20261218120000_conversations_backlog_notices_system.sql` turns the ones already posted into system
lines and marks every system line of a ticket's chat read for everyone in it; the seed runs it too.

**Not in this phase:** dropping the old tables (after the driver app moves); a ticket's own attachments,
which already live in `RoadmapAttachments` and stay there.

## 11. Attachments on messages (approved 2026-12-22)

Files and photos on any conversation message, in every chat (event and ticket). The files added to a
ticket itself stay in `RoadmapAttachments`.

**Composer** (the layout of the Claude desktop app): one rounded box holding, from top to bottom, a
row of attachments starting from the left, the text, and a bottom bar with **+** on the left and
Send on the right. An image shows its thumbnail; any other file a card with its type and name. Each
has an x, and a spinner while it uploads. Three ways in:

- **Paste** (cmd+V): a screenshot, or a file copied in Finder. When the clipboard holds formatted
  text as well as a picture of it (Excel cells), the text is pasted, as today.
- **Drop:** anywhere on the chat, with the "Drop files here" overlay of the email box.
- **+** opens a menu with one entry, "Add files or photos" (paperclip), which opens the file picker.

**Sending:** a file uploads as soon as it is added, so Send is quick; Send waits until every upload is
done. A message can be files only, with no text. A failed upload stays in the row in red until it is
removed, and blocks Send. Files not sent are lost on leaving the chat, like unsent text.

**In the chat:** images show in the bubble; images, videos and PDFs open in the app's shared
`MediaViewer` ([style guide](../STYLE_GUIDE.md)), with previous and next. An iPhone's HEIC
and HEIF photos show like any other; the stored file stays the original.
Audio files (mp3, wav, m4a...) are cards with a small player. Other files are cards that download. Reply quotes and activity lists show "Photo" or the file's name when
there is no text. Deleting a message hides its files. Editing changes the text only.

**Limits:** 50 MB a file, 10 files a message, any type.

**Database** (one new migration, no backfill):

- `ConversationMessageAttachments`: `id`, `message_id` (FK), `user_uuid` (FK), `storage_path`
  (unique), `file_name`, `content_type`, `size_bytes`, `width` and `height` (images, so the chat does
  not jump while they load), `created_at`, `deleted_at`. No `DELETE` policy (D5).
- RLS as for messages: any active account reads; you add files only to your own messages.
- Private bucket `conversation-attachments`, path `<user>/<message>/<attachment>/<safe name>`. Any
  active account reads, through links that last one hour; you upload only into your own folder, and
  can remove an upload only while no message uses it.
  The bucket's policies are `RESTRICTIVE`: a global one on `storage.objects` lets every signed-in user
  do everything, so ordinary ones would limit nothing.
- `ConversationMessages.body` stays `not null`: a message with files only has the body `''`.

**PowerSync:** one more line in the sync rules, a copy of the Mentions rule, released first. The
message and its attachment rows are written in one local transaction.

**TypeScript:** `SendMessageInput` gains `id?: string` (the path needs it before the send) and
`attachments?: { id; storagePath; fileName; contentType; sizeBytes; width; height }[]`. The email
box's helpers for sizes, file kinds, safe names and the viewer are shared, not copied.

**Emails:** no files in emails. A ticket or @mention email for a message with files lists their names.

**Offline or signed out:** the upload fails and says so; text messages still work offline.

**Tests:** Vitest for the paste rule, limits, paths, the send transaction and the text-less previews;
pgTAP for the table's and bucket's policies; Playwright only with your OK.

## 12. Mentions add people to the chat (2026-12-22)

- The @ list shows everyone who may use the chat (`useChatEligibleUsers`), those in it first. The
  others are marked "Will be added", and a line under the message box names who sending will add.
- Sending adds each mentioned person who is not in the chat, with the usual "X added Y to the
  conversation." line, after the message. Saving an edit does the same for new mentions only, so
  fixing a typo does not bring back someone who has left.
- The message and each addition are separate write transactions: the server refuses a second
  subscription for the same person (someone else has just added them), and a refusal discards the rest
  of its transaction. The message must not be in it.
- A ticket's email goes to the people just added too (`addedUserUuids`), as their subscription may
  not have reached the server yet.
- The "+" menu has "Mention someone", which types the "@" at the caret and opens the list.
- No database, sync or permission change: every account may already add people.

## 13. GIFs (2026-12-22)

"Send a GIF" in the "+" menu opens a search over the message box: trending GIFs first, then what
matches the words typed. A click sends the GIF at once as a message of its own, and what is typed in
the box stays. It answers the message being replied to, if any.

- **KLIPY** (klipy.com), as Tenor closed its API in June 2026 and GIPHY's live key has a price. Its
  rules: the browser calls KLIPY itself, never through our server; links are used as given; no copy
  is kept; results keep their order; the search box says "Search KLIPY".
- **Database:** `gif_url`, `gif_slug`, `gif_title`, `gif_width`, `gif_height` on
  `ConversationMessages`. The sync rules send every column of it, so they do not change. A check lets
  `gif_url` lead only to klipy.com, as every reader's browser loads it.
- **Key:** `NEXT_PUBLIC_KLIPY_API_KEY`, public by nature. Without it the menu leaves GIFs out. A test
  key allows 100 requests an hour; production access is asked for in KLIPY's Partner Panel.
- **Privacy:** KLIPY gets the words searched, the GIF sent and, as any site does, the IP address. No
  name, email or user id is sent. The content filter is at its strictest level.
- **Removed GIFs:** when KLIPY takes one down, it shows its own "Content no longer available" picture. A
  GIF that cannot load at all says "This GIF is not available."
- **Emails:** a ticket's email says "GIF: <title>". Quotes and lists of activity say "GIF".

## 14. The messages as a feed (2026-12-22)

The chat is a feed without bubbles, everyone on the left. This replaces what earlier sections say
about bubbles. Allô texts use the same `MessageRow`.

- One person's messages less than 5 minutes apart show the name and picture once. A new day, a system
  message or the "New messages" line starts again. The time of the others shows on hover.
- A line names each day, in the reader's own time.
- React, reply and "…" show at the message's top right on hover, on keyboard focus, and after a tap on
  a touch screen. "…" and a right-click offer the same list: reply, copy, edit, read receipts.
- "Sent" and "Read by" stand under the last of your messages in a group; "View read receipts" still
  works on each one.

## 15. Drafts (2026-12-22)

A message that is written but not sent stays with its chat, in this browser (`utils/drafts.ts`).

- **Kept:** the text with its mentions, the files already uploaded, and the message being replied to,
  under `chat-draft:<user>:<conversation>` in `localStorage`, on every change. Not kept: a file still
  uploading, and an edit of a sent message, which could overwrite a newer one.
- **Gone** once it is sent or the box is emptied. After 30 days without a change it is removed, with its
  files, the next time that account opens the app in that browser.
- **Files** are no longer deleted from storage when the chat is left, if the draft has them. A draft
  file that is no longer in storage is taken off, and a message says so.
- **Two tabs** on one chat share the draft: what is typed or sent in one shows in the other, so nothing
  is sent twice.
- **Lists of chats** show "Draft: …" in place of the time, except on the open chat.
- **Not synced** to other devices or people, and nothing changes in the database. A browser that blocks
  its storage has no drafts; the chat works as before.

## 16. Notifications (2026-12-22)

For people who keep Dash open in a tab on a computer. No phone notifications yet. This replaces what §10
and §12 say about emails: chat messages no longer send one as they are written.

|        | Mention of me, or a reply to me        | Other message in a chat I joined |
| ------ | -------------------------------------- | -------------------------------- |
| Badge  | red (a mention)                        | yellow                           |
| Sound  | a whoosh that ends on two rising notes | a softer whoosh that ends on one |
| Pop-up | yes, "Ann Lee mentioned you"           | yes, "Ann Lee"                   |
| Email  | once, when unread for an hour          | never                            |

- **Per chat** (`ConversationSubscriptions.notify`, in the chat's menu and on right click): all messages,
  mentions and replies only, or mute. Mute also stops the email; the chat still shows unread in the
  list, and counts on the header's badge only for a mention.
- **One pop-up per chat at a time:** messages that arrive together make one, about the newest mention or
  reply, or else the newest message, with "(+2 more)".
- **A pop-up and the email name the chat with its type:** "Ticket: Fix the login", "Event: Spring Fair". The word is
  `parentLabel` of the kind (`kinds/types.ts`), required for every kind of chat added later; without it the
  code does not compile. Use `chatName(kind, title)` wherever a title stands alone.
- **Per browser** (header dropdown): sound and pop-ups, each on or off.
- **On screen a pop-up is called a "notification"** (the user, 2026-12-22); the code and this spec say pop-up,
  to tell it from the sound, the badge and the email.
- **Reminder to turn pop-ups on** (`PopUpSetup`, a bar under the header on every page): it stays until the
  person says they saw a test pop-up, or clicks one. The browser's permission can be read; the computer's
  (macOS, Windows) cannot, so only they can tell. The window behind it has the steps for their browser and
  system. The bar can be put off until tomorrow, not closed for good. It comes back when the browser stops
  allowing pop-ups. It leaves alone who turned pop-ups off with the bell, and phones and tablets.
- **The open tab does it** (`useChatAlerts`, from the header): the message has synced already, so there is
  no push service. What was there when the page opened is not news. With several tabs, one makes the
  sound (a Web Lock) and the browser keeps one pop-up per message (its tag). A browser allows sound only
  after a click or a key in the tab, so a tab stands in line for the lock only once its audio runs: Cmd in
  Cmd+Tab does not count, and a tab without permission would silence the others.
- **Looking at a chat** (`utils/looking.ts`): the chat is open, Dash is the window in use, and the mouse
  moved, scrolled or a key was pressed in the last 30 seconds. Only then is a new message silent and
  marked read by itself. In any other case it makes its sound at once, even when the person comes back a
  moment later; the chat is marked read at their first move, key or return.
- **The email:** `pg_cron` runs `request_conversation_missed_emails()` every five minutes. When there are
  missed messages it calls `/api/cron/missed-mentions`, which claims them (`ConversationMissedEmails`, server
  only) and sends each person one email with all of theirs. Messages over four hours old are left alone.
- **Setup, once per environment**, before the release: put `dash_app_url` and `dash_cron_secret` (the same
  value as `CRON_SECRET`) in the Supabase vault. Without them no missed-mention email is sent.
- **Tickets:** "X created a ticket." is posted as an ordinary message (it was a system line), so a new
  ticket is unread and makes a sound for the others in its chat. "X made changes to the ticket." stays a
  system line. Neither sends an email, and `/api/roadmap/task-message-notify` is gone. A ticket filed in
  the driver app still arrives as a system line.
- **Sync rules:** no change; they send every column of `ConversationSubscriptions`.

## 17. Links and videos (2026-12-22)

- **Links** in a message (http, https and `www.`) are clickable and open in a new tab (`LinkedText`).
- **YouTube and Loom** links also show a card under the text with the title and picture, and play there
  (`VideoLinkCard`), from the time in the link if it has one. At most three per message, each video once.
- **Nothing is stored:** the message stays text, so older messages have it too. The reader's browser asks
  YouTube or Loom for the title and picture (oEmbed) when it shows the message. The site's player, which
  may set cookies, loads only on a click. Only the video's id and start time are sent, not the rest of the link.
- **Private or removed video:** a plain card without a title; the site's player says what is wrong.
- **Another site** later: add it to `parseVideoLink` (`src/lib/links/videoLinks.ts`).
