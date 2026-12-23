import type { Release } from "../types";

export const release: Release = {
  version: "1.51.0",
  releasedOn: "2026-12-18",
  title: "One chat everywhere, and Dash",
  blurb:
    "Backlog tickets now use the same chat as events, and every chat you are in is one click away in the header. The app also has a new name: Dash.",
  changes: [
    {
      slug: "tickets-use-the-chat",
      title: "Backlog tickets use the same chat as events",
      area: "messages",
      summary: "Replies, @mentions, editing and read receipts on every ticket.",
      big: true,
      details: `The chat in a **backlog or roadmap ticket** window is now the same chat as on a quote or booking: replies, @mentions, editing and deleting your own messages, read receipts and **Chat members**. Every message already written on a ticket is still there.

- **Ticket chats are in Messages → Internal**, next to the event chats.
- **Every message in a ticket's chat still emails everyone else in it**, as before.
- **"Created a ticket" and "made changes to the ticket"** are now small grey lines, not messages, and they never show as unread. The old ones are already marked read.
- **To write in a ticket's chat you join it first**, with the **Join** button, as on an event. Whoever creates a ticket, and developers who follow new tickets, are in it from the start.`,
    },
    {
      slug: "internal-like-messenger",
      title: "Messages → Internal works like Messenger",
      area: "messages",
      summary: "Newest first, unread in bold, and topics on the left.",
      big: true,
      details: `- **Newest message first.** Chats are in the order of their last message. An unread chat stays where it is, in **bold**, and no longer jumps around when you open it.
- **Topics on the left.** A narrow column of icons picks **All**, **Events** or **Backlog**; hover an icon for its name. A blue dot marks a topic with something unread. In **All**, each chat shows the icon of its topic.
- **The page fills the screen** in one colour, without the card around it.`,
    },
    {
      slug: "chat-button",
      title: "The chat button in the header lists every chat",
      area: "messages",
      summary: "See and open any chat from any page.",
      details: `The speech-bubble button at the top right now opens the same list as **Messages → Internal**: every chat you are in, newest first, unread in bold, mentions in amber. It runs to the bottom of the window and scrolls. Switch between **All** and **Unread** at the top, or go to the full page with **Open Messages**. The number on the button still counts your unread chats.`,
    },
    {
      slug: "dash",
      title: "Meet Dash",
      area: "general",
      summary: "A new name, logo and browser tab.",
      details: `The app has a new name on screen: the **Dash** logo in the header, the Dash icon on the browser tab, and the tab reads **Dash - Bleacher Rentals**.`,
    },
  ],
  permissions: `- **Every account can read and write in every internal chat**, events and tickets alike. Only an administrator can edit or delete someone else's message.
- **Viewers, maintainers and developers** now have the chat too: viewers and maintainers on quotes and bookings, developers on tickets (and **Messages → Internal**, new for them).
- **Anyone in a chat can add someone to it or remove someone from it.**
- Drivers still have no chat in the app. A ticket a driver files from the phone still posts its notice into that ticket's chat.
- The full list is on the **Permissions** page.`,
};
