import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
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

const SORT_OPTIONS = ["Newest", "Rate Low", "Rate High"] as const;
const statusLabel: Record<string, string> = {
  posted: "Posted",
  accepted: "Accepted",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const isUnknownBusinessName = (value?: string) => {
  const text = (value ?? "").trim();
  if (!text) {
    return true;
  }
  return text.toLowerCase() === "unknown business";
};

const formatTime = (iso: string) => {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString("en-IE", {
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

  const resolveBusinessName = useCallback(
    (shift: Shift) => {
      if (!isUnknownBusinessName(shift.businessName)) {
        return shift.businessName;
      }
      return businessNameById[shift.businessId] ?? "Unknown business";
    },
    [businessNameById],
  );

  const resolveWorkerNameFromShift = useCallback(
    (shift: Shift) => {
      const explicitName = shift.assignedWorkerName?.trim();
      if (explicitName) {
        return explicitName;
      }

      if (!shift.assignedWorkerId) {
        return "Not accepted yet";
      }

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
      if (explicitName) {
        return explicitName;
      }

      const workerId = shift.assignedWorkerId;
      if (!workerId) {
        return "Not accepted yet";
      }

      if (workerNameById[workerId]) {
        return workerNameById[workerId];
      }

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
        // Fallback to worker id when profile lookup fails.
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

      if (showSpinner) {
        setLoading(true);
      }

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

    if (unresolvedIds.length === 0) {
      return;
    }

    const updates: Record<string, string> = {};
    await Promise.all(
      unresolvedIds.map(async (businessId) => {
        const snapshot = await getDoc(doc(db, "users", businessId));
        if (!snapshot.exists()) {
          return;
        }
        const data = snapshot.data() as Partial<UserProfile>;
        const name =
          data.businessName?.trim() ||
          data.fullName?.trim() ||
          "Unknown business";
        updates[businessId] = name;
      }),
    );

    if (Object.keys(updates).length > 0) {
      setBusinessNameById((previous) => ({ ...previous, ...updates }));
    }
  }, [businessNameById, shifts]);

  const hydrateWorkerNames = useCallback(async () => {
    if (!isBusiness) {
      return;
    }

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

    if (unresolvedIds.length === 0) {
      return;
    }

    const updates: Record<string, string> = {};
    await Promise.all(
      unresolvedIds.map(async (workerId) => {
        const snapshot = await getDoc(doc(db, "users", workerId));
        if (!snapshot.exists()) {
          return;
        }
        const data = snapshot.data() as Partial<UserProfile>;
        const name = data.fullName?.trim();
        if (name) {
          updates[workerId] = name;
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
          ? String(error.message)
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
      `Business: ${businessName}\nStatus: ${statusLabel[shift.status] ?? shift.status}\nLocation: ${shift.location}\nStart: ${formatTime(shift.startTime)}\nEnd: ${formatTime(shift.endTime)}\nAccepted by: ${acceptedBy}`,
    );
  };

  const renderShift = ({ item }: { item: Shift }) => {
    const businessName = resolveBusinessName(item);

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={isBusiness ? 0.85 : 1}
        onPress={isBusiness ? () => void onBusinessShiftPress(item) : undefined}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {statusLabel[item.status] ?? item.status}
            </Text>
          </View>
        </View>

        <Text style={styles.metaText}>{businessName}</Text>
        <Text style={styles.metaText}>{item.location}</Text>
        <Text style={styles.metaText}>
          {formatTime(item.startTime)} – {formatTime(item.endTime)}
        </Text>
        <Text style={styles.rateText}>EUR {item.hourlyRate}/hr</Text>

        {isBusiness ? (
          <Text style={styles.acceptedByText}>
            Accepted by: {resolveWorkerNameFromShift(item)}
          </Text>
        ) : null}

        {!isBusiness ? (
          (() => {
            const appStatus = applicationStatusByShiftId[item.id];
            const hasApplied = appStatus != null;
            const isRejected = appStatus === "rejected";
            const buttonDisabled =
              applyingShiftId === item.id || hasApplied;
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
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      </SafeAreaView>
    );
  }

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  return (
    <SafeAreaView style={styles.safe}>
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
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={26} color="#fff" />
            <Text style={styles.backButtonText}>Back</Text>
          </Pressable>
        </View>

        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search title, location, business"
            placeholderTextColor="#6b7280"
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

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

      {filteredShifts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>
            {isBusiness
              ? "No shifts posted yet."
              : "No available shifts right now."}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredShifts}
          keyExtractor={(item) => item.id}
          renderItem={renderShift}
          contentContainerStyle={styles.list}
          refreshing={refreshing}
          onRefresh={onRefresh}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f0f2f5",
  },
  header: {
    backgroundColor: "#0f766e",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  headerTextBlock: {
    flexShrink: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
  },
  backButtonText: {
    color: "#ffffff",
    fontSize: 12,
    marginTop: -2,
  },
  headerTitle: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "700",
  },
  headerSub: {
    color: "#d0efe9",
    marginTop: 2,
    marginBottom: 10,
  },
  searchRow: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
  },
  searchInput: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sortRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sortChip: {
    backgroundColor: "#ffffff",
    borderColor: "#d1d5db",
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  sortChipActive: {
    backgroundColor: "#0f766e",
    borderColor: "#0f766e",
  },
  sortChipText: {
    color: "#374151",
    fontWeight: "500",
  },
  sortChipTextActive: {
    color: "#ffffff",
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  badge: {
    backgroundColor: "#e5f6f3",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    color: "#0f766e",
    fontSize: 12,
    fontWeight: "700",
  },
  metaText: {
    color: "#4b5563",
    marginBottom: 3,
  },
  rateText: {
    marginTop: 6,
    color: "#111827",
    fontWeight: "700",
  },
  acceptedByText: {
    marginTop: 8,
    color: "#111827",
  },
  tapHint: {
    marginTop: 8,
    color: "#0f766e",
    fontWeight: "600",
  },
  takeButton: {
    marginTop: 10,
    backgroundColor: "#0f766e",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  takeButtonDisabled: {
    opacity: 0.6,
  },
  takeButtonRejected: {
    backgroundColor: "#991b1b",
  },
  takeButtonText: {
    color: "#ffffff",
    fontWeight: "700",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  emptyTitle: {
    color: "#4b5563",
    fontSize: 16,
    textAlign: "center",
  },
});
