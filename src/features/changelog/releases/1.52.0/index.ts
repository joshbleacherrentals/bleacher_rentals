import type { Release } from "../types";
import { ChatDemo } from "./demos/ChatDemo";
import { DepositDemo } from "./demos/DepositDemo";
import { FilesDemo } from "./demos/FilesDemo";
import { NotificationDemo } from "./demos/NotificationDemo";
import { ReactionsDemo } from "./demos/ReactionsDemo";

const OPEN_MESSAGES = { label: "Open Messages", href: "/messages" };
const OPEN_QUOTES = { label: "Open Quotes & Bookings", href: "/quotes-bookings" };

export const release: Release = {
  version: "1.52.0",
  title: "Files, GIFs and notifications in chats",
  blurb:
    "Chats have a new look, take files and GIFs, and tell you when someone writes. Customers who paid a deposit now see only what is left to pay.",
  announce: true,
  changes: [
    {
      slug: "chat-feed",
      title: "Chats have a new look",
      area: "messages",
      summary: "One feed that is easier to read, with names and pictures, instead of bubbles.",
      big: true,
      Demo: ChatDemo,
      details: `Everyone's messages are now in one feed on the left, instead of bubbles on two sides.

- **Several messages in a row** from one person show the name and picture once.
- **React, reply and more** appear when you point at a message.
- **Who is typing** shows just above the text box, so you see it without scrolling.
- **Text messages with customers** have the same look.`,
      tryIt: OPEN_MESSAGES,
    },
    {
      slug: "notifications",
      title: "Your computer tells you about new messages",
      area: "messages",
      summary: "A sound and a notification, as long as Dash is open in a tab.",
      big: true,
      Demo: NotificationDemo,
      details: `Keep Dash open in a tab. Every new message in a chat you joined makes a sound and shows a notification, even while you work in another window. A mention or a reply to you has its own sound.

- **Choose for each chat**, in the chat's menu: all messages, mentions and replies only, or mute.
- **Fewer emails.** You only get one when a mention or a reply to you is still unread after an hour.
- **A bar at the top of the page** helps you turn notifications on. It stays until you confirm that a test one arrived.

Phones do not get notifications yet.`,
      tryIt: OPEN_MESSAGES,
    },
    {
      slug: "files-in-chats",
      title: "Send files, photos and audio in a chat",
      area: "messages",
      summary: "Paste, drop or pick up to 10 files for a message, 50 MB each.",
      big: true,
      Demo: FilesDemo,
      details: `Paste a file, drop it anywhere on the chat, or use the **+** button. A message takes up to 10 files, 50 MB each.

- **Pictures, videos and PDFs open full screen.** Click a picture to zoom in.
- **iPhone photos** (HEIC) show like any other picture, in emails too.
- **Audio files** play right in the chat, and in emails.

A file cannot be taken back once it is sent.`,
      tryIt: OPEN_MESSAGES,
    },
    {
      slug: "deposit-on-invoice",
      title: "Customers see what they paid and what is left",
      area: "quotes",
      summary:
        "The online invoice takes a paid deposit off the balance and says when the rest is due.",
      big: true,
      Demo: DepositDemo,
      details: `The online invoice used to show the full total as **Remaining Balance**, even after the deposit was paid. Someone paying by check or wire could have sent too much.

- **Total Paid** is now on the first tab, and only what is still owed is listed under it.
- **The big Pay Invoice button** goes away while no payment is due, and comes back on the due date.
- **Paying early** still works, from the **Pay Invoice** tab.`,
      tryIt: OPEN_QUOTES,
    },
    {
      slug: "reactions",
      title: "React to a message with an emoji",
      area: "messages",
      summary: "A quick thumbs up, without writing a message.",
      Demo: ReactionsDemo,
      details: `Whoever wrote the message sees the chat as unread. Nobody gets an email for it. You can only take back your own reactions.`,
    },
    {
      slug: "mention-anyone",
      title: "@mention anyone, even if they are not in the chat",
      area: "messages",
      summary: "Sending the message adds the person to the chat.",
      details: `The **@** list now shows everyone with an account. People who are not in the chat yet are marked **Will be added**, and they join when you send the message.`,
    },
    {
      slug: "gifs",
      title: "Send a GIF",
      area: "messages",
      summary: "Search for one from the + button of a chat.",
      details: `Press **+**, then **Send a GIF**. It is sent as soon as you click it, and what you were writing stays in the box.

The search is run by KLIPY, an outside service. It gets the words you search for, never your name or email.`,
    },
    {
      slug: "links-and-videos",
      title: "Links open, and YouTube and Loom play in the chat",
      area: "messages",
      summary: "Watch a video without leaving the conversation.",
      details: `Every link in a message can be clicked and opens in a new tab. A **YouTube** or **Loom** link also shows the video under the message. Press play to watch it there. This works for older messages too.`,
    },
    {
      slug: "drafts",
      title: "A message you did not send is still there",
      area: "messages",
      summary: "Leave a chat halfway through a message and pick it up later.",
      details: `The text, its files and the message you were replying to are kept, and the list of chats shows **Draft**. Drafts stay in the browser you wrote them in, for 30 days.`,
    },
    {
      slug: "whats-new-pages",
      title: "What's New shows each release on its own page",
      area: "general",
      summary: "With moving examples, a search, and a dot on what you have not read.",
      details: `**What's New** now lists the releases by month, and each one opens on its own page. You can search every release since the first, or pick a part of the app to see only its changes.

- **A blue dot** marks a release you have not opened yet. **Mark all as read** clears them.
- **A big release opens by itself**, once, when you open Dash. The smaller ones only show the red **New** in the header.
- **If Dash is updated while you have it open**, a message in the corner offers to refresh when you are ready.`,
      tryIt: { label: "Open What's New", href: "/changelog" },
    },
    {
      slug: "quote-lost-without-office",
      title: "Decline a lead without setting up the quote first",
      area: "quotes",
      summary: "The Quote lost email can be sent for a quote that has no sales office.",
      details: `When you mark a quote **Lost** and it has no sales office, you now pick which office's **Quote lost** email to send. Before, you had to add an office and a payment schedule to the quote first. The quote itself is not given an office.`,
    },
  ],
  permissions: `- **Chats:** every account can read and write in every internal chat, and open its files. To add files, GIFs or reactions, join the chat first.
- **Mentions:** anyone in a chat can add someone by mentioning them.
- **Quote lost email:** the same people as before, administrators and account managers.
- The full list is on the [Permissions](/permissions) page.`,
};
