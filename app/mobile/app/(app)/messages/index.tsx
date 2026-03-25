import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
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
const INK = "#0F172A";
const SURFACE = "#FFFFFF";
const BORDER = "#E2E8F0";
const UNREAD = "#EF4444";
const BG = "#F6F8FC";

type ChatRow = {
  id: string;
  otherUid: string;
  shiftId: string | null;
  shiftTitle: string | null;
  lastMessageText: string | null;
  updatedAtMs: number;
  unread: boolean;
};

type ListItem =
  | { type: "group"; key: string; title: string; count: number }
  | { type: "chat"; key: string; chat: ChatRow };

type GroupMode = "latest" | "grouped";
type UserRole = "business" | "worker" | null;

function formatChatTime(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-IE", { day: "2-digit", month: "short" });
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (a + b).toUpperCase() || "U";
}

export default function MessagesListScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rows, setRows] = useState<ChatRow[]>([]);
  const [namesByUid, setNamesByUid] = useState<Record<string, string>>({});
  const [searchText, setSearchText] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [groupMode, setGroupMode] = useState<GroupMode>("latest");
  const [userRole, setUserRole] = useState<UserRole>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!uid) return;
    void getUserProfile(uid).then((profile) => {
      if (cancelled) return;
      const role = profile?.role === "business" || profile?.role === "worker" ? profile.role : null;
      setUserRole(role);
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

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

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((row) => {
      if (unreadOnly && !row.unread) return false;
      if (!q) return true;
      const otherName = namesByUid[row.otherUid] ?? `User ${row.otherUid.slice(0, 6)}`;
      const haystack = [
        otherName,
        row.shiftTitle ?? "",
        row.lastMessageText ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [namesByUid, rows, searchText, unreadOnly]);

  const groupedListItems = useMemo<ListItem[]>(() => {
    if (groupMode === "latest") {
      return filteredRows.map((chat) => ({
        type: "chat",
        key: `chat:${chat.id}`,
        chat,
      }));
    }

    const byGroup = new Map<string, { title: string; chats: ChatRow[]; latestMs: number }>();
    for (const row of filteredRows) {
      const groupByBusiness = userRole === "worker";
      const groupKey = groupByBusiness
        ? row.otherUid
        : row.shiftId?.trim()
          ? row.shiftId
          : "__no_shift__";
      const groupTitle = groupByBusiness
        ? namesByUid[row.otherUid] ?? `Business ${row.otherUid.slice(0, 6)}`
        : row.shiftTitle?.trim()
          ? row.shiftTitle.trim()
          : "General chats";
      const existing = byGroup.get(groupKey);
      if (existing) {
        existing.chats.push(row);
        existing.latestMs = Math.max(existing.latestMs, row.updatedAtMs || 0);
      } else {
        byGroup.set(groupKey, {
          title: groupTitle,
          chats: [row],
          latestMs: row.updatedAtMs || 0,
        });
      }
    }

    const groups = Array.from(byGroup.entries()).sort((a, b) => b[1].latestMs - a[1].latestMs);
    const items: ListItem[] = [];
    for (const [groupKey, group] of groups) {
      group.chats.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
      items.push({
        type: "group",
        key: `group:${groupKey}`,
        title: group.title,
        count: group.chats.length,
      });
      for (const chat of group.chats) {
        items.push({
          type: "chat",
          key: `chat:${chat.id}`,
          chat,
        });
      }
    }
    return items;
  }, [filteredRows, groupMode, namesByUid, userRole]);

  const unreadCount = useMemo(
    () => rows.reduce((acc, row) => (row.unread ? acc + 1 : acc), 0),
    [rows],
  );

  const groupedLabel = userRole === "worker" ? "Grouped by business" : "Grouped by shift";

  const hasActiveFilters = unreadOnly || groupMode !== "latest";
  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (unreadOnly) parts.push(`Unread (${unreadCount})`);
    if (groupMode !== "latest") parts.push(groupedLabel);
    return parts.length ? parts.join(" · ") : "All";
  }, [groupMode, groupedLabel, unreadCount, unreadOnly]);

  const renderChatRow = (item: ChatRow) => {
    const title = namesByUid[item.otherUid] ?? `User ${item.otherUid.slice(0, 6)}`;
    const time = formatChatTime(item.updatedAtMs);
    return (
      <Pressable
        style={({ pressed }) => [
          styles.row,
          item.unread && styles.rowUnread,
          pressed && { opacity: 0.95 },
        ]}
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
        <View style={[styles.avatar, item.unread && styles.avatarUnread]}>
          <Text style={styles.avatarText}>{initialsFor(title)}</Text>
          {item.unread ? <View style={styles.unreadDot} /> : null}
        </View>

        <View style={styles.rowBody}>
          <View style={styles.rowTopLine}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {title}
            </Text>
            {time ? <Text style={styles.rowTime}>{time}</Text> : null}
          </View>

          {item.shiftTitle ? (
            <View style={styles.shiftPill}>
              <Ionicons name="briefcase-outline" size={12} color="#334155" />
              <Text style={styles.shiftPillText} numberOfLines={1}>
                {item.shiftTitle}
              </Text>
            </View>
          ) : null}

          <Text
            style={[styles.rowSub, item.unread && styles.rowSubUnread]}
            numberOfLines={1}
          >
            {item.lastMessageText ?? "No messages yet"}
          </Text>
        </View>
      </Pressable>
    );
  };

  const renderListItem = ({ item }: { item: ListItem }) => {
    if (item.type === "group") {
      return (
        <View style={styles.groupHeader}>
          <Text style={styles.groupTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.groupCount}>{item.count}</Text>
        </View>
      );
    }
    return renderChatRow(item.chat);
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
        <>
          <View style={styles.toolsWrap}>
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={16} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by person, shift, or message"
                placeholderTextColor="#94A3B8"
                value={searchText}
                onChangeText={setSearchText}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchText ? (
                <Pressable
                  onPress={() => setSearchText("")}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                >
                  <Ionicons name="close-circle" size={16} color="#94A3B8" />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filtersCard}>
              <Pressable
                onPress={() => setFilterOpen(true)}
                style={({ pressed }) => [
                  styles.filterButton,
                  pressed && { opacity: 0.97 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Open filters"
              >
                <View style={styles.filterIconWrap}>
                  <Ionicons name="options-outline" size={18} color={INK} />
                  {hasActiveFilters ? <View style={styles.activeDot} /> : null}
                </View>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.filterButtonTopRow}>
                    <Text style={styles.filterButtonTitle}>Filters</Text>
                    <View style={styles.filterRightRow}>
                      {hasActiveFilters ? (
                        <Pressable
                          onPress={() => {
                            setUnreadOnly(false);
                            setGroupMode("latest");
                          }}
                          hitSlop={10}
                          style={({ pressed }) => [
                            styles.clearInline,
                            pressed && { opacity: 0.8 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel="Clear filters"
                        >
                          <Text style={styles.clearInlineText}>Clear</Text>
                        </Pressable>
                      ) : null}

                      <View style={styles.countBadge}>
                        <Text style={styles.countBadgeText}>
                          {filteredRows.length}/{rows.length}
                        </Text>
                      </View>

                      <Ionicons
                        name="chevron-down"
                        size={18}
                        color="#64748B"
                      />
                    </View>
                  </View>
                  {hasActiveFilters ? (
                    <Text style={styles.filterButtonSub} numberOfLines={1}>
                      {activeFilterSummary}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            </View>
          </View>

          <Modal
            visible={filterOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setFilterOpen(false)}
          >
            <Pressable
              style={styles.modalOverlay}
              onPress={() => setFilterOpen(false)}
              accessibilityLabel="Close filters"
            >
              <Pressable
                style={styles.modalCard}
                onPress={(e) => e.stopPropagation()}
              >
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Filters</Text>
                  <Pressable
                    onPress={() => setFilterOpen(false)}
                    style={({ pressed }) => [
                      styles.closeBtn,
                      pressed && { opacity: 0.85 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                  >
                    <Ionicons name="close" size={18} color={INK} />
                  </Pressable>
                </View>

                <Text style={styles.sectionLabel}>Scope</Text>
                <View style={styles.chipsWrap}>
                  <Pressable
                    onPress={() => setUnreadOnly(false)}
                    style={({ pressed }) => [
                      styles.chip,
                      !unreadOnly && styles.chipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        !unreadOnly && styles.chipTextActive,
                      ]}
                    >
                      All
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setUnreadOnly(true)}
                    style={({ pressed }) => [
                      styles.chip,
                      unreadOnly && styles.chipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        unreadOnly && styles.chipTextActive,
                      ]}
                    >
                      Unread ({unreadCount})
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.modalDivider} />

                <Text style={styles.sectionLabel}>View</Text>
                <View style={styles.chipsWrap}>
                  <Pressable
                    onPress={() => setGroupMode("latest")}
                    style={({ pressed }) => [
                      styles.chip,
                      groupMode === "latest" && styles.chipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        groupMode === "latest" && styles.chipTextActive,
                      ]}
                    >
                      Latest
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setGroupMode("grouped")}
                    style={({ pressed }) => [
                      styles.chip,
                      groupMode === "grouped" && styles.chipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        groupMode === "grouped" && styles.chipTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {groupedLabel}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.modalFooter}>
                  <Pressable
                    onPress={() => {
                      setUnreadOnly(false);
                      setGroupMode("latest");
                    }}
                    style={({ pressed }) => [
                      styles.clearBtn,
                      pressed && { opacity: 0.95 },
                    ]}
                  >
                    <Text style={styles.clearBtnText}>Clear</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setFilterOpen(false)}
                    style={({ pressed }) => [
                      styles.applyBtn,
                      pressed && { opacity: 0.95 },
                    ]}
                  >
                    <Text style={styles.applyBtnText}>Done</Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </Modal>

          {groupedListItems.length === 0 ? (
            <View style={styles.centered}>
              <Text style={styles.emptyTitle}>No matching chats</Text>
              <Text style={styles.emptySub}>
                Try a different keyword or clear filters.
              </Text>
            </View>
          ) : (
            <FlatList
              data={groupedListItems}
              keyExtractor={(item) => item.key}
              renderItem={renderListItem}
              contentContainerStyle={styles.list}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
              }
            />
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },

  header: {
    backgroundColor: BLUE,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerTextBlock: { flexShrink: 1, paddingRight: 12 },
  headerTitle: { color: "#fff", fontSize: 24, fontWeight: "900", letterSpacing: 0.2 },
  backIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },

  list: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  toolsWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 2,
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    padding: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#D8E1EE",
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 12,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    color: INK,
    fontWeight: "700",
    fontSize: 14,
    paddingVertical: 0,
  },
  filtersCard: { marginTop: 2 },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  filterIconWrap: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  activeDot: {
    position: "absolute",
    right: -1,
    top: -1,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: BLUE,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  filterButtonTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  filterButtonTitle: { fontWeight: "900", color: INK, fontSize: 13 },
  filterRightRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  countBadge: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countBadgeText: { fontWeight: "900", color: "#334155", fontSize: 11 },
  filterButtonSub: {
    marginTop: 2,
    color: "#64748B",
    fontWeight: "800",
    fontSize: 10,
  },
  clearInline: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 10 },
  clearInlineText: { fontWeight: "900", color: BLUE, fontSize: 12 },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
    padding: 16,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  modalTitle: { fontSize: 15, fontWeight: "900", color: INK },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#F8FAFC",
  },
  sectionLabel: {
    marginTop: 10,
    marginBottom: 6,
    color: "#64748B",
    fontWeight: "900",
    fontSize: 11,
  },
  modalDivider: { height: 1, backgroundColor: BORDER, marginTop: 12 },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
  },
  chipActive: { backgroundColor: BLUE, borderColor: BLUE },
  chipText: { fontWeight: "900", color: INK, fontSize: 12 },
  chipTextActive: { color: "#FFFFFF" },
  modalFooter: { flexDirection: "row", gap: 10, marginTop: 14 },
  clearBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  clearBtnText: { fontWeight: "900", color: INK },
  applyBtn: {
    flex: 1,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  applyBtnText: { fontWeight: "900", color: "#FFFFFF" },
  groupHeader: {
    marginTop: 10,
    marginBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 2,
  },
  groupTitle: { fontSize: 12, color: "#475569", fontWeight: "900", flex: 1, marginRight: 8 },
  groupCount: {
    color: BLUE,
    fontWeight: "900",
    fontSize: 11,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: "#DFE7F3",
    marginBottom: 10,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  rowUnread: {
    borderColor: "#93C5FD",
    backgroundColor: "#F8FBFF",
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatarUnread: { backgroundColor: "#DBEAFE", borderColor: "#93C5FD" },
  avatarText: { color: "#1E3A8A", fontWeight: "900", fontSize: 14 },
  unreadDot: {
    position: "absolute",
    right: -2,
    top: -2,
    width: 11,
    height: 11,
    borderRadius: 999,
    backgroundColor: UNREAD,
    borderWidth: 2,
    borderColor: SURFACE,
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTopLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowTitle: { flex: 1, fontSize: 15, fontWeight: "900", color: INK },
  rowTime: { color: "#6B7280", fontWeight: "800", fontSize: 12 },
  shiftPill: {
    marginTop: 6,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#EEF4FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    maxWidth: "100%",
  },
  shiftPillText: { color: "#1E3A8A", fontWeight: "900", fontSize: 12, flexShrink: 1 },
  rowSub: { marginTop: 7, color: "#6B7280", fontWeight: "700", fontSize: 13 },
  rowSubUnread: { color: INK, fontWeight: "900" },

  emptyTitle: { fontSize: 17, fontWeight: "900", color: "#0F172A" },
  emptySub: { marginTop: 6, color: "#64748B", textAlign: "center", fontWeight: "700", lineHeight: 20 },
});

