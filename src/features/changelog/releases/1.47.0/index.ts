import type { Release } from "../types";

export const release: Release = {
  version: "1.47.0",
  releasedOn: "2026-12-16",
  title: "A new home for the internal chat",
  blurb:
    "The internal chat runs on a new system, ready for the backlog chat to join. Everything was copied over.",
  changes: [
    {
      slug: "new-home",
      title: "The internal chat moved to a new home",
      area: "messages",
      summary: "Nothing to do, and nothing lost.",
      big: true,
      details: `The **Internal** chat on a quote's **Communication** tab, the **Messages → Internal** page and the chat bell in the header now run on a new set of tables, built so the backlog chat can join them later and everything lives in one chat system.

- **Nothing to do, and nothing lost.** Every existing message, mention, read mark and chat member was copied over as it was, so conversations, unread counts and notifications look exactly as before.
- **Chats are never deleted.** Deleting a quote keeps its chat, so a restored quote finds its conversation as it left it.
- **Fixed:** typing in a chat could show a red "A change could not be saved" error. It no longer does.`,
    },
  ],
  permissions: `- **Nothing changes.** Admins, account managers and accountants read and post in the internal chat as before; viewers still see the message that stands in for it.
- The full list is on the **Permissions** page.`,
};
