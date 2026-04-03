import { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { auth } from "../../../lib/firebase";
import {
  cancelMarkChatRead,
  flushMarkChatRead,
  markChatReadDebounced,
  sendMessage,
  subscribeChat,
  subscribeMessages,
} from "../../../lib/chat";

const BLUE = "#1D4ED8";
const INK = "#0F172A";
const SURFACE = "#FFFFFF";
const BG = "#F6F8FC";
const MINE = BLUE;
const THEIRS = "#FFFFFF";
const BORDER = "#E2E8F0";
const META = "#64748B";

type UiMessage = {
  id: string;
  senderId: string;
  text: string;
  createdAtMs: number;
};

function tsToMs(value: unknown): number {
  if (!value) return 0;
  if (typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return 0;
}

function formatMsgTime(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  return d.toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit" });
}

export default function ChatThreadScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    chatId?: string;
    otherUid?: string;
    title?: string;
    shiftId?: string;
    shiftTitle?: string;
  }>();
  const chatId = params.chatId ?? "";
  const otherUid = (params.otherUid ?? "").toString();
  const title = (params.title ?? "Chat").toString();
  const shiftTitle = (params.shiftTitle ?? "").toString();
  const uid = auth.currentUser?.uid ?? "";

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [otherLastReadAtMs, setOtherLastReadAtMs] = useState(0);

  const listRef = useRef<FlatList<UiMessage> | null>(null);

  useEffect(() => {
    if (!uid || !chatId) return;
    const unsub = subscribeMessages(chatId, (items) => {
      const next: UiMessage[] = items
        .map(({ id, data }) => {
          const rawText =
            typeof data.text === "string"
              ? data.text
              : typeof (data as { message?: unknown }).message === "string"
                ? (data as { message: string }).message
                : typeof (data as { content?: unknown }).content === "string"
                  ? (data as { content: string }).content
                  : "";
          const createdAtMs =
            typeof data.createdAt?.toMillis === "function"
              ? data.createdAt.toMillis()
              : 0;
          return {
            id,
            senderId: typeof data.senderId === "string" ? data.senderId : "",
            text: rawText,
            createdAtMs,
          };
        })
        .filter((m) => m.senderId);
      setMessages(next);
      markChatReadDebounced(chatId);
    });
    return () => {
      unsub();
      flushMarkChatRead(chatId);
    };
  }, [chatId, uid]);

  useEffect(() => {
    if (!chatId || !otherUid) return;
    const unsub = subscribeChat(chatId, (data) => {
      const byUser =
        data?.lastReadAtByUser && typeof data.lastReadAtByUser === "object"
          ? (data.lastReadAtByUser as Record<string, unknown>)
          : null;
      setOtherLastReadAtMs(byUser ? tsToMs(byUser[otherUid]) : 0);
    });
    return () => unsub();
  }, [chatId, otherUid]);

  useEffect(() => {
    if (!chatId) return;
    return () => cancelMarkChatRead(chatId);
  }, [chatId]);

  useEffect(() => {
    if (messages.length === 0) return;
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
    });
  }, [messages.length]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/messages");
  };

  const onSend = async () => {
    if (!chatId || !uid) return;
    const value = text.trim();
    if (!value) return;
    setSending(true);
    try {
      await sendMessage(chatId, value);
      setText("");
    } finally {
      setSending(false);
    }
  };

  const renderItem = ({ item }: { item: UiMessage }) => {
    const mine = item.senderId === uid;
    const isRead = mine && item.createdAtMs > 0 && otherLastReadAtMs >= item.createdAtMs;
    return (
      <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
          <Text
            style={[
              styles.bubbleText,
              mine ? styles.bubbleTextMine : styles.bubbleTextTheirs,
            ]}
          >
            {item.text}
          </Text>
          {item.createdAtMs ? (
            <View style={styles.metaRow} pointerEvents="none">
              <Text
                numberOfLines={1}
                style={[styles.time, mine ? styles.timeMine : styles.timeTheirs]}
              >
                {formatMsgTime(item.createdAtMs)}
              </Text>
              {mine ? (
                <Ionicons
                  name={isRead ? "checkmark-done" : "checkmark"}
                  size={14}
                  color={isRead ? "#93C5FD" : "rgba(255,255,255,0.82)"}
                  style={styles.readIcon}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const canSend = useMemo(() => !!text.trim() && !sending, [sending, text]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTextBlock}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {shiftTitle ? `Shift: ${shiftTitle}` : "Shift chat"}
            </Text>
          </View>

          <Pressable
            onPress={goBack}
            hitSlop={10}
            style={({ pressed }) => [styles.backIcon, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <FlatList
          ref={(r) => {
            listRef.current = r;
          }}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
        />

        <View style={styles.composer}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Type a message…"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            multiline
            cursorColor={BLUE}
            selectionColor={BLUE}
          />
          <Pressable
            onPress={onSend}
            disabled={!canSend}
            style={({ pressed }) => [
              styles.send,
              (!canSend || sending) && { opacity: 0.6 },
              pressed && canSend && { opacity: 0.95 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            <Ionicons name="send" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  body: { flex: 1, backgroundColor: BG },
  header: {
    backgroundColor: BLUE,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerTextBlock: { flexShrink: 1, paddingRight: 12 },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "900" },
  headerSub: { color: "#DBEAFE", marginTop: 4, fontWeight: "700" },
  backIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },

  list: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 12 },
  bubbleRow: { marginBottom: 6, flexDirection: "row" },
  bubbleRowMine: { justifyContent: "flex-end" },
  bubbleRowTheirs: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 18,
    paddingRight: 72,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    position: "relative",
  },
  bubbleMine: {
    backgroundColor: MINE,
    borderColor: MINE,
    borderBottomRightRadius: 6,
  },
  bubbleTheirs: {
    backgroundColor: THEIRS,
    borderBottomLeftRadius: 6,
  },
  bubbleText: { fontWeight: "700", lineHeight: 20, color: INK, fontSize: 15 },
  bubbleTextMine: { color: "#FFFFFF" },
  bubbleTextTheirs: { color: INK },
  metaRow: {
    position: "absolute",
    right: 10,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  time: {
    fontSize: 11,
    fontWeight: "800",
    width: 52,
    lineHeight: 12,
    textAlign: "right",
  },
  timeMine: { color: "rgba(255,255,255,0.82)", textAlign: "right" },
  timeTheirs: { color: META, textAlign: "right" },
  readIcon: { marginTop: 1 },

  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: BORDER,
    backgroundColor: SURFACE,
  },
  input: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: INK,
    fontWeight: "700",
    maxHeight: 120,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: BLUE,
    alignItems: "center",
    justifyContent: "center",
  },
});

