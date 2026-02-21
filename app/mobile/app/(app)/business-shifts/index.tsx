import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Shift, ShiftApplication, UserProfile } from "@shiftmarketplace/shared";
import {
  acceptApplication,
  getApplicationsForBusiness,
  rejectApplication,
} from "../../../api/applications";
import { getShifts } from "../../../api/shifts";
import { auth } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";

const statusLabel: Record<string, string> = {
  posted: "Posted",
  accepted: "Accepted",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const formatDateTime = (iso: string) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function getCallableErrorMessage(err: unknown, fallback: string): string {
  if (!err || typeof err !== "object") return fallback;
  const e = err as { message?: string; details?: unknown };
  if (e.details && typeof e.details === "string") return e.details;
  if (e.details && typeof e.details === "object" && e.details !== null && "message" in e.details) {
    return String((e.details as { message: string }).message);
  }
  if (e.message && e.message !== "INTERNAL" && e.message !== "internal") return e.message;
  return fallback;
}

export default function BusinessShiftsScreen() {
  const uid = auth.currentUser?.uid ?? "";
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [applications, setApplications] = useState<ShiftApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionApplicationId, setActionApplicationId] = useState<string | null>(null);

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (!uid) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (showSpinner) setLoading(true);
      setRefreshing(!!refreshing);
      try {
        const [profileData, allShifts, apps] = await Promise.all([
          getUserProfile(uid),
          getShifts({ limit: 200 }),
          getApplicationsForBusiness(),
        ]);
        setProfile(profileData);
        setShifts(allShifts.filter((s) => s.businessId === uid));
        setApplications(apps);
      } catch {
        Alert.alert("Error", "Unable to load shifts and applications.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [uid],
  );

  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    void load(false);
  };

  const openShifts = useMemo(
    () => shifts.filter((s) => s.status === "posted"),
    [shifts],
  );
  const inProgressShifts = useMemo(
    () => shifts.filter((s) => s.status === "accepted" || s.status === "in_progress"),
    [shifts],
  );

  const applicationsByShiftId = useMemo(() => {
    const map: Record<string, ShiftApplication[]> = {};
    for (const app of applications) {
      if (!map[app.shiftId]) map[app.shiftId] = [];
      map[app.shiftId].push(app);
    }
    return map;
  }, [applications]);

  const handleAccept = useCallback(
    async (applicationId: string) => {
      setActionApplicationId(applicationId);
      try {
        await acceptApplication({ applicationId });
        Alert.alert("Accepted", "You have accepted this worker for the shift.");
        await load(false);
      } catch (err: unknown) {
        const msg = getCallableErrorMessage(err, "Failed to accept.");
        Alert.alert("Error", msg);
      } finally {
        setActionApplicationId(null);
      }
    },
    [load],
  );

  const handleReject = useCallback(
    async (applicationId: string) => {
      setActionApplicationId(applicationId);
      try {
        await rejectApplication({ applicationId });
        Alert.alert("Rejected", "Application rejected.");
        await load(false);
      } catch (err: unknown) {
        const msg = getCallableErrorMessage(err, "Failed to reject.");
        Alert.alert("Error", msg);
      } finally {
        setActionApplicationId(null);
      }
    },
    [load],
  );

  if (profile?.role !== "business") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <Text style={styles.errorText}>Only business accounts can view this page.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Your Shifts</Text>
        <Text style={styles.headerSub}>Review applications and manage shifts</Text>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Open Shifts — with applications */}
        <Text style={styles.sectionTitle}>Open Shifts</Text>
        {openShifts.length === 0 ? (
          <Text style={styles.empty}>No open shifts. Post a new shift to receive applications.</Text>
        ) : (
          openShifts.map((shift) => {
            const shiftApps = (applicationsByShiftId[shift.id] ?? []).filter((a) => a.status === "pending");
            return (
              <View key={shift.id} style={styles.shiftCard}>
                <View style={styles.shiftHeader}>
                  <Text style={styles.shiftTitle}>{shift.title}</Text>
                  <Text style={styles.shiftMeta}>{shift.location}</Text>
                  <Text style={styles.shiftMeta}>Starts {formatDateTime(shift.startTime)}</Text>
                  <Text style={styles.shiftRate}>EUR {shift.hourlyRate}/hr</Text>
                </View>
                <Text style={styles.appsLabel}>
                  Applications ({shiftApps.length})
                </Text>
                {shiftApps.length === 0 ? (
                  <Text style={styles.noApps}>No pending applications</Text>
                ) : (
                  shiftApps.map((app) => (
                    <View key={app.id} style={styles.applicationCard}>
                      <Text style={styles.appWorkerName}>{app.workerName}</Text>
                      {app.experienceSummary ? (
                        <Text style={styles.appSummary}>Experience: {app.experienceSummary}</Text>
                      ) : null}
                      {app.skills.length > 0 ? (
                        <Text style={styles.appSkills}>
                          Skills: {app.skills.join(", ")}
                        </Text>
                      ) : null}
                      <View style={styles.appActions}>
                        <Pressable
                          style={[styles.acceptBtn, actionApplicationId === app.id && styles.btnDisabled]}
                          onPress={() => handleAccept(app.id)}
                          disabled={actionApplicationId === app.id}
                        >
                          <Text style={styles.acceptBtnText}>
                            {actionApplicationId === app.id ? "..." : "Accept"}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[styles.rejectBtn, actionApplicationId === app.id && styles.btnDisabled]}
                          onPress={() => handleReject(app.id)}
                          disabled={actionApplicationId === app.id}
                        >
                          <Text style={styles.rejectBtnText}>Reject</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </View>
            );
          })
        )}

        {/* Shifts In-Progress */}
        <Text style={[styles.sectionTitle, styles.sectionTitleSecond]}>Shifts In-Progress</Text>
        {inProgressShifts.length === 0 ? (
          <Text style={styles.empty}>No shifts in progress. Accept a worker from an open shift above.</Text>
        ) : (
          inProgressShifts.map((shift) => (
            <View key={shift.id} style={styles.shiftCard}>
              <View style={styles.shiftHeader}>
                <Text style={styles.shiftTitle}>{shift.title}</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{statusLabel[shift.status] ?? shift.status}</Text>
                </View>
              </View>
              <Text style={styles.shiftMeta}>{shift.location}</Text>
              <Text style={styles.shiftMeta}>Starts {formatDateTime(shift.startTime)}</Text>
              <Text style={styles.shiftRate}>EUR {shift.hourlyRate}/hr</Text>
              {shift.assignedWorkerName ? (
                <Text style={styles.assignedWorker}>Worker: {shift.assignedWorkerName}</Text>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f7f4f1",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    backgroundColor: "#0f766e",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  headerTitle: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "700",
  },
  headerSub: {
    color: "#d0efe9",
    marginTop: 4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1d1c1a",
    marginBottom: 12,
  },
  sectionTitleSecond: {
    marginTop: 24,
  },
  empty: {
    color: "#5b554f",
    marginBottom: 8,
  },
  shiftCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  shiftHeader: {
    marginBottom: 6,
  },
  shiftTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  shiftMeta: {
    color: "#4b5563",
    marginTop: 4,
  },
  shiftRate: {
    marginTop: 8,
    fontWeight: "700",
    color: "#111827",
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#e5f6f3",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 8,
  },
  badgeText: {
    color: "#0f766e",
    fontSize: 12,
    fontWeight: "600",
  },
  assignedWorker: {
    marginTop: 8,
    color: "#0f766e",
    fontWeight: "600",
  },
  appsLabel: {
    marginTop: 12,
    marginBottom: 8,
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
  },
  noApps: {
    color: "#9ca3af",
    fontSize: 13,
  },
  applicationCard: {
    backgroundColor: "#faf9f7",
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
    borderLeftWidth: 4,
    borderLeftColor: "#0f766e",
  },
  appWorkerName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1d1c1a",
  },
  appSummary: {
    marginTop: 6,
    fontSize: 13,
    color: "#5b554f",
    lineHeight: 18,
  },
  appSkills: {
    marginTop: 4,
    fontSize: 13,
    color: "#0f766e",
    fontWeight: "500",
  },
  appActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  acceptBtn: {
    backgroundColor: "#0f766e",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  acceptBtnText: {
    color: "#fff",
    fontWeight: "600",
  },
  rejectBtn: {
    borderWidth: 1,
    borderColor: "#b91c1c",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  rejectBtnText: {
    color: "#b91c1c",
    fontWeight: "600",
  },
  btnDisabled: {
    opacity: 0.6,
  },
  errorText: {
    color: "#b91c1c",
    fontSize: 16,
  },
});
