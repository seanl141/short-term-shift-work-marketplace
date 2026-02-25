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
import type {
  Shift,
  ShiftApplicationStatus,
  UserProfile,
} from "@shiftmarketplace/shared";
import { createApplication, getMyApplications } from "../../api/applications";
import {
  createConnectOnboardingLink,
  getConnectAccountStatus,
  type ConnectAccountStatus,
} from "../../api/connect";
import { getPayoutsForWorker, type PayoutItem } from "../../api/payouts";
import { getShifts } from "../../api/shifts";
import { auth } from "../../lib/firebase";
import {
  dismissConnectOnboardingBanner,
  getUserProfile,
} from "../../lib/profile";
import { SafeAreaView } from "react-native-safe-area-context";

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
  const [applicationStatusByShiftId, setApplicationStatusByShiftId] = useState<
    Record<string, ShiftApplicationStatus>
  >({});
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connectLoading, setConnectLoading] = useState(false);
  const [connectStatus, setConnectStatus] =
    useState<ConnectAccountStatus | null>(null);
  const [connectBannerDismissed, setConnectBannerDismissed] = useState(false);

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
        setConnectBannerDismissed(
          profileData?.connectOnboardingDismissed === true,
        );

        const role = profileData?.role;
        if (!role) {
          setShifts([]);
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
          const statusByShift: Record<string, ShiftApplicationStatus> = {};
          for (const a of myApps) {
            statusByShift[a.shiftId] = a.status;
          }
          setApplicationStatusByShiftId(statusByShift);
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

  const handleDismissConnectBanner = useCallback(async () => {
    if (!uid) return;

    setConnectBannerDismissed(true);
    try {
      await dismissConnectOnboardingBanner(uid);
    } catch {
      // If the update fails, the banner may reappear on next load.
    }
  }, [uid]);

  const handleConnectGoogleCalendar = useCallback(async () => {
    if (!uid) return;

    try {
      const url = `https://europe-west2-shiftmarketplace-7a085.cloudfunctions.net/googleAuthStart?uid=${encodeURIComponent(uid)}`;

      await WebBrowser.openBrowserAsync(url, { presentationStyle: 1 });

      // Reload dashboard after returning
      await loadDashboard(true);
    } catch (err) {
      Alert.alert("Error", "Unable to connect Google Calendar.");
    }
  }, [uid, loadDashboard]);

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
      setApplicationStatusByShiftId((prev) => ({
        ...prev,
        [shiftId]: "pending",
      }));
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

  const googleCalendarConnected = profile?.googleCalendar?.connected === true;

  const shouldShowConnectCompleteBanner =
    isWorker && !!connectStatus?.detailsSubmitted && !connectBannerDismissed;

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
    <SafeAreaView style={{ flex: 1 }}>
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
            Welcome, {user?.displayName ?? "there"}!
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
                  <Text style={styles.primaryButtonText}>
                    Browse all shifts
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.secondaryButton}
                  onPress={() => router.push("/(app)/calendar")}
                >
                  <Text style={styles.secondaryButtonText}>Calendar</Text>
                </Pressable>
              </View>

              {!connectStatus?.detailsSubmitted ? (
                <View style={styles.paymentAccountCard}>
                  {connectStatus?.hasAccount ? (
                    <>
                      <Text style={styles.paymentAccountTitle}>
                        Complete your payment setup
                      </Text>
                      <Text style={styles.paymentAccountSub}>
                        You started setup but did not finish. Complete it to
                        receive payouts.
                      </Text>
                      <Pressable
                        style={[
                          styles.connectButton,
                          connectLoading && styles.connectButtonDisabled,
                        ]}
                        onPress={handleSetUpPaymentAccount}
                        disabled={connectLoading}
                      >
                        <Text style={styles.connectButtonText}>
                          {connectLoading ? "Opening..." : "Complete setup"}
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Text style={styles.paymentAccountTitle}>
                        Receive payouts
                      </Text>
                      <Text style={styles.paymentAccountSub}>
                        Set up your payment account to get paid for completed
                        shifts.
                      </Text>
                      <Pressable
                        style={[
                          styles.connectButton,
                          connectLoading && styles.connectButtonDisabled,
                        ]}
                        onPress={handleSetUpPaymentAccount}
                        disabled={connectLoading}
                      >
                        <Text style={styles.connectButtonText}>
                          {connectLoading
                            ? "Opening..."
                            : "Set up payment account"}
                        </Text>
                      </Pressable>
                    </>
                  )}
                </View>
              ) : null}

              {shouldShowConnectCompleteBanner ? (
                <View style={styles.paymentAccountCard}>
                  <Text style={styles.paymentAccountTitle}>
                    Payment account connected
                  </Text>
                  <Text style={styles.paymentAccountSub}>
                    Your payment account is set up. You can now receive payouts
                    for completed shifts.
                  </Text>
                  <Pressable
                    style={styles.dismissButton}
                    onPress={handleDismissConnectBanner}
                  >
                    <Text style={styles.dismissButtonText}>Dismiss</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.paymentAccountCard}>
                <Text style={styles.paymentAccountTitle}>
                  Sync with Google Calendar
                </Text>

                {googleCalendarConnected ? (
                  <>
                    <Text style={styles.paymentAccountSub}>
                      ✅ Google Calendar connected. Accepted shifts will be
                      added automatically.
                    </Text>

                    <View style={styles.connectedPill}>
                      <Text style={styles.connectedPillText}>
                        Google Calendar Connected
                      </Text>
                    </View>

                    {/* Optional: allow re-connect */}
                    <Pressable
                      style={[
                        styles.connectButton,
                        styles.connectButtonOutline,
                      ]}
                      onPress={handleConnectGoogleCalendar}
                    >
                      <Text
                        style={[
                          styles.connectButtonText,
                          styles.connectButtonOutlineText,
                        ]}
                      >
                        Reconnect
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={styles.paymentAccountSub}>
                      Automatically add accepted shifts to your Google Calendar.
                    </Text>

                    <Pressable
                      style={styles.connectButton}
                      onPress={handleConnectGoogleCalendar}
                    >
                      <Text style={styles.connectButtonText}>
                        Connect Google Calendar
                      </Text>
                    </Pressable>
                  </>
                )}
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
                    <Text style={styles.shiftRate}>
                      EUR {shift.hourlyRate}/hr
                    </Text>
                    <Pressable
                      style={[
                        styles.acceptButton,
                        (actionShiftId === shift.id ||
                          applicationStatusByShiftId[shift.id] != null) &&
                          styles.acceptButtonDisabled,
                        applicationStatusByShiftId[shift.id] === "rejected" &&
                          styles.acceptButtonRejected,
                      ]}
                      onPress={() => handleApplyForShift(shift.id)}
                      disabled={
                        actionShiftId === shift.id ||
                        applicationStatusByShiftId[shift.id] != null
                      }
                    >
                      <Text style={styles.acceptButtonText}>
                        {actionShiftId === shift.id
                          ? "Applying..."
                          : applicationStatusByShiftId[shift.id] === "rejected"
                            ? "Rejected"
                            : applicationStatusByShiftId[shift.id] === "pending"
                              ? "Applied"
                              : applicationStatusByShiftId[shift.id] ===
                                  "accepted"
                                ? "Accepted"
                                : "Apply for shift"}
                      </Text>
                    </Pressable>
                  </View>
                ))
              )}

              {payouts.length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>Recent earnings</Text>
                  {payouts.slice(0, 10).map((p) => (
                    <View key={p.id} style={styles.earningsCard}>
                      <Text style={styles.earningsTitle}>
                        {p.shiftTitle || "Shift"}
                      </Text>
                      <View style={styles.earningsRow}>
                        <Text style={styles.earningsAmount}>
                          €{(p.amount / 100).toFixed(2)}
                        </Text>
                        <Text
                          style={
                            p.status === "paid"
                              ? styles.earningsPaid
                              : styles.earningsPending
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
                      Start – End: {formatDateTime(shift.startTime)} –{" "}
                      {formatDateTime(shift.endTime)}
                    </Text>
                    <Text style={styles.shiftRate}>
                      EUR {shift.hourlyRate}/hr
                    </Text>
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
    </SafeAreaView>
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
  paymentAccountCard: {
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
  },
  paymentAccountTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1d1c1a",
  },
  paymentAccountSub: {
    marginTop: 6,
    fontSize: 14,
    color: "#5b554f",
    lineHeight: 20,
  },
  connectButton: {
    marginTop: 12,
    backgroundColor: "#0f766e",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  connectButtonDisabled: {
    opacity: 0.6,
  },
  connectButtonText: {
    color: "#fff",
    fontWeight: "600",
  },
  dismissButton: {
    marginTop: 12,
    backgroundColor: "#0f766e",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  dismissButtonText: {
    color: "#ffffff",
    fontWeight: "600",
    fontSize: 14,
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
  acceptButtonRejected: {
    backgroundColor: "#991b1b",
  },
  acceptButtonText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  earningsCard: {
    borderWidth: 1,
    borderColor: "#ece6df",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: "#f0fdf4",
  },
  earningsTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1d1c1a",
  },
  earningsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
  },
  earningsAmount: {
    fontSize: 17,
    fontWeight: "700",
    color: "#0f766e",
  },
  earningsPaid: {
    fontSize: 13,
    fontWeight: "600",
    color: "#15803d",
  },
  earningsPending: {
    fontSize: 13,
    fontWeight: "600",
    color: "#b45309",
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
  connectedPill: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#dcfce7",
    borderWidth: 1,
    borderColor: "#86efac",
    alignItems: "center",
  },
  connectedPillText: {
    color: "#166534",
    fontWeight: "700",
  },

  connectButtonOutline: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#0f766e",
  },
  connectButtonOutlineText: {
    color: "#0f766e",
  },
});
