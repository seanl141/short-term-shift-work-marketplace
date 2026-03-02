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
import * as WebBrowser from "expo-web-browser";
import { signOut } from "firebase/auth";
import type { Shift, UserProfile } from "@shiftmarketplace/shared";
import { createApplication, getMyApplications } from "../../api/applications";
import {
  createConnectOnboardingLink,
  getConnectAccountStatus,
  type ConnectAccountStatus,
} from "../../api/connect";
import { getPayoutsForWorker, type PayoutItem } from "../../api/payouts";
import { getShifts } from "../../api/shifts";
import { auth } from "../../lib/firebase";
import { getUserProfile } from "../../lib/profile";
import { SafeAreaView } from "react-native-safe-area-context";

const BLUE = "#1D4ED8";

const statusLabel: Record<string, string> = {
  posted: "Open",
  accepted: "Filled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const formatDateTime = (iso: string) => {
  if (!iso) return "";
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "";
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
  const [appliedShiftIds, setAppliedShiftIds] = useState<Set<string>>(
    new Set(),
  );

  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [connectLoading, setConnectLoading] = useState(false);
  const [connectStatus, setConnectStatus] =
    useState<ConnectAccountStatus | null>(null);

  const isWorker = profile?.role === "worker";
  const isBusiness = profile?.role === "business";

  const loadDashboard = useCallback(
    async (silent: boolean) => {
      if (!uid) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (!silent) setLoading(true);

      setError(null);
      try {
        const profileData = await getUserProfile(uid);
        setProfile(profileData);

        const role = profileData?.role;
        if (!role) {
          setShifts([]);
          setPayouts([]);
          setConnectStatus(null);
          return;
        }

        if (role === "worker") {
          const [openShifts, myApps, myPayouts, status] = await Promise.all([
            getShifts({ status: "posted", limit: 30 }),
            getMyApplications(),
            getPayoutsForWorker(),
            getConnectAccountStatus(),
          ]);

          setShifts(openShifts);
          setAppliedShiftIds(new Set(myApps.map((a) => a.shiftId)));
          setPayouts(myPayouts);
          setConnectStatus(status);
          return;
        }

        const recentShifts = await getShifts({ limit: 100 });
        setShifts(
          recentShifts
            .filter((shift) => shift.businessId === uid)
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
            ),
        );

        setPayouts([]);
        setConnectStatus(null);
      } catch {
        setError(
          "Unable to load your dashboard. Pull to refresh and try again.",
        );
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

  const handleSetUpPaymentAccount = useCallback(async () => {
    setConnectLoading(true);
    try {
      const { url } = await createConnectOnboardingLink();
      await WebBrowser.openBrowserAsync(url, { presentationStyle: 1 });
      await loadDashboard(true);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not open setup.";
      Alert.alert("Error", msg);
    } finally {
      setConnectLoading(false);
    }
  }, [loadDashboard]);

  const handleLogout = async () => {
    await signOut(auth);
    router.replace("/(auth)/login");
  };

  const handleApplyForShift = async (shiftId: string) => {
    setActionShiftId(shiftId);
    try {
      await createApplication({ shiftId });
      Alert.alert(
        "Applied",
        "Your application has been submitted. The business will review it.",
      );
      setAppliedShiftIds((prev) => new Set(prev).add(shiftId));
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Unable to apply for this shift right now.";
      Alert.alert("Unable to apply", message);
    } finally {
      setActionShiftId(null);
    }
  };

  const headerTitle = isBusiness ? "Business Dashboard" : "Worker Dashboard";
  const headerSubtitle = `Welcome, ${user?.displayName ?? "there"}!`;

  const activePostingCount = useMemo(() => {
    if (!isBusiness) return 0;
    return shifts.filter((s) => s.status === "posted").length;
  }, [isBusiness, shifts]);

  const openShiftCount = useMemo(() => {
    if (!isWorker) return 0;
    return shifts.length;
  }, [isWorker, shifts]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={BLUE} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <View style={styles.card}>
          <Text style={styles.title}>{headerTitle}</Text>
          <Text style={styles.subtitle}>{headerSubtitle}</Text>

          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>
                {isBusiness ? "Active postings" : "Open shifts available"}
              </Text>
              <Text style={styles.kpiValue}>
                {isBusiness ? activePostingCount : openShiftCount}
              </Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>
                {isBusiness ? "Recent shifts" : "Recent payouts"}
              </Text>
              <Text style={styles.kpiValue}>
                {isBusiness
                  ? String(Math.min(shifts.length, 12))
                  : String(Math.min(payouts.length, 10))}
              </Text>
            </View>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {!profile?.role ? (
            <View style={styles.section}>
              <Text style={styles.body}>
                Your account type is not set yet. Finish setup to continue.
              </Text>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.replace("/(onboarding)/role")}
              >
                <Text style={styles.primaryButtonText}>Complete setup</Text>
              </Pressable>
            </View>
          ) : null}

          {isWorker ? (
            <View style={styles.section}>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/shifts")}
              >
                <Text style={styles.primaryButtonText}>Browse all shifts</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/calendar")}
              >
                <Text style={styles.secondaryButtonText}>Calendar</Text>
              </Pressable>

              {!connectStatus?.detailsSubmitted ? (
                <View style={styles.softCard}>
                  <Text style={styles.softTitle}>
                    {connectStatus?.hasAccount
                      ? "Complete your payment setup"
                      : "Receive payouts"}
                  </Text>
                  <Text style={styles.softText}>
                    {connectStatus?.hasAccount
                      ? "You started setup but did not finish. Complete it to receive payouts."
                      : "Set up your payment account to get paid for completed shifts."}
                  </Text>
                  <Pressable
                    style={({ pressed }) => [
                      styles.softButton,
                      pressed && { opacity: 0.95 },
                      connectLoading && { opacity: 0.6 },
                    ]}
                    onPress={handleSetUpPaymentAccount}
                    disabled={connectLoading}
                  >
                    <Text style={styles.softButtonText}>
                      {connectLoading
                        ? "Opening..."
                        : connectStatus?.hasAccount
                          ? "Complete setup"
                          : "Set up payment account"}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              <Text style={styles.sectionTitle}>Jobs available to take</Text>

              {shifts.length === 0 ? (
                <Text style={styles.empty}>No open shifts right now.</Text>
              ) : (
                shifts.slice(0, 12).map((shift) => {
                  const disabled =
                    actionShiftId === shift.id || appliedShiftIds.has(shift.id);

                  return (
                    <View key={shift.id} style={styles.itemCard}>
                      <View style={styles.itemTopRow}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {shift.title}
                        </Text>
                        <Text
                          style={styles.rate}
                        >{`€${shift.hourlyRate}/hr`}</Text>
                      </View>

                      <Text style={styles.meta} numberOfLines={1}>
                        {shift.businessName}
                      </Text>
                      <Text style={styles.meta} numberOfLines={1}>
                        {shift.location}
                      </Text>
                      <Text style={styles.meta}>
                        {formatDateTime(shift.startTime)}
                      </Text>

                      <Pressable
                        style={({ pressed }) => [
                          styles.applyButton,
                          pressed && !disabled && { opacity: 0.95 },
                          disabled && { opacity: 0.6 },
                        ]}
                        onPress={() => handleApplyForShift(shift.id)}
                        disabled={disabled}
                      >
                        <Text style={styles.applyButtonText}>
                          {actionShiftId === shift.id
                            ? "Applying..."
                            : appliedShiftIds.has(shift.id)
                              ? "Applied"
                              : "Apply for shift"}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })
              )}

              {payouts.length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>Recent earnings</Text>
                  {payouts.slice(0, 10).map((p) => (
                    <View key={p.id} style={styles.earnCard}>
                      <Text style={styles.earnTitle} numberOfLines={1}>
                        {p.shiftTitle || "Shift"}
                      </Text>
                      <View style={styles.earnRow}>
                        <Text style={styles.earnAmount}>
                          €{(p.amount / 100).toFixed(2)}
                        </Text>
                        <Text
                          style={
                            p.status === "paid" ? styles.paid : styles.pending
                          }
                        >
                          {p.status === "paid" ? "Paid" : "Pending"}
                        </Text>
                      </View>
                    </View>
                  ))}
                </>
              ) : null}
            </View>
          ) : null}

          {isBusiness ? (
            <View style={styles.section}>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/post-shift")}
              >
                <Text style={styles.primaryButtonText}>Post new shift</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/business-shifts")}
              >
                <Text style={styles.secondaryButtonText}>Your Shifts</Text>
              </Pressable>

              <Text style={styles.sectionTitle}>Your recent shifts</Text>

              {shifts.length === 0 ? (
                <Text style={styles.empty}>You have not posted shifts yet.</Text>
              ) : (
                shifts.slice(0, 12).map((shift) => (
                  <View key={shift.id} style={styles.itemCard}>
                    <View style={styles.itemTopRow}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {shift.title}
                      </Text>
                      <Text style={styles.chip}>
                        {statusLabel[shift.status] ?? shift.status}
                      </Text>
                    </View>

                    <Text style={styles.meta} numberOfLines={1}>
                      {shift.location}
                    </Text>
                    <Text style={styles.meta}>
                      {formatDateTime(shift.startTime)}
                      {shift.endTime
                        ? ` • ${formatDateTime(shift.endTime)}`
                        : ""}
                    </Text>
                    <Text style={styles.rate}>{`€${shift.hourlyRate}/hr`}</Text>
                  </View>
                ))
              )}
            </View>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && { opacity: 0.95 },
            ]}
            onPress={handleLogout}
          >
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  container: { flex: 1, backgroundColor: "#F6F8FC" },
  content: { padding: 20 },

  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F6F8FC",
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },

  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#0F172A",
  },
  subtitle: {
    marginTop: 6,
    color: "#475569",
    fontSize: 14,
  },

  kpiRow: {
    marginTop: 14,
    flexDirection: "row",
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
  },
  kpiLabel: {
    color: "#64748B",
    fontWeight: "800",
    fontSize: 12,
  },
  kpiValue: {
    marginTop: 6,
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },

  section: { marginTop: 16 },
  body: { color: "#475569", lineHeight: 20, marginBottom: 12 },
  error: { marginTop: 10, color: "#DC2626", fontWeight: "800" },

  primaryButton: {
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16 },

  secondaryButton: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryButtonText: { color: "#0F172A", fontWeight: "900", fontSize: 16 },

  softCard: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 16,
    padding: 14,
  },
  softTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  softText: { marginTop: 6, color: "#475569", lineHeight: 20 },
  softButton: {
    marginTop: 12,
    backgroundColor: "#0F172A",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  softButtonText: { color: "#FFFFFF", fontWeight: "900" },

  sectionTitle: {
    marginTop: 18,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  empty: { color: "#64748B", fontWeight: "700" },

  itemCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  itemTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "900",
    color: "#0F172A",
  },
  meta: { marginTop: 4, color: "#475569", fontWeight: "700" },
  rate: { marginTop: 8, color: "#0F172A", fontWeight: "900" },

  chip: {
    fontSize: 12,
    fontWeight: "900",
    color: BLUE,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  applyButton: {
    marginTop: 12,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  applyButtonText: { color: "#FFFFFF", fontWeight: "900" },

  earnCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  earnTitle: { fontWeight: "900", color: "#0F172A" },
  earnRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
  },
  earnAmount: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  paid: { fontWeight: "900", color: "#16A34A" },
  pending: { fontWeight: "900", color: "#F59E0B" },

  logoutButton: {
    marginTop: 18,
    backgroundColor: "#EF4444",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  logoutText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16 },
});