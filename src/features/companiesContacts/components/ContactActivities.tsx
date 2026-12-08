"use client";

import { ActivityTimeline } from "@/features/activityTimeline/components/ActivityTimeline";

/**
 * A contact's Activities card: their emails, calls and texts, all together or one kind at a time
 * (see ActivityTimeline). No internal chat here: that belongs to a quote, not a contact.
 */
export function ContactActivities({ contactUuid }: { contactUuid: string }) {
  return (
    <div className="rounded border border-gray-200 bg-white p-4">
      <h2 className="mb-3 text-base font-semibold text-gray-900">Activities</h2>
      <ActivityTimeline contactUuid={contactUuid} />
    </div>
  );
}
