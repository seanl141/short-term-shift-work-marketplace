import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db } from "./firebase";

export type ChatDoc = {
  shiftId?: string | null;
  shiftTitle?: string | null;
  participantIds: [string, string];
  createdAt: unknown;
  updatedAt: unknown;
  lastMessageText: string | null;
  lastMessageAt: unknown | null;
  lastSenderId: string | null;
  lastReadAtByUser?: Record<string, unknown>;
};

export type MessageDoc = {
  senderId: string;
  text: string;
  createdAt: unknown;
};

export function chatIdForParticipants(uidA: string, uidB: string): string {
  const a = uidA.trim();
  const b = uidB.trim();
  if (!a || !b) throw new Error("Missing participant id.");
  if (a === b) throw new Error("Cannot chat with yourself.");
  return [a, b].sort().join("__");
}

export function chatIdForShift(shiftId: string, uidA: string, uidB: string): string {
  const sid = shiftId.trim();
  if (!sid) throw new Error("Missing shift id.");
  return `${sid}__${chatIdForParticipants(uidA, uidB)}`;
}

export async function ensureShiftChat(args: {
  otherUid: string;
  shiftId: string;
  shiftTitle?: string | null;
}): Promise<string> {
  const me = auth.currentUser?.uid ?? "";
  if (!me) throw new Error("Not signed in.");
  const chatId = chatIdForShift(args.shiftId, me, args.otherUid);
  const ref = doc(db, "chats", chatId);
  const existing = await getDoc(ref);
  if (existing.exists()) return chatId;

  const payload: ChatDoc = {
    shiftId: args.shiftId,
    shiftTitle: args.shiftTitle?.trim() ? args.shiftTitle.trim() : null,
    participantIds: [me, args.otherUid].sort() as [string, string],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessageText: null,
    lastMessageAt: null,
    lastSenderId: null,
    lastReadAtByUser: { [me]: serverTimestamp() },
  };

  await setDoc(ref, payload);
  return chatId;
}

export function subscribeMyChats(
  uid: string,
  onData: (items: Array<{ id: string; data: DocumentData }>) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const base = query(collection(db, "chats"), where("participantIds", "array-contains", uid));

  // `array-contains` + `orderBy` requires a composite index; fall back gracefully.
  const ordered = query(base, orderBy("updatedAt", "desc"));

  let unsub: Unsubscribe | null = null;
  unsub = onSnapshot(
    ordered,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
    },
    (err) => {
      if (unsub) unsub();
      unsub = onSnapshot(
        base,
        (snap) => {
          onData(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
        },
        (fallbackErr) => {
          (onError ?? (() => {}))(fallbackErr as Error);
        },
      );
      (onError ?? (() => {}))(err as Error);
    },
  );

  return () => {
    if (unsub) unsub();
  };
}

export function subscribeMessages(
  chatId: string,
  onData: (items: Array<{ id: string; data: DocumentData }>) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, "chats", chatId, "messages"),
    orderBy("createdAt", "asc"),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, data: d.data() }))),
    (err) => (onError ?? (() => {}))(err as Error),
  );
}

export function subscribeChat(
  chatId: string,
  onData: (data: DocumentData | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, "chats", chatId),
    (snap) => onData(snap.exists() ? snap.data() : null),
    (err) => (onError ?? (() => {}))(err as Error),
  );
}

export async function sendMessage(chatId: string, text: string): Promise<void> {
  const uid = auth.currentUser?.uid ?? "";
  if (!uid) throw new Error("Not signed in.");
  const value = text.trim();
  if (!value) return;

  const msg: MessageDoc = { senderId: uid, text: value, createdAt: serverTimestamp() };
  await addDoc(collection(db, "chats", chatId, "messages"), msg);

  await updateDoc(doc(db, "chats", chatId), {
    updatedAt: serverTimestamp(),
    lastMessageText: value,
    lastMessageAt: serverTimestamp(),
    lastSenderId: uid,
  });
}

export async function markChatRead(chatId: string): Promise<void> {
  const uid = auth.currentUser?.uid ?? "";
  if (!uid) return;
  await updateDoc(doc(db, "chats", chatId), {
    [`lastReadAtByUser.${uid}`]: serverTimestamp(),
  });
}

const READ_DEBOUNCE_MS = 1500;
const readTimersByChatId = new Map<string, ReturnType<typeof setTimeout>>();

export function markChatReadDebounced(chatId: string): void {
  const uid = auth.currentUser?.uid ?? "";
  if (!uid || !chatId) return;

  const existing = readTimersByChatId.get(chatId);
  if (existing) clearTimeout(existing);

  const t = setTimeout(() => {
    readTimersByChatId.delete(chatId);
    void markChatRead(chatId);
  }, READ_DEBOUNCE_MS);

  readTimersByChatId.set(chatId, t);
}

export function flushMarkChatRead(chatId: string): void {
  const t = readTimersByChatId.get(chatId);
  if (t) clearTimeout(t);
  readTimersByChatId.delete(chatId);
  void markChatRead(chatId);
}

export function cancelMarkChatRead(chatId: string): void {
  const t = readTimersByChatId.get(chatId);
  if (t) clearTimeout(t);
  readTimersByChatId.delete(chatId);
}

function tsToMs(value: unknown): number {
  if (!value) return 0;
  if (typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return 0;
}

export function isChatUnreadForUser(chatData: DocumentData, uid: string): boolean {
  if (!uid) return false;
  if (!chatData || typeof chatData !== "object") return false;

  const lastSenderId = typeof chatData.lastSenderId === "string" ? chatData.lastSenderId : "";
  if (!lastSenderId || lastSenderId === uid) return false;

  const lastMessageAtMs = tsToMs(chatData.lastMessageAt);
  if (!lastMessageAtMs) return false;

  const lastReadAtByUser =
    chatData.lastReadAtByUser && typeof chatData.lastReadAtByUser === "object"
      ? (chatData.lastReadAtByUser as Record<string, unknown>)
      : null;

  const lastReadAtMs = lastReadAtByUser ? tsToMs(lastReadAtByUser[uid]) : 0;
  return lastMessageAtMs > lastReadAtMs;
}

