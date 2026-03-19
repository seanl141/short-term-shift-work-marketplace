import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useStripe } from "@stripe/stripe-react-native";
import type {
  Shift,
  ShiftApplication,
  ShiftRating,
  UserProfile,
} from "@shiftmarketplace/shared";
import {
  acceptApplication,
  getApplicationsForBusiness,
  rejectApplication,
} from "../../../api/applications";
import {
  rateWorkerForShift,
  getRatingsForShifts,
  getWorkerRatingsForWorker,
} from "../../../api/ratings";
import {
  completeShift,
  getShiftPaymentClientSecret,
  getShifts,
} from "../../../api/shifts";
import { auth } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { chatIdForShift } from "../../../lib/chat";
import { useChatUnread } from "../../../lib/useChatUnread";

const BLUE = "#1D4ED8";

const statusLabel: Record<string, string> = {
  posted: "Open",
  accepted: "Filled",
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
  if (
    e.details &&
    typeof e.details === "object" &&
    e.details !== null &&
    "message" in e.details
  ) {
    return String((e.details as { message: string }).message);
  }
  if (e.message && e.message !== "INTERNAL" && e.message !== "internal")
    return e.message;
  return fallback;
}

type FilterTab = "all" | "open" | "in_progress" | "completed";

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
];

export default function BusinessShiftsScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const { unreadChatIds } = useChatUnread(uid);

  const hasUnreadForShiftChat = useCallback(
    (shiftId: string, otherUid: string) => {
      if (!uid || !shiftId || !otherUid) return false;
      try {
        return unreadChatIds.has(chatIdForShift(shiftId, uid, otherUid));
      } catch {
        return false;
      }
    },
    [uid, unreadChatIds],
  );

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [applications, setApplications] = useState<ShiftApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionApplicationId, setActionApplicationId] = useState<string | null>(
    null,
  );
  const [completingShiftId, setCompletingShiftId] = useState<string | null>(
    null,
  );
  const [authorizingShiftId, setAuthorizingShiftId] = useState<string | null>(
    null,
  );
  const [ratingsByShiftId, setRatingsByShiftId] = useState<
    Record<string, ShiftRating>
  >({});
  const [ratingModalShift, setRatingModalShift] = useState<Shift | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");
  const [workerProfileModalApp, setWorkerProfileModalApp] =
    useState<ShiftApplication | null>(null);
  const [workerProfileLoading, setWorkerProfileLoading] = useState(false);
  const [workerProfileError, setWorkerProfileError] = useState<string | null>(
    null,
  );
  const [workerProfilesById, setWorkerProfilesById] = useState<
    Record<string, UserProfile | null>
  >({});
  const [workerRatingsById, setWorkerRatingsById] = useState<
    Record<string, ShiftRating[] | null>
  >({});
  const [workerRatingsLoading, setWorkerRatingsLoading] = useState(false);
  const [workerRatingsError, setWorkerRatingsError] = useState<string | null>(
    null,
  );

  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (!uid) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (showSpinner) setLoading(true);

      try {
        const [profileData, allShifts, apps] = await Promise.all([
          getUserProfile(uid),
          getShifts({ limit: 200 }),
          getApplicationsForBusiness(),
        ]);
        const myShifts = allShifts.filter((s) => s.businessId === uid);
        setProfile(profileData);
        setShifts(myShifts);
        setApplications(apps);
        const completedIds = myShifts
          .filter((s) => s.status === "completed")
          .map((s) => s.id);
        if (completedIds.length > 0) {
          try {
            const ratings = await getRatingsForShifts(completedIds);
            const byShift: Record<string, ShiftRating> = {};
            for (const r of ratings) byShift[r.shiftId] = r;
            setRatingsByShiftId(byShift);
          } catch {
            setRatingsByShiftId((prev) => prev);
          }
        } else {
          setRatingsByShiftId({});
        }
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

  const applicationsByShiftId = useMemo(() => {
    const map: Record<string, ShiftApplication[]> = {};
    for (const app of applications) {
      if (!map[app.shiftId]) map[app.shiftId] = [];
      map[app.shiftId].push(app);
    }
    return map;
  }, [applications]);

  const openShifts = useMemo(
    () => shifts.filter((s) => s.status === "posted"),
    [shifts],
  );

  const inProgressShifts = useMemo(
    () =>
      shifts.filter(
        (s) => s.status === "accepted" || s.status === "in_progress",
      ),
    [shifts],
  );

  const completedShifts = useMemo(
    () =>
      shifts
        .filter((s) => s.status === "completed")
        .sort(
          (a, b) =>
            new Date(b.acceptedAt ?? b.createdAt).getTime() -
            new Date(a.acceptedAt ?? a.createdAt).getTime(),
        ),
    [shifts],
  );

  const filteredOpen = useMemo(() => openShifts, [openShifts]);
  const filteredInProgress = useMemo(
    () => inProgressShifts,
    [inProgressShifts],
  );
  const filteredCompleted = useMemo(() => completedShifts, [completedShifts]);

  const kpiActive = useMemo(() => openShifts.length, [openShifts]);
  const kpiInProgress = useMemo(
    () => inProgressShifts.length,
    [inProgressShifts],
  );
  const kpiCompleted = useMemo(() => completedShifts.length, [completedShifts]);

  const showOpen = activeFilter === "all" || activeFilter === "open";
  const showInProgress =
    activeFilter === "all" || activeFilter === "in_progress";
  const showCompleted = activeFilter === "all" || activeFilter === "completed";

  const handleAccept = useCallback(
    async (applicationId: string) => {
      setActionApplicationId(applicationId);
      try {
        const data = await acceptApplication({ applicationId });

        if (data.clientSecret) {
          const init = await initPaymentSheet({
            paymentIntentClientSecret: data.clientSecret,
            merchantDisplayName: "Shift Marketplace",
          });

          if (init.error) {
            Alert.alert(
              "Payment setup failed",
              init.error.message ?? "Please try again.",
            );
            return;
          }

          const present = await presentPaymentSheet();
          if (present.error) {
            Alert.alert(
              "Payment not completed",
              present.error.message ?? "Payment was cancelled or failed.",
            );
            return;
          }

          Alert.alert(
            "Payment authorized",
            `€${(data.amountCents / 100).toFixed(
              2,
            )} will be captured when you mark the shift as completed.`,
          );
        } else {
          Alert.alert(
            "Accepted",
            "You have accepted this worker for the shift.",
          );
        }

        await load(false);
      } catch (err: unknown) {
        Alert.alert("Error", getCallableErrorMessage(err, "Failed to accept."));
      } finally {
        setActionApplicationId(null);
      }
    },
    [initPaymentSheet, presentPaymentSheet, load],
  );

  const handleReject = useCallback(
    async (applicationId: string) => {
      setActionApplicationId(applicationId);
      try {
        await rejectApplication({ applicationId });
        Alert.alert("Rejected", "Application rejected.");
        await load(false);
      } catch (err: unknown) {
        Alert.alert("Error", getCallableErrorMessage(err, "Failed to reject."));
      } finally {
        setActionApplicationId(null);
      }
    },
    [load],
  );

  const handleCompleteShift = useCallback(
    async (shiftId: string) => {
      setCompletingShiftId(shiftId);
      try {
        const result = await completeShift({ shiftId });
        const message =
          result?.message ??
          "Payment has been captured and the worker payout has been recorded.";
        Alert.alert("Shift completed", message);
        await load(false);
      } catch (err: unknown) {
        const msg = getCallableErrorMessage(
          err,
          "Shift completed but payout is processing (may take a short while).",
        );
        Alert.alert("Error", msg);
      } finally {
        setCompletingShiftId(null);
      }
    },
    [load],
  );

  const handleAuthorizePayment = useCallback(
    async (shiftId: string) => {
      setAuthorizingShiftId(shiftId);
      try {
        const payment = await getShiftPaymentClientSecret({ shiftId });
        if (payment.status === "requires_capture") {
          Alert.alert(
            "Payment already authorized",
            "This shift payment is already authorized and ready to capture.",
          );
          return;
        }

        if (!payment.clientSecret) {
          Alert.alert(
            "Unable to authorize",
            `PaymentIntent is in status "${payment.status}" and has no client secret.`,
          );
          return;
        }

        const init = await initPaymentSheet({
          paymentIntentClientSecret: payment.clientSecret,
          merchantDisplayName: "Shift Marketplace",
        });

        if (init.error) {
          Alert.alert(
            "Payment setup failed",
            init.error.message ?? "Please try again.",
          );
          return;
        }

        const present = await presentPaymentSheet();
        if (present.error) {
          Alert.alert(
            "Payment not completed",
            present.error.message ?? "Payment was cancelled or failed.",
          );
          return;
        }

        Alert.alert(
          "Payment authorized",
          "Payment is authorized and can be captured when the shift is completed.",
        );
      } catch (err: unknown) {
        Alert.alert(
          "Error",
          getCallableErrorMessage(err, "Unable to authorize payment."),
        );
      } finally {
        setAuthorizingShiftId(null);
      }
    },
    [initPaymentSheet, presentPaymentSheet],
  );

  const openWorkerProfile = useCallback(
    async (application: ShiftApplication) => {
      setWorkerProfileModalApp(application);
      setWorkerProfileError(null);
      setWorkerRatingsError(null);

      const workerId = application.workerId;
      const hasProfile = workerProfilesById[workerId] !== undefined;
      const hasRatings = workerRatingsById[workerId] !== undefined;

      if (hasProfile && hasRatings) {
        return;
      }

      setWorkerProfileLoading(true);
      setWorkerRatingsLoading(true);
      try {
        if (!hasProfile) {
          const profileData = await getUserProfile(workerId);
          setWorkerProfilesById((prev) => ({
            ...prev,
            [workerId]: profileData,
          }));
        }

        if (!hasRatings) {
          const ratings = await getWorkerRatingsForWorker(workerId);
          setWorkerRatingsById((prev) => ({
            ...prev,
            [workerId]: ratings,
          }));
        }
      } catch (err: unknown) {
        if (!hasProfile) {
          setWorkerProfileError(
            getCallableErrorMessage(err, "Unable to load the worker profile."),
          );
        }
        if (!hasRatings) {
          setWorkerRatingsError(
            getCallableErrorMessage(err, "Unable to load worker reviews."),
          );
        }
      } finally {
        setWorkerProfileLoading(false);
        setWorkerRatingsLoading(false);
      }
    },
    [workerProfilesById, workerRatingsById],
  );

  const closeWorkerProfile = useCallback(() => {
    setWorkerProfileModalApp(null);
    setWorkerProfileError(null);
    setWorkerProfileLoading(false);
  }, []);

  const openRateModal = useCallback((shift: Shift) => {
    setRatingModalShift(shift);
    setRatingStars(5);
    setRatingComment("");
  }, []);

  const closeRateModal = useCallback(() => {
    setRatingModalShift(null);
    setRatingComment("");
  }, []);

  const handleSubmitRating = useCallback(async () => {
    if (!ratingModalShift) return;
    setSubmittingRating(true);
    try {
      await rateWorkerForShift({
        shiftId: ratingModalShift.id,
        rating: ratingStars,
        comment: ratingComment.trim() || undefined,
      });
      Alert.alert("Thanks", "Your rating has been submitted.");
      closeRateModal();
      await load(false);
    } catch (err: unknown) {
      const msg = getCallableErrorMessage(err, "Failed to submit rating.");
      Alert.alert("Error", msg);
    } finally {
      setSubmittingRating(false);
    }
  }, [ratingModalShift, ratingStars, ratingComment, closeRateModal, load]);

  if (profile?.role !== "business") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.errorText}>
            Only business accounts can view this page.
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace("/(app)/home")}
          >
            <Text style={styles.primaryButtonText}>Back to dashboard</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BLUE} />
          <Text style={styles.loadingText}>Loading shifts…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const renderShiftMeta = (shift: Shift) => (
    <>
      <Text style={styles.meta} numberOfLines={1}>
        <Ionicons name="location-outline" size={13} color="#64748B" />{" "}
        {shift.location}
      </Text>
      <Text style={styles.meta}>
        <Ionicons name="time-outline" size={13} color="#64748B" />{" "}
        {formatDateTime(shift.startTime)}
        {shift.endTime ? ` – ${formatDateTime(shift.endTime)}` : ""}
      </Text>
      <Text style={styles.rate}>{`€${shift.hourlyRate}/hr`}</Text>
    </>
  );

  const renderStatusChip = (status: string) => {
    const label = statusLabel[status] ?? status;
    const isCompleted = status === "completed";
    const isOpen = status === "posted";
    const isInProgress = status === "accepted" || status === "in_progress";

    return (
      <View
        style={[
          styles.chip,
          isOpen && styles.chipOpen,
          isInProgress && styles.chipProgress,
          isCompleted && styles.chipCompleted,
        ]}
      >
        <Text
          style={[
            styles.chipText,
            isOpen && styles.chipTextOpen,
            isInProgress && styles.chipTextProgress,
            isCompleted && styles.chipTextCompleted,
          ]}
        >
          {label}
        </Text>
      </View>
    );
  };

  const selectedWorkerProfile = workerProfileModalApp
    ? workerProfilesById[workerProfileModalApp.workerId] ?? null
    : null;
  const selectedWorkerRatings =
    workerProfileModalApp &&
    workerRatingsById[workerProfileModalApp.workerId] !== undefined
      ? workerRatingsById[workerProfileModalApp.workerId] ?? []
      : [];

  const workerRatingStats =
    selectedWorkerRatings.length > 0
      ? (() => {
          const total = selectedWorkerRatings.reduce(
            (sum, r) => sum + (r.rating ?? 0),
            0,
          );
          const avg = total / selectedWorkerRatings.length;
          if (!Number.isFinite(avg)) return null;
          return {
            average: avg,
            count: selectedWorkerRatings.length,
          };
        })()
      : null;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.title}>Your Shifts</Text>
          <Text style={styles.subtitle}>
            Review applications and manage shifts
          </Text>
        </View>

        <Pressable
          onPress={() => router.push("/(app)/post-shift")}
          style={({ pressed }) => [
            styles.smallCta,
            pressed && { opacity: 0.9 },
          ]}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.smallCtaText}>Post</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* KPI cards */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Open shifts</Text>
            <Text style={styles.kpiValue}>{kpiActive}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>In progress</Text>
            <Text style={styles.kpiValue}>{kpiInProgress}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Completed</Text>
            <Text style={styles.kpiValue}>{kpiCompleted}</Text>
          </View>
        </View>

        {/* Filter tabs */}
        <View style={styles.tabRow}>
          {FILTER_TABS.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setActiveFilter(t.key)}
              style={({ pressed }) => [
                styles.tab,
                activeFilter === t.key && styles.tabActive,
                pressed && { opacity: 0.95 },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  activeFilter === t.key && styles.tabTextActive,
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* OPEN */}
        {showOpen ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Open shifts</Text>
              <Text style={styles.sectionCount}>{filteredOpen.length}</Text>
            </View>

            {filteredOpen.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No open shifts</Text>
                <Text style={styles.emptyText}>
                  Post a new shift to start receiving applications.
                </Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() => router.push("/(app)/post-shift")}
                >
                  <Text style={styles.primaryButtonText}>Post new shift</Text>
                </Pressable>
              </View>
            ) : (
              filteredOpen.map((shift) => {
                const shiftApps = (
                  applicationsByShiftId[shift.id] ?? []
                ).filter((a) => a.status === "pending");

                return (
                  <View key={shift.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {shift.title}
                        </Text>
                        {renderShiftMeta(shift)}
                      </View>
                      {renderStatusChip(shift.status)}
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.appsHeader}>
                      <Text style={styles.appsTitle}>Applications</Text>
                      <Text style={styles.appsCount}>{shiftApps.length}</Text>
                    </View>

                    {shiftApps.length === 0 ? (
                      <Text style={styles.noApps}>
                        No pending applications yet.
                      </Text>
                    ) : (
                      shiftApps.map((app) => {
                        const busy = actionApplicationId === app.id;
                        return (
                          <View key={app.id} style={styles.appCard}>
                            <View style={styles.appTop}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.appName} numberOfLines={1}>
                                  {app.workerName}
                                </Text>
                                {app.experienceSummary ? (
                                  <Text
                                    style={styles.appLine}
                                    numberOfLines={2}
                                  >
                                    {app.experienceSummary}
                                  </Text>
                                ) : null}
                                {app.skills?.length ? (
                                  <Text
                                    style={styles.appSkills}
                                    numberOfLines={2}
                                  >
                                    {app.skills.join(", ")}
                                  </Text>
                                ) : null}
                              </View>
                            </View>

                            <View style={styles.appActions}>
                              <Pressable
                                style={({ pressed }) => [
                                  styles.profileOverviewBtn,
                                  pressed && { opacity: 0.95 },
                                ]}
                                onPress={() => void openWorkerProfile(app)}
                              >
                                <Ionicons
                                  name="person-circle-outline"
                                  size={16}
                                  color="#0F172A"
                                />
                                <Text style={styles.profileOverviewBtnText}>
                                  View profile
                                </Text>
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
                                      otherUid: app.workerId,
                                      shiftId: shift.id,
                                      shiftTitle: shift.title,
                                    },
                                  })
                                }
                                accessibilityRole="button"
                                accessibilityLabel="Message worker"
                              >
                                <View style={styles.iconWithBadgeOnCard}>
                                  <Ionicons
                                    name="chatbubble-ellipses-outline"
                                    size={18}
                                    color="#0F172A"
                                  />
                                  {hasUnreadForShiftChat(shift.id, app.workerId) ? (
                                    <View style={styles.unreadDotOnCard} />
                                  ) : null}
                                </View>
                              </Pressable>
                            </View>

                            <View style={styles.appActions}>
                              <Pressable
                                style={({ pressed }) => [
                                  styles.acceptBtn,
                                  pressed && !busy && { opacity: 0.95 },
                                  busy && { opacity: 0.6 },
                                ]}
                                onPress={() => handleAccept(app.id)}
                                disabled={busy}
                              >
                                <Text style={styles.acceptBtnText}>
                                  {busy ? "Working…" : "Accept"}
                                </Text>
                              </Pressable>

                              <Pressable
                                style={({ pressed }) => [
                                  styles.rejectBtn,
                                  pressed && !busy && { opacity: 0.95 },
                                  busy && { opacity: 0.6 },
                                ]}
                                onPress={() => handleReject(app.id)}
                                disabled={busy}
                              >
                                <Text style={styles.rejectBtnText}>Reject</Text>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {/* IN PROGRESS */}
        {showInProgress ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>In progress</Text>
              <Text style={styles.sectionCount}>
                {filteredInProgress.length}
              </Text>
            </View>

            {filteredInProgress.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Nothing in progress</Text>
                <Text style={styles.emptyText}>
                  Accept a worker from an open shift to begin.
                </Text>
              </View>
            ) : (
              filteredInProgress.map((shift) => (
                <View key={shift.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {shift.title}
                      </Text>
                      {renderShiftMeta(shift)}
                    </View>
                    {renderStatusChip(shift.status)}
                  </View>

                  {shift.assignedWorkerName ? (
                    <View style={styles.workerRowFull}>
                      <Text style={styles.workerLine} numberOfLines={1}>
                        <Ionicons
                          name="person-outline"
                          size={13}
                          color="#0F172A"
                        />{" "}
                        {shift.assignedWorkerName}
                      </Text>
                      {shift.assignedWorkerId ? (
                        <Pressable
                          style={({ pressed }) => [
                            styles.messageIconButtonSm,
                            pressed && { opacity: 0.95 },
                          ]}
                          onPress={() =>
                            router.push({
                              pathname: "/(app)/messages/new",
                              params: {
                                otherUid: shift.assignedWorkerId as string,
                                shiftId: shift.id,
                                shiftTitle: shift.title,
                              },
                            })
                          }
                          accessibilityRole="button"
                          accessibilityLabel="Message assigned worker"
                        >
                              <View style={styles.iconWithBadgeOnCard}>
                                <Ionicons
                                  name="chatbubble-ellipses-outline"
                                  size={16}
                                  color="#0F172A"
                                />
                                {hasUnreadForShiftChat(
                                  shift.id,
                                  shift.assignedWorkerId as string,
                                ) ? (
                                  <View style={styles.unreadDotOnCard} />
                                ) : null}
                              </View>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  {shift.paymentIntentId ? (
                    <>
                      <Pressable
                        style={({ pressed }) => [
                          styles.authorizeBtn,
                          pressed &&
                            authorizingShiftId !== shift.id && { opacity: 0.95 },
                          authorizingShiftId === shift.id && { opacity: 0.6 },
                        ]}
                        onPress={() => handleAuthorizePayment(shift.id)}
                        disabled={authorizingShiftId === shift.id}
                      >
                        <Text style={styles.authorizeBtnText}>
                          {authorizingShiftId === shift.id
                            ? "Authorizing…"
                            : "Authorize payment"}
                        </Text>
                      </Pressable>
                      <Pressable
                        style={({ pressed }) => [
                          styles.completeBtn,
                          pressed &&
                            completingShiftId !== shift.id && { opacity: 0.95 },
                          completingShiftId === shift.id && { opacity: 0.6 },
                        ]}
                        onPress={() => handleCompleteShift(shift.id)}
                        disabled={completingShiftId === shift.id}
                      >
                        <Text style={styles.completeBtnText}>
                          {completingShiftId === shift.id
                            ? "Completing…"
                            : "Mark as completed"}
                        </Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* COMPLETED */}
        {showCompleted ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Completed</Text>
              <Text style={styles.sectionCount}>
                {filteredCompleted.length}
              </Text>
            </View>

            {filteredCompleted.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No completed shifts</Text>
                <Text style={styles.emptyText}>
                  Completed shifts will appear here once you mark them as done.
                </Text>
              </View>
            ) : (
              filteredCompleted.map((shift) => {
                const existingRating = ratingsByShiftId[shift.id];
                return (
                  <View key={shift.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {shift.title}
                        </Text>
                        {renderShiftMeta(shift)}
                      </View>
                      {renderStatusChip(shift.status)}
                    </View>

                    {shift.assignedWorkerName ? (
                      <View style={styles.workerRowFull}>
                        <Text style={styles.workerLine} numberOfLines={1}>
                          <Ionicons
                            name="person-outline"
                            size={13}
                            color="#0F172A"
                          />{" "}
                          {shift.assignedWorkerName}
                        </Text>
                        {shift.assignedWorkerId ? (
                          <Pressable
                            style={({ pressed }) => [
                              styles.messageIconButtonSm,
                              pressed && { opacity: 0.95 },
                            ]}
                            onPress={() =>
                              router.push({
                                pathname: "/(app)/messages/new",
                                params: {
                                  otherUid: shift.assignedWorkerId as string,
                                  shiftId: shift.id,
                                  shiftTitle: shift.title,
                                },
                              })
                            }
                            accessibilityRole="button"
                            accessibilityLabel="Message assigned worker"
                          >
                            <View style={styles.iconWithBadgeOnCard}>
                              <Ionicons
                                name="chatbubble-ellipses-outline"
                                size={16}
                                color="#0F172A"
                              />
                              {hasUnreadForShiftChat(
                                shift.id,
                                shift.assignedWorkerId as string,
                              ) ? (
                                <View style={styles.unreadDotOnCard} />
                              ) : null}
                            </View>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}

                    <View style={styles.divider} />

                    {existingRating ? (
                      <View style={styles.ratedRow}>
                        <View style={styles.ratedStarsRow}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Ionicons
                              key={n}
                              name={
                                existingRating.rating >= n
                                  ? "star"
                                  : "star-outline"
                              }
                              size={16}
                              color={
                                existingRating.rating >= n ? BLUE : "#CBD5E1"
                              }
                            />
                          ))}
                        </View>
                        <Text style={styles.ratedText}>
                          {existingRating.rating}/5
                        </Text>
                        {existingRating.comment ? (
                          <Text style={styles.ratedComment} numberOfLines={2}>
                            {`"${existingRating.comment}"`}
                          </Text>
                        ) : null}
                      </View>
                    ) : (
                      <Pressable
                        style={({ pressed }) => [
                          styles.rateBtn,
                          pressed && { opacity: 0.95 },
                        ]}
                        onPress={() => openRateModal(shift)}
                      >
                        <Ionicons name="star-outline" size={16} color={BLUE} />
                        <Text style={styles.rateBtnText}>Rate worker</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        <View style={{ height: 20 }} />
      </ScrollView>

      <Modal
        visible={ratingModalShift !== null}
        transparent
        animationType="fade"
        onRequestClose={closeRateModal}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeRateModal}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.ratingModal}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.ratingModalTitle}>Rate worker</Text>
            {ratingModalShift ? (
              <Text style={styles.ratingModalSub}>
                {ratingModalShift.assignedWorkerName ?? "Worker"} ·{" "}
                {ratingModalShift.title}
              </Text>
            ) : null}
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  key={n}
                  onPress={() => setRatingStars(n)}
                  style={styles.starBtn}
                  accessibilityLabel={`${n} star${n > 1 ? "s" : ""}`}
                >
                  <Ionicons
                    name={ratingStars >= n ? "star" : "star-outline"}
                    size={36}
                    color={ratingStars >= n ? BLUE : "#CBD5E1"}
                  />
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.ratingCommentInput}
              placeholder="Optional comment (e.g. punctual, great work)"
              placeholderTextColor="#9ca3af"
              value={ratingComment}
              onChangeText={setRatingComment}
              multiline
              maxLength={500}
            />
            <View style={styles.ratingModalActions}>
              <Pressable
                style={[
                  styles.rateSubmitBtn,
                  submittingRating && styles.btnDisabled,
                ]}
                onPress={handleSubmitRating}
                disabled={submittingRating}
              >
                <Text style={styles.rateSubmitBtnText}>
                  {submittingRating ? "Submitting..." : "Submit rating"}
                </Text>
              </Pressable>
              <Pressable style={styles.rateCancelBtn} onPress={closeRateModal}>
                <Text style={styles.rateCancelBtnText}>Cancel</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={workerProfileModalApp !== null}
        transparent
        animationType="fade"
        onRequestClose={closeWorkerProfile}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeWorkerProfile}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.profileModal}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.profileModalHeader}>
              <View style={styles.profileAvatar}>
                <Ionicons name="person-outline" size={24} color="#0F172A" />
              </View>
              <View style={styles.profileModalHeaderText}>
                <Text style={styles.profileModalTitle}>
                  {workerProfileModalApp?.workerName ?? "Worker Profile"}
                </Text>
                <Text style={styles.profileModalSub}>
                  Applicant overview for business review
                </Text>
              </View>
            </View>

            {workerProfileLoading ? (
              <View style={styles.profileLoadingState}>
                <ActivityIndicator size="small" color={BLUE} />
                <Text style={styles.profileLoadingText}>Loading profile...</Text>
              </View>
            ) : null}

            {workerProfileError ? (
              <Text style={styles.profileError}>{workerProfileError}</Text>
            ) : null}

            <View style={styles.profileSection}>
              <Text style={styles.profileSectionTitle}>Contact</Text>
              <Text style={styles.profileField}>
                Name:{" "}
                {selectedWorkerProfile?.fullName ??
                  workerProfileModalApp?.workerName ??
                  "Not provided"}
              </Text>
              <Text style={styles.profileField}>
                Email: {selectedWorkerProfile?.email ?? "Not provided"}
              </Text>
              <Text style={styles.profileField}>
                Phone: {selectedWorkerProfile?.phone ?? "Not provided"}
              </Text>
            </View>

            <View style={styles.profileSection}>
              <Text style={styles.profileSectionTitle}>Experience</Text>
              <Text style={styles.profileBody}>
                {selectedWorkerProfile?.experienceSummary ??
                  workerProfileModalApp?.experienceSummary ??
                  "No experience summary provided."}
              </Text>
            </View>

            <View style={styles.profileSection}>
              <Text style={styles.profileSectionTitle}>Skills</Text>
              {(
                selectedWorkerProfile?.skills ??
                workerProfileModalApp?.skills ??
                []
              ).length > 0 ? (
                <View style={styles.skillsWrap}>
                  {(
                    selectedWorkerProfile?.skills ??
                    workerProfileModalApp?.skills ??
                    []
                  ).map((skill) => (
                    <View key={skill} style={styles.skillPill}>
                      <Text style={styles.skillPillText}>{skill}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.profileBody}>No skills listed.</Text>
              )}
            </View>

            <View style={styles.profileSection}>
              <Text style={styles.profileSectionTitle}>Reviews</Text>

              {workerRatingsLoading ? (
                <View style={styles.profileLoadingState}>
                  <ActivityIndicator size="small" color={BLUE} />
                  <Text style={styles.profileLoadingText}>
                    Loading reviews...
                  </Text>
                </View>
              ) : workerRatingsError ? (
                <Text style={styles.profileError}>{workerRatingsError}</Text>
              ) : workerRatingStats ? (
                <>
                  <Text style={styles.profileBody}>
                    {workerRatingStats.average.toFixed(1)} / 5 ·{" "}
                    {workerRatingStats.count} review
                    {workerRatingStats.count > 1 ? "s" : ""}
                  </Text>
                  <View style={styles.reviewsCard}>
                  <FlatList
                    data={selectedWorkerRatings}
                    keyExtractor={(item) => item.id}
                    style={styles.reviewsList}
                    contentContainerStyle={styles.reviewsListContent}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator
                    initialNumToRender={6}
                    windowSize={5}
                    renderItem={({ item }) => (
                      <View style={styles.reviewRow}>
                        <View style={styles.reviewStarsRow}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Ionicons
                              key={n}
                              name={item.rating >= n ? "star" : "star-outline"}
                              size={14}
                              color={BLUE}
                            />
                          ))}
                          <Text style={styles.reviewScoreText}>
                            {item.rating}/5
                          </Text>
                        </View>
                        {item.comment ? (
                          <Text style={styles.reviewCommentText}>
                            {item.comment}
                          </Text>
                        ) : null}
                      </View>
                    )}
                  />
                  </View>
                </>
              ) : (
                <Text style={styles.profileBody}>No reviews yet.</Text>
              )}
            </View>

            <Pressable
              style={styles.profileCloseBtn}
              onPress={closeWorkerProfile}
            >
              <Text style={styles.profileCloseBtnText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  container: { flex: 1, backgroundColor: "#F6F8FC" },
  content: { padding: 20, paddingBottom: 40 },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  loadingText: { marginTop: 10, color: "#475569", fontWeight: "700" },
  errorText: {
    color: "#DC2626",
    fontWeight: "900",
    fontSize: 16,
    marginBottom: 14,
  },

  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: "#F6F8FC",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: { flex: 1 },
  title: { fontSize: 22, fontWeight: "900", color: "#0F172A" },
  subtitle: { marginTop: 4, color: "#475569", fontWeight: "700" },

  smallCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: BLUE,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
  },
  smallCtaText: { color: "#FFFFFF", fontWeight: "900" },

  kpiRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 6,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 12,
  },
  kpiLabel: { color: "#64748B", fontWeight: "900", fontSize: 12 },
  kpiValue: { marginTop: 6, fontSize: 20, fontWeight: "900", color: "#0F172A" },

  tabRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  tab: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: "center",
  },
  tabActive: {
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
  },
  tabText: { color: "#475569", fontWeight: "900" },
  tabTextActive: { color: BLUE },

  section: { marginTop: 6, marginBottom: 8 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
  sectionCount: { color: "#64748B", fontWeight: "900" },

  emptyCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
  },
  emptyTitle: { fontWeight: "900", color: "#0F172A", fontSize: 16 },
  emptyText: {
    marginTop: 6,
    color: "#475569",
    lineHeight: 20,
    fontWeight: "700",
  },

  card: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },

  meta: { marginTop: 4, color: "#475569", fontWeight: "700" },
  rate: { marginTop: 8, color: "#0F172A", fontWeight: "900" },
  workerLine: { marginTop: 8, color: "#0F172A", fontWeight: "900", flex: 1 },
  workerRowFull: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minWidth: 0,
  },
  messageIconButtonSm: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 12 },

  chip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  chipText: { fontSize: 12, fontWeight: "900" },

  chipOpen: { backgroundColor: "#EFF6FF", borderColor: "#DBEAFE" },
  chipTextOpen: { color: BLUE },

  chipProgress: { backgroundColor: "#F0FDF4", borderColor: "#BBF7D0" },
  chipTextProgress: { color: "#16A34A" },

  chipCompleted: { backgroundColor: "#F1F5F9", borderColor: "#E2E8F0" },
  chipTextCompleted: { color: "#334155" },

  appsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  appsTitle: { fontWeight: "900", color: "#0F172A" },
  appsCount: { fontWeight: "900", color: "#64748B" },
  noApps: { marginTop: 8, color: "#64748B", fontWeight: "700" },

  appCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 12,
  },
  appTop: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  appName: { fontWeight: "900", color: "#0F172A", fontSize: 15 },
  appLine: {
    marginTop: 6,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 18,
  },
  appSkills: { marginTop: 6, color: "#334155", fontWeight: "900" },

  appActions: { flexDirection: "row", gap: 10, marginTop: 12 },
  profileOverviewBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 12,
  },
  profileOverviewBtnText: {
    color: "#0F172A",
    fontWeight: "900",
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
  acceptBtn: {
    flex: 1,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  acceptBtnText: { color: "#FFFFFF", fontWeight: "900" },
  rejectBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    backgroundColor: "#FFF1F2",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  rejectBtnText: { color: "#DC2626", fontWeight: "900" },

  completeBtn: {
    marginTop: 12,
    backgroundColor: "#0F172A",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  completeBtnText: { color: "#FFFFFF", fontWeight: "900" },
  authorizeBtn: {
    marginTop: 12,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  authorizeBtnText: { color: BLUE, fontWeight: "900" },

  primaryButton: {
    marginTop: 12,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "900" },

  /* ── Completed-section rating display ── */
  ratedRow: {
    flexDirection: "column",
    gap: 6,
  },
  ratedStarsRow: {
    flexDirection: "row",
    gap: 3,
  },
  ratedText: {
    fontSize: 14,
    color: BLUE,
    fontWeight: "900",
  },
  ratedComment: {
    fontSize: 13,
    color: "#475569",
    fontWeight: "700",
    fontStyle: "italic",
    lineHeight: 18,
  },
  rateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    borderRadius: 14,
  },
  rateBtnText: {
    color: BLUE,
    fontWeight: "900",
    fontSize: 14,
  },

  /* ── Rating modal ── */
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  ratingModal: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 360,
  },
  profileModal: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 380,
  },
  ratingModalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  ratingModalSub: {
    fontSize: 14,
    color: "#64748B",
    fontWeight: "700",
    marginTop: 4,
  },
  starsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 20,
  },
  starBtn: {
    padding: 4,
  },
  ratingCommentInput: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
    fontSize: 14,
    color: "#0F172A",
    minHeight: 80,
    textAlignVertical: "top",
    backgroundColor: "#F8FAFC",
  },
  ratingModalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
  rateSubmitBtn: {
    flex: 1,
    backgroundColor: BLUE,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  rateSubmitBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  rateCancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  rateCancelBtnText: {
    color: "#475569",
    fontWeight: "900",
  },
  profileModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  profileAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  profileModalHeaderText: {
    flex: 1,
  },
  profileModalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  profileModalSub: {
    marginTop: 4,
    color: "#64748B",
    fontWeight: "700",
  },
  profileLoadingState: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },
  profileLoadingText: {
    color: "#475569",
    fontWeight: "700",
  },
  profileError: {
    marginTop: 16,
    color: "#DC2626",
    fontWeight: "800",
  },
  profileSection: {
    marginTop: 18,
  },
  profileSectionTitle: {
    marginBottom: 8,
    color: "#0F172A",
    fontWeight: "900",
    fontSize: 15,
  },
  profileField: {
    color: "#334155",
    fontWeight: "700",
    lineHeight: 20,
    marginBottom: 4,
  },
  profileBody: {
    color: "#475569",
    fontWeight: "700",
    lineHeight: 20,
  },
  reviewsCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    padding: 12,
  },
  reviewsList: {
    marginTop: 10,
    maxHeight: 190,
  },
  reviewsListContent: {
    paddingBottom: 2,
  },
  reviewRow: {
    paddingBottom: 10,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  reviewStarsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  reviewScoreText: {
    marginLeft: 4,
    color: BLUE,
    fontWeight: "800",
  },
  reviewCommentText: {
    marginTop: 4,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 18,
  },
  skillsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  skillPill: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  skillPillText: {
    color: BLUE,
    fontWeight: "900",
    fontSize: 12,
  },
  profileCloseBtn: {
    marginTop: 20,
    backgroundColor: "#0F172A",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  profileCloseBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
