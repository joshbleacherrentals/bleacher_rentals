"use client";

import { Bell } from "lucide-react";
import {
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { setConversationNotify } from "../db/subscriptions";
import { useNotifySettings } from "../hooks/useNotifySettings";
import { notifySetting, type NotifySetting } from "../utils/chatAlerts";

const OPTIONS: { value: NotifySetting; label: string }[] = [
  { value: "all", label: "All messages" },
  { value: "mentions", label: "Mentions and replies only" },
  { value: "mute", label: "Mute" },
];

const DROPDOWN = {
  Sub: DropdownMenuSub,
  Trigger: DropdownMenuSubTrigger,
  Content: DropdownMenuSubContent,
  Group: DropdownMenuRadioGroup,
  Item: DropdownMenuRadioItem,
};
const CONTEXT = {
  Sub: ContextMenuSub,
  Trigger: ContextMenuSubTrigger,
  Content: ContextMenuSubContent,
  Group: ContextMenuRadioGroup,
  Item: ContextMenuRadioItem,
};

/** "Notifications" in a chat's menu: the same choices in its "…" menu and on right click. */
export function NotifyMenu({
  conversationUuid,
  menu,
}: {
  conversationUuid: string;
  menu: "dropdown" | "context";
}) {
  const { Sub, Trigger, Content, Group, Item } = menu === "dropdown" ? DROPDOWN : CONTEXT;
  const userUuid = usePermissionsStore((s) => s.userId);
  const setting = useNotifySettings().get(conversationUuid) ?? "all";

  const choose = async (value: string) => {
    if (!userUuid) return;
    try {
      await setConversationNotify(conversationUuid, userUuid, notifySetting(value));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      createErrorToastNoThrow(["The setting was not saved", message]);
    }
  };

  return (
    <Sub>
      <Trigger className="gap-2 [&_svg:first-child]:text-muted-foreground">
        <Bell className="size-4" />
        Notifications
      </Trigger>
      <Content>
        <Group value={setting} onValueChange={(value) => void choose(value)}>
          {OPTIONS.map(({ value, label }) => (
            <Item key={value} value={value}>
              {label}
            </Item>
          ))}
        </Group>
      </Content>
    </Sub>
  );
}
