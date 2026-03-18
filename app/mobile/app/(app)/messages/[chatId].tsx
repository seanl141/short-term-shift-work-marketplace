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
import { markChatRead, sendMessage, subscribeMessages } from "../../../lib/chat";

const BLUE = "#1D4ED8";

type UiMessage = {
  id: string;
  senderId: string;
  text: string;
  createdAtMs: number;
};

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
  const title = (params.title ?? "Chat").toString();
  const shiftTitle = (params.shiftTitle ?? "").toString();
  const uid = auth.currentUser?.uid ?? "";

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const listRef = useRef<FlatList<UiMessage> | null>(null);

  useEffect(() => {
    if (!uid || !chatId) return;
    const unsub = subscribeMessages(chatId, (items) => {
      const next: UiMessage[] = items
        .map(({ id, data }) => {
          const createdAtMs =
            typeof data.createdAt?.toMillis === "function"
              ? data.createdAt.toMillis()
              : 0;
          return {
            id,
            senderId: typeof data.senderId === "string" ? data.senderId : "",
            text: typeof data.text === "string" ? data.text : "",
            createdAtMs,
          };
        })
        .filter((m) => m.senderId && m.text);
      setMessages(next);
      void markChatRead(chatId);
    });
    return () => unsub();
  }, [chatId, uid]);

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
    return (
      <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
          <Text style={[styles.bubbleText, mine ? styles.bubbleTextMine : styles.bubbleTextTheirs]}>
            {item.text}
          </Text>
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
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  body: { flex: 1 },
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

  list: { paddingHorizontal: 16, paddingVertical: 14, paddingBottom: 8 },
  bubbleRow: { marginBottom: 10, flexDirection: "row" },
  bubbleRowMine: { justifyContent: "flex-end" },
  bubbleRowTheirs: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  bubbleMine: { backgroundColor: BLUE, borderColor: BLUE },
  bubbleTheirs: { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" },
  bubbleText: { fontWeight: "800", lineHeight: 20 },
  bubbleTextMine: { color: "#FFFFFF" },
  bubbleTextTheirs: { color: "#0F172A" },

  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#0F172A",
    fontWeight: "700",
    maxHeight: 120,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: BLUE,
    alignItems: "center",
    justifyContent: "center",
  },
});

