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
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import type { Shift, UserProfile } from "@shiftmarketplace/shared";
import { createApplication, getMyApplications } from "../../api/applications";
import { getShifts } from "../../api/shifts";
import { auth } from "../../lib/firebase";
import { getUserProfile } from "../../lib/profile";

const statusLabel: Record<string, string> = {
  posted: "Posted",
  accepted: "Accepted",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const formatDateTime = (iso: string) => {
  if (!iso) {
    return "Unknown date";
  }

  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) {
    return "Unknown date";
  }

  return value.toLocaleString("en-IE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function HomeScreen() {
  const router = useRouter();
  const user = auth.currentUser;
  const uid = user?.uid ?? "";

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionShiftId, setActionShiftId] = useState<string | null>(null);
  const [appliedShiftIds, setAppliedShiftIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (silent: boolean) => {
      if (!uid) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (!silent) {
        setLoading(true);
      }

      setError(null);
      try {
        const profileData = await getUserProfile(uid);
        setProfile(profileData);

        const role = profileData?.role;
        if (!role) {
          setShifts([]);
          return;
        }

        if (role === "worker") {
          const [openShifts, myApps] = await Promise.all([
            getShifts({ status: "posted", limit: 30 }),
            getMyApplications(),
          ]);
          setShifts(openShifts);
          setAppliedShiftIds(new Set(myApps.map((a) => a.shiftId)));
          return;
        }

        const recentShifts = await getShifts({ limit: 100 });
        setShifts(
          recentShifts
            .filter((shift) => shift.businessId === uid)
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
            ),
        );
      } catch {
        setError("Unable to load your dashboard. Pull to refresh and try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [uid],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboard(false);
    }, [loadDashboard]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    void loadDashboard(true);
  };

  const handleLogout = async () => {
    await signOut(auth);
    router.replace("/(auth)/login");
  };

  const handleApplyForShift = async (shiftId: string) => {
    setActionShiftId(shiftId);
    try {
      await createApplication({ shiftId });
      Alert.alert("Applied", "Your application has been submitted. The business will review it.");
      setAppliedShiftIds((prev) => new Set(prev).add(shiftId));
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Unable to apply for this shift right now.";
      Alert.alert("Unable to apply", message);
    } finally {
      setActionShiftId(null);
    }
  };

  const isWorker = profile?.role === "worker";
  const isBusiness = profile?.role === "business";

  const summary = useMemo(() => {
    if (isWorker) {
      return `${shifts.length} open shifts available`;
    }
    if (isBusiness) {
      const posted = shifts.filter((shift) => shift.status === "posted").length;
      return `${posted} active postings`;
    }
    return "Complete onboarding to continue";
  }, [isBusiness, isWorker, shifts]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#0f766e" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      <View style={styles.card}>
        <Text style={styles.title}>
          {isBusiness ? "Business Dashboard" : "Worker Dashboard"}
        </Text>
        <Text style={styles.subtitle}>
          Welcome {user?.displayName ?? "there"}.
        </Text>
        <Text style={styles.summary}>{summary}</Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {!profile?.role ? (
          <View>
            <Text style={styles.body}>
              Your account type is not set yet. Finish setup to continue.
            </Text>
            <Pressable
              style={styles.primaryButton}
              onPress={() => router.replace("/(onboarding)/role")}
            >
              <Text style={styles.primaryButtonText}>Complete setup</Text>
            </Pressable>
          </View>
        ) : null}

        {isWorker ? (
          <View>
            <View style={styles.row}>
              <Pressable
                style={styles.primaryButton}
                onPress={() => router.push("/(app)/shifts")}
              >
                <Text style={styles.primaryButtonText}>Browse all shifts</Text>
              </Pressable>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => router.push("/(app)/calendar")}
              >
                <Text style={styles.secondaryButtonText}>Calendar</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionTitle}>Jobs available to take</Text>
            {shifts.length === 0 ? (
              <Text style={styles.empty}>No open shifts right now.</Text>
            ) : (
              shifts.slice(0, 12).map((shift) => (
                <View key={shift.id} style={styles.shiftCard}>
                  <Text style={styles.shiftTitle}>{shift.title}</Text>
                  <Text style={styles.shiftMeta}>{shift.businessName}</Text>
                  <Text style={styles.shiftMeta}>{shift.location}</Text>
                  <Text style={styles.shiftMeta}>
                    {formatDateTime(shift.startTime)}
                  </Text>
                  <Text style={styles.shiftRate}>EUR {shift.hourlyRate}/hr</Text>
                  <Pressable
                    style={[
                      styles.acceptButton,
                      (actionShiftId === shift.id || appliedShiftIds.has(shift.id)) && styles.acceptButtonDisabled,
                    ]}
                    onPress={() => handleApplyForShift(shift.id)}
                    disabled={actionShiftId === shift.id || appliedShiftIds.has(shift.id)}
                  >
                    <Text style={styles.acceptButtonText}>
                      {actionShiftId === shift.id
                        ? "Applying..."
                        : appliedShiftIds.has(shift.id)
                          ? "Applied"
                          : "Apply for shift"}
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : null}

        {isBusiness ? (
          <View>
            <View style={styles.row}>
              <Pressable
                style={styles.primaryButton}
                onPress={() => router.push("/(app)/post-shift")}
              >
                <Text style={styles.primaryButtonText}>Post new shift</Text>
              </Pressable>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => router.push("/(app)/business-shifts")}
              >
                <Text style={styles.secondaryButtonText}>Your Shifts</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionTitle}>Your recent shifts</Text>
            {shifts.length === 0 ? (
              <Text style={styles.empty}>
                You have not posted shifts yet.
              </Text>
            ) : (
              shifts.slice(0, 12).map((shift) => (
                <View key={shift.id} style={styles.shiftCard}>
                  <View style={styles.shiftHeader}>
                    <Text style={styles.shiftTitle}>{shift.title}</Text>
                    <Text style={styles.statusChip}>
                      {statusLabel[shift.status] ?? shift.status}
                    </Text>
                  </View>
                  <Text style={styles.shiftMeta}>{shift.location}</Text>
                  <Text style={styles.shiftMeta}>
                    Starts {formatDateTime(shift.startTime)}
                  </Text>
                  <Text style={styles.shiftRate}>EUR {shift.hourlyRate}/hr</Text>
                </View>
              ))
            )}
          </View>
        ) : null}

        <Pressable style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f7f4f1",
  },
  content: {
    padding: 20,
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f7f4f1",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1d1c1a",
  },
  subtitle: {
    marginTop: 6,
    color: "#5b554f",
  },
  summary: {
    marginTop: 8,
    color: "#0f766e",
    fontWeight: "600",
  },
  body: {
    marginTop: 14,
    marginBottom: 12,
    color: "#5b554f",
    lineHeight: 20,
  },
  error: {
    marginTop: 12,
    color: "#b91c1c",
  },
  row: {
    marginTop: 16,
  },
  primaryButton: {
    backgroundColor: "#0f766e",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#0f766e",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#0f766e",
    fontWeight: "600",
  },
  sectionTitle: {
    marginTop: 20,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "700",
    color: "#1d1c1a",
  },
  empty: {
    color: "#5b554f",
    marginBottom: 8,
  },
  shiftCard: {
    borderWidth: 1,
    borderColor: "#ece6df",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: "#faf9f7",
  },
  shiftHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  shiftTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1d1c1a",
    flex: 1,
  },
  statusChip: {
    marginLeft: 8,
    color: "#0f766e",
    fontWeight: "600",
    fontSize: 12,
  },
  shiftMeta: {
    marginTop: 4,
    color: "#5b554f",
  },
  shiftRate: {
    marginTop: 8,
    fontWeight: "700",
    color: "#1d1c1a",
  },
  acceptButton: {
    marginTop: 10,
    backgroundColor: "#0f766e",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  acceptButtonDisabled: {
    opacity: 0.6,
  },
  acceptButtonText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  logoutButton: {
    marginTop: 18,
    backgroundColor: "#ef4444",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  logoutText: {
    color: "#ffffff",
    fontWeight: "600",
  },
});
