import type { Release } from "../types";

export const release: Release = {
  version: "1.18.3",
  releasedOn: "2026-10-15",
  title: "Faster alerts and chats",
  blurb: "The alert list, the chat list and the unread badges load faster.",
  changes: [
    {
      slug: "faster-alerts",
      title: "Faster alerts and event chat",
      area: "messages",
      summary: "Most noticeable on older computers and phones.",
      big: true,
      details: `**Bell icon (alerts) and Event Chat.** The alert list, the chat list and the unread chat badges were slow to update on large accounts, because the app was doing too much work each time something changed. They now load in smaller steps, so they should feel snappier, especially on older computers and phones.`,
    },
    {
      slug: "chat-members",
      title: "Chat membership changes are all-or-nothing",
      area: "messages",
      summary: "Adding, removing and leaving happen in one step.",
      details: `**Event Chat → Members window.** Adding someone, removing someone, or leaving a chat now happens as a single step. If something goes wrong partway, the chat is no longer left half-updated. Marking a chat as read is also quicker.`,
    },
    {
      slug: "more-memory",
      title: "More room for your data on your device",
      area: "general",
      summary: "Pages open faster after the first visit.",
      details: `The app can now keep more of your data ready in memory, so pages that read a lot of bookings, quotes and chats open faster after the first visit.`,
    },
  ],
};
