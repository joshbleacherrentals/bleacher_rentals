import type { Release } from "../types";

export const release: Release = {
  version: "1.42.0",
  releasedOn: "2026-12-09",
  title: "Write emails like in Gmail",
  blurb:
    "Emails you write in the app have drafts, attachments and your Gmail signature. A contact's past emails arrive on their own.",
  changes: [
    {
      slug: "drafts-and-attachments",
      title: "Drafts and attachments when writing an email",
      area: "messages",
      summary: "Saved as you type, and only you can see them.",
      big: true,
      details: `The box you write in (Compose on a contact's **Emails** tab, and **Reply**, **Reply all** and **Forward** on an email) now works more like Gmail.

- **Attach files** with the paperclip next to **Send**, or drag them onto the box: it says **Drop files here**. Each file is listed under your text with its size and an x to remove it. Up to 25 MB in all, Gmail's limit.
- **Send waits for the files.** While a file is uploading, the button says **Uploading...**; it sends once they are all up.
- **Drafts are saved as you type.** From the first character or the first file, what you write is kept, so a refresh or leaving the page loses nothing. A draft shows in its thread with a red **Draft**; open it and the box comes back as you left it.
- **The x at the top** closes the box and keeps the draft. **The bin** at the bottom throws it away, files and all.
- **Your drafts are yours.** Nobody else sees them or their files.`,
    },
    {
      slug: "signature",
      title: "Your Gmail signature",
      area: "messages",
      summary: "The one you set in Gmail, logo included.",
      big: true,
      details: `Emails sent from the app now end with the signature you set in your own Gmail (**Settings > Signature**), logo and all. It shows under what you type, with an x to leave it off one email. To change it, change it in Gmail.`,
    },
    {
      slug: "email-attachments",
      title: "Attachments and pictures in emails",
      area: "messages",
      summary: "Pictures and PDFs open in a preview.",
      details: `- **Files on an email** a contact sent or received show as cards under it, the way Gmail shows them. Pictures and PDFs open in a preview; anything else downloads.
- **Pictures inside an email**, such as a logo in someone's signature, now show in place.
- **Emails fit their column** and no longer scroll on their own inside the page.`,
    },
    {
      slug: "email-history",
      title: "Every contact's email history, automatically",
      area: "messages",
      summary: "From every company mailbox, with nothing to press.",
      big: true,
      details: `- **Past emails arrive by themselves.** When a contact is created or their email changes, the app finds their past emails in every company mailbox and saves them to the contact. A daily check catches any it missed. **Pull from Gmail** is still there, but nobody should need it.
- **Opening an email is faster**, and its text no longer shows blank after a refresh.`,
    },
    {
      slug: "threads",
      title: "Threads and replies",
      area: "messages",
      summary: "The whole thread shows, and Reply all no longer skips a colleague.",
      details: `- **The whole thread shows** whichever email in it you open, not just the ones after it.
- **Reply all includes a colleague** who sent the email you are answering.
- **Back goes where you came from.** An email opened from a quote says **Back to <event> (#number)** and returns to that quote's emails.`,
    },
    {
      slug: "smaller-changes",
      title: "Smaller changes",
      area: "general",
      summary: "The Messages tab on a quote is now Communication.",
      details: `- On a quote, the **Messages** tab is now called **Communication**.
- **Creating a contact on the Contacts page** opens their page straight away. Creating one from inside a quote still keeps you on the quote.`,
    },
  ],
  permissions: `- **Sending emails, drafts and attachments:** admins, account managers and accountants with a company email, from their own mailbox. Viewers can read emails but not send. Unchanged, apart from drafts and files being added.
- **Opening the files on an email:** anyone who can read the email.`,
};
