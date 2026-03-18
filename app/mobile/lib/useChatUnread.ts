import { useEffect, useMemo, useRef, useState } from "react";
import { subscribeMyChats, isChatUnreadForUser } from "./chat";

type UnreadState = {
  unreadChatIds: Set<string>;
  unreadCount: number;
};

export function useChatUnread(uid: string): UnreadState {
  const [unreadChatIds, setUnreadChatIds] = useState<Set<string>>(new Set());
  const uidRef = useRef(uid);
  uidRef.current = uid;

  useEffect(() => {
    if (!uid) {
      setUnreadChatIds(new Set());
      return;
    }

    return subscribeMyChats(uid, (items) => {
      const next = new Set<string>();
      for (const { id, data } of items) {
        if (isChatUnreadForUser(data, uidRef.current)) next.add(id);
      }
      setUnreadChatIds(next);
    });
  }, [uid]);

  const unreadCount = useMemo(() => unreadChatIds.size, [unreadChatIds]);
  return { unreadChatIds, unreadCount };
}

