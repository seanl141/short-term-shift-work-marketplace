import { useEffect, useMemo, useRef, useState } from "react";
import { isChatUnreadForUser, subscribeMyChats } from "./chat";

type UnreadShiftsState = {
  unreadShiftIds: Set<string>;
  unreadShiftCount: number;
};

export function useUnreadShifts(uid: string): UnreadShiftsState {
  const [unreadShiftIds, setUnreadShiftIds] = useState<Set<string>>(new Set());
  const uidRef = useRef(uid);
  uidRef.current = uid;

  useEffect(() => {
    if (!uid) {
      setUnreadShiftIds(new Set());
      return;
    }

    return subscribeMyChats(uid, (items) => {
      const next = new Set<string>();
      for (const { data } of items) {
        if (!isChatUnreadForUser(data, uidRef.current)) continue;
        const shiftId = typeof data.shiftId === "string" ? data.shiftId : "";
        if (shiftId) next.add(shiftId);
      }
      setUnreadShiftIds(next);
    });
  }, [uid]);

  const unreadShiftCount = useMemo(() => unreadShiftIds.size, [unreadShiftIds]);
  return { unreadShiftIds, unreadShiftCount };
}

