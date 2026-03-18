import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { auth } from "../../../lib/firebase";
import { isChatUnreadForUser, subscribeMyChats } from "../../../lib/chat";
import { getUserProfile } from "../../../lib/profile";

const BLUE = "#1D4ED8";

type ChatRow = {
  id: string;
  otherUid: string;
  shiftId: string | null;
  shiftTitle: string | null;
  lastMessageText: string | null;
  updatedAtMs: number;
  unread: boolean;
};

export default function MessagesListScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rows, setRows] = useState<ChatRow[]>([]);
  const [namesByUid, setNamesByUid] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!uid) return;
    const unsub = subscribeMyChats(
      uid,
      (items) => {
        const next: ChatRow[] = items
          .map(({ id, data }) => {
            const participants = Array.isArray(data.participantIds)
              ? (data.participantIds as string[])
              : [];
            const otherUid = participants.find((p) => p !== uid) ?? "";
            const shiftId = typeof data.shiftId === "string" ? data.shiftId : null;
            const shiftTitle =
              typeof data.shiftTitle === "string" ? data.shiftTitle : null;
            const updatedAtMs =
              typeof data.updatedAt?.toMillis === "function"
                ? data.updatedAt.toMillis()
                : 0;
            return {
              id,
              otherUid,
              shiftId,
              shiftTitle,
              lastMessageText:
                typeof data.lastMessageText === "string" ? data.lastMessageText : null,
              updatedAtMs,
              unread: isChatUnreadForUser(data, uid),
            };
          })
          .filter((r) => r.otherUid);

        next.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        setRows(next);
        setLoading(false);
        setRefreshing(false);
      },
      () => {
        setLoading(false);
        setRefreshing(false);
      },
    );
    return () => unsub();
  }, [uid]);

  const unresolvedOtherUids = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.otherUid && !namesByUid[r.otherUid]) set.add(r.otherUid);
    }
    return Array.from(set);
  }, [namesByUid, rows]);

  useEffect(() => {
    let cancelled = false;
    if (unresolvedOtherUids.length === 0) return;
    void Promise.all(
      unresolvedOtherUids.map(async (otherUid) => {
        const profile = await getUserProfile(otherUid);
        const name =
          profile?.businessName?.trim() ||
          profile?.fullName?.trim() ||
          `User ${otherUid.slice(0, 6)}`;
        return { otherUid, name, profile };
      }),
    ).then((items) => {
      if (cancelled) return;
      setNamesByUid((prev) => {
        const next = { ...prev };
        for (const item of items) next[item.otherUid] = item.name;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [unresolvedOtherUids]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const onRefresh = () => {
    setRefreshing(true);
    // snapshot will update; just show spinner briefly
    setTimeout(() => setRefreshing(false), 650);
  };

  const renderItem = ({ item }: { item: ChatRow }) => {
    const title = namesByUid[item.otherUid] ?? `User ${item.otherUid.slice(0, 6)}`;
    return (
      <Pressable
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.95 }]}
        onPress={() =>
          router.push({
            pathname: "/(app)/messages/[chatId]",
            params: {
              chatId: item.id,
              otherUid: item.otherUid,
              title,
              shiftId: item.shiftId ?? "",
              shiftTitle: item.shiftTitle ?? "",
            },
          })
        }
      >
        <View style={styles.avatar}>
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={BLUE} />
          {item.unread ? <View style={styles.unreadDot} /> : null}
        </View>
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {title}
          </Text>
          {item.shiftTitle ? (
            <Text style={styles.rowMeta} numberOfLines={1}>
              {item.shiftTitle}
            </Text>
          ) : null}
          <Text style={styles.rowSub} numberOfLines={1}>
            {item.lastMessageText ?? "No messages yet"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </Pressable>
    );
  };

  if (!uid) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <Text style={styles.emptyTitle}>Please sign in.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTextBlock}>
            <Text style={styles.headerTitle}>Messages</Text>
            <Text style={styles.headerSub}>Chat with workers and businesses</Text>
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

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={BLUE} />
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.emptyTitle}>No chats yet</Text>
          <Text style={styles.emptySub}>
            Open a shift and tap Message to start a conversation.
          </Text>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },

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
  headerTitle: { color: "#fff", fontSize: 24, fontWeight: "900" },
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

  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 12,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#E0E7FF",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  unreadDot: {
    position: "absolute",
    right: -3,
    top: -3,
    width: 12,
    height: 12,
    borderRadius: 999,
    backgroundColor: "#EF4444",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  rowMeta: { marginTop: 4, color: "#64748B", fontWeight: "900" },
  rowSub: { marginTop: 4, color: "#475569", fontWeight: "700" },

  emptyTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  emptySub: { marginTop: 6, color: "#64748B", textAlign: "center", fontWeight: "700" },
});

