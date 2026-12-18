"use client";

import { create } from "zustand";
import type { ConversationTopic } from "../utils/topics";

/** The topic picked on the Messages → Internal rail. All by default; kept while chats are opened. */
type ConversationTopicState = {
  topic: ConversationTopic;
  setTopic: (topic: ConversationTopic) => void;
};

export const useConversationTopicStore = create<ConversationTopicState>((set) => ({
  topic: "all",
  setTopic: (topic) => set({ topic }),
}));
