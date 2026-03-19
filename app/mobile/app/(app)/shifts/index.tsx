import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { doc, getDoc } from "firebase/firestore";
import type {
  Shift,
  ShiftApplicationStatus,
  UserProfile,
} from "@shiftmarketplace/shared";
import {
  createApplication,
  getMyApplications,
} from "../../../api/applications";
import { getShifts } from "../../../api/shifts";
import { auth, db } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useUnreadShifts } from "../../../lib/useUnreadShifts";

const BLUE = "#1D4ED8";
const SORT_OPTIONS = ["Newest", "Rate Low", "Rate High"] as const;

const statusLabel: Record<string, string> = {
  posted: "Open",
  accepted: "Filled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const isUnknownBusinessName = (value?: string) => {
  const text = (value ?? "").trim();
  if (!text) return true;
  return text.toLowerCase() === "unknown business";
};

const formatTime = (iso: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function ShiftsScreen() {
  const userId = auth.currentUser?.uid ?? "";
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [applyingShiftId, setApplyingShiftId] = useState<string | null>(null);
  /** Per-shift application status so worker sees Rejected vs Applied vs none */
  const [applicationStatusByShiftId, setApplicationStatusByShiftId] = useState<
    Record<string, ShiftApplicationStatus>
  >({});
  const [search, setSearch] = useState("");
  const [activeSort, setActiveSort] =
    useState<(typeof SORT_OPTIONS)[number]>("Newest");

  const [businessNameById, setBusinessNameById] = useState<
    Record<string, string>
  >({});
  const [workerNameById, setWorkerNameById] = useState<Record<string, string>>(
    {},
  );

  const isBusiness = profile?.role === "business";
  const router = useRouter();
  const { unreadShiftIds } = useUnreadShifts(userId);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const resolveBusinessName = useCallback(
    (shift: Shift) => {
      if (!isUnknownBusinessName(shift.businessName)) return shift.businessName;
      return businessNameById[shift.businessId] ?? "Unknown business";
    },
    [businessNameById],
  );

  const resolveWorkerNameFromShift = useCallback(
    (shift: Shift) => {
      const explicitName = shift.assignedWorkerName?.trim();
      if (explicitName) return explicitName;

      if (!shift.assignedWorkerId) return "Not accepted yet";

      return (
        workerNameById[shift.assignedWorkerId] ??
        `Worker ${shift.assignedWorkerId.slice(0, 6)}`
      );
    },
    [workerNameById],
  );

  const getWorkerNameForDetails = useCallback(
    async (shift: Shift) => {
      const explicitName = shift.assignedWorkerName?.trim();
      if (explicitName) return explicitName;

      const workerId = shift.assignedWorkerId;
      if (!workerId) return "Not accepted yet";

      if (workerNameById[workerId]) return workerNameById[workerId];

      try {
        const snapshot = await getDoc(doc(db, "users", workerId));
        if (snapshot.exists()) {
          const data = snapshot.data() as Partial<UserProfile>;
          const workerName = data.fullName?.trim();
          if (workerName) {
            setWorkerNameById((previous) => ({
              ...previous,
              [workerId]: workerName,
            }));
            return workerName;
          }
        }
      } catch {
        // ignore
      }

      return `Worker ${workerId.slice(0, 6)}`;
    },
    [workerNameById],
  );

  const loadShifts = useCallback(
    async (showSpinner: boolean) => {
      if (!userId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showSpinner) setLoading(true);

      try {
        const userProfile = await getUserProfile(userId);
        setProfile(userProfile);

        if (userProfile?.role === "business") {
          const allShifts = await getShifts({ limit: 100 });
          setShifts(allShifts.filter((shift) => shift.businessId === userId));
        } else {
          const [openShifts, myApps] = await Promise.all([
            getShifts({ status: "posted", limit: 50 }),
            getMyApplications(),
          ]);
          setShifts(openShifts);
          const statusByShift: Record<string, ShiftApplicationStatus> = {};
          for (const a of myApps) {
            statusByShift[a.shiftId] = a.status;
          }
          setApplicationStatusByShiftId(statusByShift);
        }
      } catch {
        Alert.alert("Error", "Unable to load shifts right now.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  const hydrateBusinessNames = useCallback(async () => {
    const unresolvedIds = Array.from(
      new Set(
        shifts
          .filter(
            (shift) =>
              isUnknownBusinessName(shift.businessName) &&
              !businessNameById[shift.businessId],
          )
          .map((shift) => shift.businessId)
          .filter(Boolean),
      ),
    );

    if (unresolvedIds.length === 0) return;

    const updates: Record<string, string> = {};
    await Promise.all(
      unresolvedIds.map(async (businessId) => {
        try {
          const snapshot = await getDoc(doc(db, "users", businessId));
          if (!snapshot.exists()) return;
          const data = snapshot.data() as Partial<UserProfile>;
          const name =
            data.businessName?.trim() ||
            data.fullName?.trim() ||
            "Unknown business";
          updates[businessId] = name;
        } catch {
          // ignore
        }
      }),
    );

    if (Object.keys(updates).length > 0) {
      setBusinessNameById((previous) => ({ ...previous, ...updates }));
    }
  }, [businessNameById, shifts]);

  const hydrateWorkerNames = useCallback(async () => {
    if (!isBusiness) return;

    const unresolvedIds = Array.from(
      new Set(
        shifts
          .filter(
            (shift) =>
              shift.assignedWorkerId &&
              !shift.assignedWorkerName &&
              !workerNameById[shift.assignedWorkerId],
          )
          .map((shift) => shift.assignedWorkerId as string),
      ),
    );

    if (unresolvedIds.length === 0) return;

    const updates: Record<string, string> = {};
    await Promise.all(
      unresolvedIds.map(async (workerId) => {
        try {
          const snapshot = await getDoc(doc(db, "users", workerId));
          if (!snapshot.exists()) return;
          const data = snapshot.data() as Partial<UserProfile>;
          const name = data.fullName?.trim();
          if (name) updates[workerId] = name;
        } catch {
          // ignore
        }
      }),
    );

    if (Object.keys(updates).length > 0) {
      setWorkerNameById((previous) => ({ ...previous, ...updates }));
    }
  }, [isBusiness, shifts, workerNameById]);

  useFocusEffect(
    useCallback(() => {
      void loadShifts(true);
    }, [loadShifts]),
  );

  useFocusEffect(
    useCallback(() => {
      void hydrateBusinessNames();
      void hydrateWorkerNames();
    }, [hydrateBusinessNames, hydrateWorkerNames]),
  );

  const filteredShifts = useMemo(() => {
    const query = search.trim().toLowerCase();
    let result = [...shifts];

    if (query) {
      result = result.filter((shift) => {
        const businessName = resolveBusinessName(shift).toLowerCase();
        return (
          shift.title.toLowerCase().includes(query) ||
          shift.location.toLowerCase().includes(query) ||
          businessName.includes(query)
        );
      });
    }

    if (activeSort === "Newest") {
      result.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else if (activeSort === "Rate Low") {
      result.sort((a, b) => a.hourlyRate - b.hourlyRate);
    } else {
      result.sort((a, b) => b.hourlyRate - a.hourlyRate);
    }

    return result;
  }, [activeSort, resolveBusinessName, search, shifts]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadShifts(false);
  };

  const onApplyForShift = async (shiftId: string) => {
    setApplyingShiftId(shiftId);
    try {
      await createApplication({ shiftId });
      Alert.alert(
        "Applied",
        "Your application has been submitted. The business will review it.",
      );
      setApplicationStatusByShiftId((prev) => ({
        ...prev,
        [shiftId]: "pending",
      }));
    } catch (error: unknown) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message: string }).message)
          : "Unable to apply for this shift.";
      Alert.alert("Error", message);
    } finally {
      setApplyingShiftId(null);
    }
  };

  const onBusinessShiftPress = async (shift: Shift) => {
    const businessName = resolveBusinessName(shift);
    const acceptedBy = await getWorkerNameForDetails(shift);

    Alert.alert(
      shift.title,
      `Business: ${businessName}\nStatus: ${
        statusLabel[shift.status] ?? shift.status
      }\nLocation: ${shift.location}\nStart: ${formatTime(
        shift.startTime,
      )}\nEnd: ${formatTime(shift.endTime)}\nAccepted by: ${acceptedBy}`,
      shift.assignedWorkerId
        ? [
            { text: "Close", style: "cancel" },
            {
              text: "Message worker",
              onPress: () =>
                router.push({
                  pathname: "/(app)/messages/new",
                  params: {
                    otherUid: shift.assignedWorkerId as string,
                    shiftId: shift.id,
                    shiftTitle: shift.title,
                  },
                }),
            },
          ]
        : [{ text: "Close", style: "cancel" }],
    );
  };

  const renderShift = ({ item }: { item: Shift }) => {
    const businessName = resolveBusinessName(item);

    return (
      <TouchableOpacity
        style={styles.itemCard}
        activeOpacity={isBusiness ? 0.85 : 1}
        onPress={isBusiness ? () => void onBusinessShiftPress(item) : undefined}
      >
        <View style={styles.itemTopRow}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {item.title}
          </Text>

          <Text style={styles.chip}>
            {statusLabel[item.status] ?? item.status}
          </Text>
        </View>

        <Text style={styles.meta} numberOfLines={1}>
          {businessName}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {item.location}
        </Text>
        <Text style={styles.meta}>
          {formatTime(item.startTime)}{" "}
          {item.endTime ? `• ${formatTime(item.endTime)}` : ""}
        </Text>

        <Text style={styles.rate}>{`€${item.hourlyRate}/hr`}</Text>

        {isBusiness ? (
          <Text style={styles.tapHint}>
            Accepted by: {resolveWorkerNameFromShift(item)}
          </Text>
        ) : null}

        {!isBusiness ? (
          (() => {
            const appStatus = applicationStatusByShiftId[item.id];
            const hasApplied = appStatus != null;
            const isRejected = appStatus === "rejected";
            const buttonDisabled = applyingShiftId === item.id || hasApplied;
            const label =
              applyingShiftId === item.id
                ? "Applying..."
                : isRejected
                  ? "Rejected"
                  : appStatus === "pending"
                    ? "Applied"
                    : appStatus === "accepted"
                      ? "Accepted"
                      : "Apply for shift";
            return (
              <View style={styles.workerActions}>
                <Pressable
                  style={[
                    styles.takeButton,
                    buttonDisabled && styles.takeButtonDisabled,
                    isRejected && styles.takeButtonRejected,
                  ]}
                  onPress={() => onApplyForShift(item.id)}
                  disabled={buttonDisabled}
                >
                  <Text style={styles.takeButtonText}>{label}</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.moreDetailsButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/shifts/[id]",
                      params: { id: item.id },
                    })
                  }
                >
                  <Ionicons
                    name="information-circle-outline"
                    size={18}
                    color="#0F172A"
                  />
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.messageIconButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/(app)/messages/new",
                      params: {
                        otherUid: item.businessId,
                        shiftId: item.id,
                        shiftTitle: item.title,
                      },
                    })
                  }
                >
                  <View style={styles.iconWithBadgeOnCard}>
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={18}
                      color="#0F172A"
                    />
                    {unreadShiftIds.has(item.id) ? (
                      <View style={styles.unreadDotOnCard} />
                    ) : null}
                  </View>
                </Pressable>
              </View>
            );
          })()
        ) : (
          <Text style={styles.tapHint}>Tap to view details</Text>
        )}
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={BLUE} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTextBlock}>
            <Text style={styles.headerTitle}>
              {isBusiness ? "Your Shifts" : "Browse Shifts"}
            </Text>
            <Text style={styles.headerSub}>
              {filteredShifts.length} result
              {filteredShifts.length === 1 ? "" : "s"}
            </Text>
          </View>

          <Pressable
            onPress={goBack}
            hitSlop={10}
            style={({ pressed }) => [
              styles.backIcon,
              pressed && { opacity: 0.9 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      <View style={styles.controls}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search title, location, business"
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
          cursorColor={BLUE}
          selectionColor={BLUE}
        />

        <View style={styles.sortRow}>
          {SORT_OPTIONS.map((option) => (
            <Pressable
              key={option}
              style={[
                styles.sortChip,
                activeSort === option && styles.sortChipActive,
              ]}
              onPress={() => setActiveSort(option)}
            >
              <Text
                style={[
                  styles.sortChipText,
                  activeSort === option && styles.sortChipTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {filteredShifts.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>
            {isBusiness
              ? "No shifts posted yet."
              : "No available shifts right now."}
          </Text>
          <Text style={styles.emptySub}>
            {isBusiness
              ? "Post a shift from the dashboard to receive applications."
              : "Check back later or widen your search."}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredShifts}
          keyExtractor={(item) => item.id}
          renderItem={renderShift}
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
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },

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

  // NEW back button style (matches the “nice” look)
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

  controls: {
    padding: 16,
    paddingTop: 12,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#0F172A",
    fontWeight: "700",
  },
  sortRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    flexWrap: "wrap",
  },
  sortChip: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sortChipActive: {
    backgroundColor: "#EEF2FF",
    borderColor: BLUE,
  },
  sortChipText: { color: "#475569", fontWeight: "900" },
  sortChipTextActive: { color: "#0F172A" },

  list: { paddingHorizontal: 16, paddingBottom: 24 },

  itemCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  itemTitle: { flex: 1, fontSize: 16, fontWeight: "900", color: "#0F172A" },

  chip: {
    fontSize: 12,
    fontWeight: "900",
    color: BLUE,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  meta: { marginTop: 4, color: "#475569", fontWeight: "700" },
  rate: { marginTop: 10, color: "#0F172A", fontWeight: "900" },

  takeButton: {
    flex: 1,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  takeButtonDisabled: { opacity: 0.6 },
  takeButtonRejected: { backgroundColor: "#991b1b" },
  takeButtonText: { color: "#FFFFFF", fontWeight: "900" },

  tapHint: { marginTop: 10, color: "#475569", fontWeight: "800" },

  workerActions: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  messageIconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  iconWithBadgeOnCard: { position: "relative" },
  unreadDotOnCard: {
    position: "absolute",
    right: -2,
    top: -2,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: "#EF4444",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  emptyTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  emptySub: { marginTop: 6, color: "#64748B", textAlign: "center" },
  moreDetailsButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
});
