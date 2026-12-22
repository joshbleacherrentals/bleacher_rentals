"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Send } from "lucide-react";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useMentionableChatMembers } from "../hooks/useMentionableChatMembers";
import { type ChatEligibleUser } from "../hooks/useChatEligibleUsers";
import {
  getSelectionOffset,
  renderPlainTextToEditor,
  serializeEditor,
  setSelectionOffset,
} from "../utils/composerEditor";
import {
  filterUsersForMention,
  getActiveMention,
  insertMentionIntoText,
  type ActiveMention,
} from "../utils/mentions";
import { MentionAutocomplete } from "./MentionAutocomplete";
import { pastedFiles } from "../utils/attachments";
import type { PendingAttachment } from "../hooks/usePendingAttachments";
import { AddToMessageMenu, ComposerAttachments } from "./ComposerAttachments";
import type { ConversationRef } from "../types";

type Props = {
  conversation: ConversationRef;
  userUuid: string | null;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onTyping: () => void;
  sending: boolean;
  disabled?: boolean;
  /** Edit mode — Save/Cancel instead of Send. */
  editing?: boolean;
  onCancelEdit?: () => void;
  /** The message's files. Left out while editing: an edit changes the text only. */
  attachments?: {
    files: PendingAttachment[];
    onAdd: (files: File[]) => void;
    onRemove: (id: string) => void;
  };
  /** The message being edited has files, so its text may be emptied. */
  allowEmpty?: boolean;
};

export function ChatComposer({
  conversation,
  userUuid,
  value,
  onChange,
  onSend,
  onTyping,
  sending,
  disabled = false,
  editing = false,
  onCancelEdit,
  attachments,
  allowEmpty = false,
}: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  // Empty on mount so the first external value (e.g. edit body) is always synced in.
  const lastSyncedValue = useRef("");
  const { members } = useMentionableChatMembers(conversation.id, userUuid);

  const [cursor, setCursor] = useState(0);
  const [highlightIndex, setHighlightIndex] = useState(0);

  const activeMention = useMemo(() => getActiveMention(value, cursor), [value, cursor]);

  const mentionCandidates = useMemo(() => {
    if (!activeMention || members.length === 0) return [];
    return filterUsersForMention(members, activeMention.query);
  }, [activeMention, members]);

  const mentionOpen = Boolean(activeMention && mentionCandidates.length > 0);

  useEffect(() => {
    setHighlightIndex(0);
  }, [activeMention?.query, mentionCandidates.length]);

  // Sync external value changes (e.g. clear after send) without fighting live typing.
  useEffect(() => {
    if (value === lastSyncedValue.current) return;

    lastSyncedValue.current = value;
    const editor = editorRef.current;
    if (!editor) return;

    renderPlainTextToEditor(editor, value, members);

    if (value === "" && !disabled) {
      requestAnimationFrame(() => {
        editor.focus();
        setSelectionOffset(editor, 0);
        setCursor(0);
      });
    }
  }, [value, members, disabled]);

  const syncCursor = useCallback(() => {
    const editor = editorRef.current;
    if (editor) setCursor(getSelectionOffset(editor));
  }, []);

  const applyMention = useCallback(
    (user: ChatEligibleUser, mention: ActiveMention) => {
      const editor = editorRef.current;
      if (!editor) return;

      const plain = serializeEditor(editor);
      const selection = getSelectionOffset(editor);
      const { text, cursor: nextCursor } = insertMentionIntoText(plain, mention, selection, user);

      renderPlainTextToEditor(editor, text, members);
      lastSyncedValue.current = text;
      onChange(text);

      requestAnimationFrame(() => {
        editor.focus();
        setSelectionOffset(editor, nextCursor);
        setCursor(nextCursor);
      });
    },
    [members, onChange],
  );

  const selectHighlightedMention = useCallback(() => {
    if (!activeMention || mentionCandidates.length === 0) return false;
    const user = mentionCandidates[highlightIndex] ?? mentionCandidates[0];
    if (!user) return false;
    applyMention(user, activeMention);
    return true;
  }, [activeMention, applyMention, highlightIndex, mentionCandidates]);

  const files = attachments?.files ?? [];
  const hasContent = Boolean(value.trim()) || files.length > 0 || allowEmpty;
  const filesReady = files.every((file) => file.state === "ready");
  const canSend = !disabled && !sending && hasContent && filesReady;

  const handleInput = () => {
    const editor = editorRef.current;
    if (!editor) return;

    const plain = serializeEditor(editor);
    lastSyncedValue.current = plain;
    onChange(plain);
    onTyping();
    setCursor(getSelectionOffset(editor));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mentionOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightIndex((i) => (i + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightIndex((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        selectHighlightedMention();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  const inputDisabled = disabled;

  return (
    <div className="flex flex-col gap-2 p-4 border-t bg-white flex-shrink-0">
      {editing && (
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span className="font-medium text-gray-700">Editing message</span>
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-gray-500 hover:text-gray-800 transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      <div className="relative">
        {mentionOpen && (
          <MentionAutocomplete
            users={mentionCandidates}
            highlightIndex={highlightIndex}
            onHighlight={setHighlightIndex}
            onSelect={(user) => {
              if (activeMention) applyMention(user, activeMention);
            }}
          />
        )}

        {/* One box, as in the Claude app: the files, the text, then a bar with "+" and Send. */}
        <div className="rounded-lg border border-gray-300 focus-within:border-transparent focus-within:ring-2 focus-within:ring-greenAccent">
          {attachments && <ComposerAttachments files={files} onRemove={attachments.onRemove} />}
          <div
            ref={editorRef}
            contentEditable={!inputDisabled}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-disabled={inputDisabled}
            data-placeholder={
              editing
                ? "Edit message… (@ to mention, Enter to save, Shift+Enter for new line)"
                : "Type a message… (@ to mention, Enter to send, Shift+Enter for new line)"
            }
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onKeyUp={syncCursor}
            onClick={syncCursor}
            onSelect={syncCursor}
            onPaste={(e) => {
              e.preventDefault();
              const pasted = attachments ? pastedFiles(e.clipboardData) : [];
              if (pasted.length > 0) {
                attachments?.onAdd(pasted);
                return;
              }
              const text = e.clipboardData.getData("text/plain");
              document.execCommand("insertText", false, text);
            }}
            className={[
              "block w-full min-h-[52px] max-h-40 overflow-y-auto px-3 py-2 text-sm leading-5",
              "whitespace-pre-wrap break-words text-gray-900 focus:outline-none",
              "empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400",
              inputDisabled ? "cursor-not-allowed opacity-60" : "",
            ].join(" ")}
          />
          <div className="flex items-center justify-between px-2 pb-2">
            {attachments ? <AddToMessageMenu onAdd={attachments.onAdd} /> : <span />}
            <PrimaryButton
              onClick={onSend}
              loading={sending}
              disabled={!canSend}
              aria-label={editing ? undefined : "Send"}
            >
              {editing ? "Save" : <Send className="size-4" />}
            </PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}
