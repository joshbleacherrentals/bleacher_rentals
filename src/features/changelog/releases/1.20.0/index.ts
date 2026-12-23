import type { Release } from "../types";

export const release: Release = {
  version: "1.20.0",
  releasedOn: "2026-10-22",
  title: "Mark a website request as Responded",
  blurb:
    "Once you have answered a website request, mark it as Responded and it stops counting as a new lead.",
  changes: [
    {
      slug: "responded",
      title: "Mark a website request as Responded",
      area: "quotes",
      summary: "It leaves the reminder, but nothing else changes.",
      big: true,
      details: `**Quote page → Status button.** A quote that came from the website form and hasn't been sent yet now shows a red **Fresh Inbound** button, with a timer counting how long it has been waiting. Click it to choose **Responded** (you've answered the client but haven't sent a quote yet), **Quote Sent**, **Quote Signed** or **Lost**. Responded turns the button yellow, like New, and you can click it to go back to **Fresh Inbound** at any time. Choosing Responded changes nothing else on the quote.

**Inbound Leads.** Once a request is marked Responded it no longer counts in the red "New Leads!" reminder at the top of every page, nor in the **Inbound Leads** button and list on Quotes & Bookings. They only show requests nobody has answered yet.`,
    },
  ],
};
