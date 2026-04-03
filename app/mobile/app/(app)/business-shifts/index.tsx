import { useCallback, useEffect, useMemo, useState } from "react";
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
  confirmApplicationAcceptance,
  getApplicationsForBusiness,
  rejectApplication,
} from "../../../api/applications";
import {
  rateWorkerForShift,
  getRatingsForShifts,
  getWorkerRatingsForWorker,
} from "../../../api/ratings";
import {
  businessCancelAcceptedShift,
  cancelPostedShift,
  completeShift,
  getShifts,
  reportWorkerNoShow,
} from "../../../api/shifts";
import { auth } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { chatIdForShift } from "../../../lib/chat";
import { useChatUnread } from "../../../lib/useChatUnread";

const BLUE = "#1D4ED8";
/** Warning palette for cancel-shift confirmation (matches open-shift cancel button). */
const WARN_AMBER_ICON = "#B45309";
const WARN_AMBER_SOFT_BG = "#FFFBEB";
const WARN_AMBER_SOFT_BORDER = "#FDE68A";

const statusLabel: Record<string, string> = {
  posted: "Open",
  accepted: "Filled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
  cancelled_no_show: "Worker no-show",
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

const MIN_MS_BEFORE_START_BUSINESS_CANCEL = 2 * 60 * 60 * 1000;

function canBusinessCancelAcceptedShift(shift: Shift): boolean {
  if (shift.status !== "accepted" && shift.status !== "in_progress") {
    return false;
  }
  const startMs = new Date(shift.startTime).getTime();
  if (Number.isNaN(startMs)) return false;
  return startMs - Date.now() >= MIN_MS_BEFORE_START_BUSINESS_CANCEL;
}

function getCallableErrorMessage(err: unknown, fallback: string): string {
  if (err == null) return fallback;
  if (typeof err === "string") return err.trim() || fallback;

  const e = err as {
    code?: string;
    message?: string;
    details?: unknown;
    customData?: { message?: string } | Record<string, unknown>;
  };

  const parts: string[] = [];

  if (typeof e.code === "string" && e.code.length > 0) {
    parts.push(e.code);
  }

  if (e.details != null) {
    if (typeof e.details === "string") {
      parts.push(e.details);
    } else if (typeof e.details === "object" && e.details !== null) {
      const d = e.details as { message?: unknown };
      if (typeof d.message === "string") parts.push(d.message);
    }
  }

  if (e.customData && typeof e.customData === "object" && e.customData !== null) {
    const cd = e.customData as { message?: unknown };
    if (typeof cd.message === "string") parts.push(cd.message);
  }

  const msg = typeof e.message === "string" ? e.message : "";
  if (msg && msg !== "INTERNAL" && msg.toLowerCase() !== "internal") {
    parts.push(msg);
  } else if (msg && /internal/i.test(msg)) {
    parts.push(
      "Server returned an internal error. In Firebase Console open Functions → Logs, filter by getShifts, and retry.",
    );
  }

  const joined = parts.filter(Boolean).join("\n").trim();
  return joined || fallback;
}

type FilterTab =
  | "all"
  | "open"
  | "in_progress"
  | "no_show"
  | "cancelled"
  | "expired"
  | "completed";

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "in_progress", label: "In progress" },
  { key: "no_show", label: "No-show" },
  { key: "cancelled", label: "Cancelled" },
  { key: "expired", label: "Expired" },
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
  const [noShowModalShift, setNoShowModalShift] = useState<Shift | null>(null);
  const [noShowNote, setNoShowNote] = useState("");
  const [reportingNoShowId, setReportingNoShowId] = useState<string | null>(
    null,
  );
  const [cancellingShiftId, setCancellingShiftId] = useState<string | null>(
    null,
  );
  const [cancelPostedModal, setCancelPostedModal] = useState<{
    shift: Shift;
    pendingApplicationCount: number;
  } | null>(null);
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
  const isBusiness = profile?.role === "business";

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
          getShifts({ mine: true, limit: 200 }),
          getApplicationsForBusiness(),
        ]);
        const myShifts = allShifts;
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
      } catch (err: unknown) {
        const detail = getCallableErrorMessage(err, "");
        const hint = [
          "This page loads your profile, your shifts, and applications. Any of those calls can fail.",
          "",
          "Common fixes:",
          "• Firestore: deploy indexes from the repo, then wait until each index shows Enabled (not Building).",
          "  firebase deploy --only firestore:indexes",
          "• Functions: deploy the latest getShifts (uses businessId + createdAt query).",
          "  firebase deploy --only functions:getShifts",
          "• Project: confirm app/.env uses the same Firebase project you deployed to.",
        ].join("\n");
        Alert.alert(
          "Your shifts could not load",
          detail.trim() ? `${detail}\n\n${hint}` : hint,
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
      void load(true);
    }, [load]),
  );

  useEffect(() => {
    if (!loading && profile && !isBusiness) {
      router.replace("/(app)/home");
    }
  }, [isBusiness, loading, profile, router]);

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

  const cancelledShifts = useMemo(
    () =>
      shifts
        .filter((s) => s.status === "cancelled")
        .sort(
          (a, b) =>
            new Date(b.acceptedAt ?? b.createdAt).getTime() -
            new Date(a.acceptedAt ?? a.createdAt).getTime(),
        ),
    [shifts],
  );

  const expiredShifts = useMemo(
    () =>
      shifts
        .filter((s) => s.status === "expired")
        .sort(
          (a, b) =>
            new Date(b.endTime ?? b.startTime ?? b.createdAt).getTime() -
            new Date(a.endTime ?? a.startTime ?? a.createdAt).getTime(),
        ),
    [shifts],
  );

  /** Completed + worker no-show (merged list & KPI). */
  const completedAndNoShowShifts = useMemo(() => {
    const merged = shifts.filter(
      (s) => s.status === "completed" || s.status === "cancelled_no_show",
    );
    merged.sort((a, b) => {
      const ta =
        a.status === "cancelled_no_show"
          ? new Date(a.workerNoShowReportedAt ?? a.createdAt).getTime()
          : new Date(a.acceptedAt ?? a.createdAt).getTime();
      const tb =
        b.status === "cancelled_no_show"
          ? new Date(b.workerNoShowReportedAt ?? b.createdAt).getTime()
          : new Date(b.acceptedAt ?? b.createdAt).getTime();
      return tb - ta;
    });
    return merged;
  }, [shifts]);

  const filteredOpen = useMemo(() => openShifts, [openShifts]);
  const filteredInProgress = useMemo(
    () => inProgressShifts,
    [inProgressShifts],
  );
  const filteredCancelled = useMemo(() => cancelledShifts, [cancelledShifts]);
  const filteredExpired = useMemo(() => expiredShifts, [expiredShifts]);

  /** List for the Completed section: merged on All; scoped on Completed / No-show filters. */
  const displayedCompletedBucket = useMemo(() => {
    if (activeFilter === "completed") {
      return shifts
        .filter((s) => s.status === "completed")
        .sort(
          (a, b) =>
            new Date(b.acceptedAt ?? b.createdAt).getTime() -
            new Date(a.acceptedAt ?? a.createdAt).getTime(),
        );
    }
    if (activeFilter === "no_show") {
      return shifts
        .filter((s) => s.status === "cancelled_no_show")
        .sort(
          (a, b) =>
            new Date(b.workerNoShowReportedAt ?? b.createdAt).getTime() -
            new Date(a.workerNoShowReportedAt ?? a.createdAt).getTime(),
        );
    }
    return completedAndNoShowShifts;
  }, [activeFilter, shifts, completedAndNoShowShifts]);

  const completedSectionTitle =
    activeFilter === "no_show" ? "Worker no-shows" : "Completed";

  const kpiActive = useMemo(() => openShifts.length, [openShifts]);
  const kpiInProgress = useMemo(
    () => inProgressShifts.length,
    [inProgressShifts],
  );
  /** Top KPI only: worker no-show counts toward Cancelled (lists below unchanged). */
  const noShowShifts = useMemo(
    () => shifts.filter((s) => s.status === "cancelled_no_show"),
    [shifts],
  );
  const kpiCancelled = useMemo(
    () => cancelledShifts.length + noShowShifts.length,
    [cancelledShifts, noShowShifts],
  );
  const kpiCompleted = useMemo(
    () => shifts.filter((s) => s.status === "completed").length,
    [shifts],
  );

  const showOpen = activeFilter === "all" || activeFilter === "open";
  const showInProgress =
    activeFilter === "all" || activeFilter === "in_progress";
  const showCancelled =
    activeFilter === "all" || activeFilter === "cancelled";
  const showExpired = activeFilter === "all" || activeFilter === "expired";
  const showCompleted =
    activeFilter === "all" ||
    activeFilter === "completed" ||
    activeFilter === "no_show";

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
              present.error.message ??
                "Payment was cancelled or failed. You can accept again later or reject this application.",
            );
            await load(false);
            return;
          }

          if (data.paymentIntentId) {
            await confirmApplicationAcceptance({
              applicationId,
              paymentIntentId: data.paymentIntentId,
            });
          }

          Alert.alert(
            "Accepted",
            `Worker accepted. €${(data.amountCents / 100).toFixed(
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

  const openNoShowModal = useCallback((shift: Shift) => {
    setNoShowModalShift(shift);
    setNoShowNote("");
  }, []);

  const closeNoShowModal = useCallback(() => {
    setNoShowModalShift(null);
    setNoShowNote("");
  }, []);

  const handleSubmitNoShow = useCallback(async () => {
    if (!noShowModalShift) return;
    setReportingNoShowId(noShowModalShift.id);
    try {
      const result = await reportWorkerNoShow({
        shiftId: noShowModalShift.id,
        note: noShowNote.trim() || undefined,
      });
      Alert.alert(
        "No-show recorded",
        result?.message ??
          "The payment hold has been released when applicable.",
      );
      closeNoShowModal();
      await load(false);
    } catch (err: unknown) {
      Alert.alert(
        "Error",
        getCallableErrorMessage(err, "Could not submit no-show report."),
      );
    } finally {
      setReportingNoShowId(null);
    }
  }, [noShowModalShift, noShowNote, closeNoShowModal, load]);

  const confirmBusinessCancelShift = useCallback(
    (shift: Shift) => {
      Alert.alert(
        "Cancel this shift?",
        "The assigned worker will see this shift as cancelled. Any card authorization will be released. You can only do this more than 2 hours before the scheduled start.",
        [
          { text: "Not now", style: "cancel" },
          {
            text: "Cancel shift",
            style: "destructive",
            onPress: () => {
              void (async () => {
                setCancellingShiftId(shift.id);
                try {
                  const result = await businessCancelAcceptedShift({
                    shiftId: shift.id,
                  });
                  Alert.alert(
                    "Shift cancelled",
                    result?.message ?? "The shift has been cancelled.",
                  );
                  await load(false);
                } catch (err: unknown) {
                  Alert.alert(
                    "Error",
                    getCallableErrorMessage(
                      err,
                      "Could not cancel this shift.",
                    ),
                  );
                } finally {
                  setCancellingShiftId(null);
                }
              })();
            },
          },
        ],
      );
    },
    [load],
  );

  const openCancelPostedModal = useCallback(
    (shift: Shift, pendingApplicationCount: number) => {
      setCancelPostedModal({ shift, pendingApplicationCount });
    },
    [],
  );

  const closeCancelPostedModal = useCallback(() => {
    setCancelPostedModal(null);
  }, []);

  const handleConfirmCancelPostedShift = useCallback(async () => {
    if (!cancelPostedModal) return;
    const { shift } = cancelPostedModal;
    setCancelPostedModal(null);
    setCancellingShiftId(shift.id);
    try {
      const result = await cancelPostedShift({ shiftId: shift.id });
      Alert.alert(
        "Shift cancelled",
        result?.message ?? "This shift has been cancelled.",
      );
      await load(false);
    } catch (err: unknown) {
      Alert.alert(
        "Error",
        getCallableErrorMessage(err, "Could not cancel this shift."),
      );
    } finally {
      setCancellingShiftId(null);
    }
  }, [cancelPostedModal, load]);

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

  if (!isBusiness) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BLUE} />
          <Text style={styles.loadingText}>Redirecting…</Text>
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
    const isNoShow = status === "cancelled_no_show";
    const isCancelled = status === "cancelled";
    const isExpired = status === "expired";

    return (
      <View
        style={[
          styles.chip,
          isOpen && styles.chipOpen,
          isInProgress && styles.chipProgress,
          isCompleted && styles.chipCompleted,
          isCancelled && styles.chipCancelledSoft,
          isNoShow && styles.chipNoShow,
          isExpired && styles.chipExpired,
        ]}
      >
        <Text
          style={[
            styles.chipText,
            isOpen && styles.chipTextOpen,
            isInProgress && styles.chipTextProgress,
            isCompleted && styles.chipTextCompleted,
            isCancelled && styles.chipTextCancelledSoft,
            isNoShow && styles.chipTextNoShow,
            isExpired && styles.chipTextExpired,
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
            <Text style={styles.kpiLabel} numberOfLines={2}>
              Open shifts
            </Text>
            <Text style={styles.kpiValue}>{kpiActive}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel} numberOfLines={2}>
              In progress
            </Text>
            <Text style={styles.kpiValue}>{kpiInProgress}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel} numberOfLines={2}>
              Cancelled
            </Text>
            <Text style={styles.kpiValue}>{kpiCancelled}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel} numberOfLines={2}>
              Completed
            </Text>
            <Text style={styles.kpiValue}>{kpiCompleted}</Text>
          </View>
        </View>

        {/* Filter tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabRowScroll}
        >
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
        </ScrollView>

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
                const canEditPostedShift = !(
                  applicationsByShiftId[shift.id] ?? []
                ).some(
                  (a) =>
                    a.status === "pending" || a.status === "accepted",
                );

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

                    {canEditPostedShift ? (
                      <Pressable
                        style={({ pressed }) => [
                          styles.editPostedShiftBtn,
                          pressed && { opacity: 0.92 },
                          cancellingShiftId === shift.id && { opacity: 0.6 },
                        ]}
                        onPress={() =>
                          router.push({
                            pathname: "/(app)/post-shift",
                            params: { editShiftId: shift.id },
                          })
                        }
                        disabled={cancellingShiftId === shift.id}
                        accessibilityRole="button"
                        accessibilityLabel="Edit shift details"
                      >
                        <Ionicons
                          name="create-outline"
                          size={18}
                          color={BLUE}
                        />
                        <Text style={styles.editPostedShiftBtnText}>
                          Edit shift details
                        </Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      style={({ pressed }) => [
                        styles.cancelPostedShiftBtn,
                        pressed && { opacity: 0.92 },
                        cancellingShiftId === shift.id && { opacity: 0.6 },
                      ]}
                      onPress={() =>
                        openCancelPostedModal(shift, shiftApps.length)
                      }
                      disabled={cancellingShiftId === shift.id}
                      accessibilityRole="button"
                      accessibilityLabel="Cancel shift"
                    >
                      <Ionicons
                        name="close-circle-outline"
                        size={18}
                        color={WARN_AMBER_ICON}
                      />
                      <Text style={styles.cancelPostedShiftBtnText}>
                        {cancellingShiftId === shift.id
                          ? "Cancelling…"
                          : "Cancel shift"}
                      </Text>
                    </Pressable>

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
                                <Text
                                  style={[
                                    styles.appNoShowStat,
                                    (app.workerNoShowCount ?? 0) > 0 &&
                                      styles.appNoShowStatHighlight,
                                  ]}
                                >
                                  No-shows (last 30 days):{" "}
                                  {app.workerNoShowCount ?? 0}
                                </Text>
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
                  ) : null}

                  {canBusinessCancelAcceptedShift(shift) ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.cancelAcceptedShiftBtn,
                        pressed &&
                          cancellingShiftId !== shift.id && { opacity: 0.95 },
                        cancellingShiftId === shift.id && { opacity: 0.6 },
                      ]}
                      onPress={() => confirmBusinessCancelShift(shift)}
                      disabled={cancellingShiftId === shift.id}
                    >
                      <Text style={styles.cancelAcceptedShiftBtnText}>
                        {cancellingShiftId === shift.id
                          ? "Cancelling…"
                          : "Cancel shift (2h+ before start)"}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    style={({ pressed }) => [
                      styles.noShowBtn,
                      pressed &&
                        reportingNoShowId !== shift.id && { opacity: 0.95 },
                      reportingNoShowId === shift.id && { opacity: 0.6 },
                    ]}
                    onPress={() => openNoShowModal(shift)}
                    disabled={reportingNoShowId === shift.id}
                  >
                    <Text style={styles.noShowBtnText}>
                      {reportingNoShowId === shift.id
                        ? "Submitting…"
                        : "Report worker no-show"}
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* NO-SHOW */}
        {/* CANCELLED (business-cancelled accepted shifts) */}
        {showCancelled ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Cancelled</Text>
              <Text style={styles.sectionCount}>
                {filteredCancelled.length}
              </Text>
            </View>

            {filteredCancelled.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No cancelled shifts</Text>
                <Text style={styles.emptyText}>
                  Open listings you withdraw and shifts you cancel before they
                  start (after a worker was assigned) appear here with full
                  details.
                </Text>
              </View>
            ) : (
              filteredCancelled.map((shift) => (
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
                  <Text style={styles.cancelledShiftNote}>
                    {shift.assignedWorkerId
                      ? "You cancelled this shift before it ran. The worker was notified; any card hold was released when possible."
                      : "You cancelled this shift while it was still open (no worker assigned yet). It is no longer visible to workers; pending applications were closed."}
                  </Text>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* EXPIRED (open listings that auto-closed after scheduled end) */}
        {showExpired ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Expired</Text>
              <Text style={styles.sectionCount}>{filteredExpired.length}</Text>
            </View>

            {filteredExpired.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No expired shifts</Text>
                <Text style={styles.emptyText}>
                  Shifts still open after their scheduled start time passes are
                  closed and moved here automatically.
                </Text>
              </View>
            ) : (
              filteredExpired.map((shift) => (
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
                  <Text style={styles.cancelledShiftNote}>
                    This shift expired because start time passed before a worker
                    was assigned. It is no longer visible to workers; pending
                    applications were closed.
                  </Text>
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* COMPLETED (All = merged; Completed / No-show = filtered) */}
        {showCompleted ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{completedSectionTitle}</Text>
              <Text style={styles.sectionCount}>
                {displayedCompletedBucket.length}
              </Text>
            </View>

            {displayedCompletedBucket.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  {activeFilter === "no_show"
                    ? "No no-show reports"
                    : activeFilter === "completed"
                      ? "No completed shifts"
                      : "Nothing here yet"}
                </Text>
                <Text style={styles.emptyText}>
                  {activeFilter === "no_show"
                    ? "If a worker does not attend, use “Report worker no-show” on an in-progress shift. Your card hold will be released when possible."
                    : activeFilter === "completed"
                      ? "Completed shifts will appear here once you mark them as done."
                      : "Shifts you mark as completed appear here. Worker no-shows you report are listed in this section too."}
                </Text>
              </View>
            ) : (
              displayedCompletedBucket.map((shift) => {
                const existingRating = ratingsByShiftId[shift.id];
                const isNoShowShift = shift.status === "cancelled_no_show";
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

                    {isNoShowShift ? (
                      <>
                        {shift.description?.trim() ? (
                          <Text
                            style={styles.shiftCardDescription}
                            numberOfLines={4}
                          >
                            {shift.description.trim()}
                          </Text>
                        ) : null}
                        {shift.requiredSkills &&
                        shift.requiredSkills.length > 0 ? (
                          <View
                            style={[styles.skillsWrap, styles.shiftSkillsOnCard]}
                          >
                            {shift.requiredSkills.map((skill) => (
                              <View key={skill} style={styles.skillPill}>
                                <Text style={styles.skillPillText}>{skill}</Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                        <View style={styles.divider} />
                        <Text style={styles.noShowSectionLabel}>
                          No-show report
                        </Text>
                        {shift.acceptedAt ? (
                          <Text style={styles.noShowMeta}>
                            Worker accepted{" "}
                            {formatDateTime(shift.acceptedAt)}
                          </Text>
                        ) : null}
                        {shift.workerNoShowReportedAt ? (
                          <Text style={styles.noShowMeta}>
                            Reported{" "}
                            {formatDateTime(shift.workerNoShowReportedAt)}
                          </Text>
                        ) : null}
                        {shift.workerNoShowNote ? (
                          <>
                            <Text style={styles.noShowNoteLabel}>Your notes</Text>
                            <Text style={styles.noShowNote}>
                              {shift.workerNoShowNote}
                            </Text>
                          </>
                        ) : null}
                      </>
                    ) : (
                      <>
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
                                    existingRating.rating >= n
                                      ? BLUE
                                      : "#CBD5E1"
                                  }
                                />
                              ))}
                            </View>
                            <Text style={styles.ratedText}>
                              {existingRating.rating}/5
                            </Text>
                            {existingRating.comment ? (
                              <Text
                                style={styles.ratedComment}
                                numberOfLines={2}
                              >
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
                            <Ionicons
                              name="star-outline"
                              size={16}
                              color={BLUE}
                            />
                            <Text style={styles.rateBtnText}>Rate worker</Text>
                          </Pressable>
                        )}
                      </>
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
        visible={cancelPostedModal !== null}
        transparent
        animationType="fade"
        onRequestClose={closeCancelPostedModal}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeCancelPostedModal}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.cancelPostedModalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.cancelPostedModalTitle}>Cancel shift?</Text>
            {cancelPostedModal ? (
              <>
                <Text style={styles.cancelPostedModalShiftTitle} numberOfLines={2}>
                  {cancelPostedModal.shift.title}
                </Text>
                <Text style={styles.cancelPostedModalMessage}>
                  {cancelPostedModal.pendingApplicationCount > 0
                    ? `This removes the listing from the marketplace. ${cancelPostedModal.pendingApplicationCount} pending application${cancelPostedModal.pendingApplicationCount === 1 ? "" : "s"} will be marked as closed.`
                    : "Workers will no longer see this shift. You can post a new one anytime."}
                </Text>
              </>
            ) : null}
            <View style={styles.cancelPostedModalActions}>
              <Pressable
                style={styles.cancelPostedModalSecondaryBtn}
                onPress={closeCancelPostedModal}
                accessibilityRole="button"
                accessibilityLabel="Not now"
              >
                <Text style={styles.cancelPostedModalSecondaryBtnText}>
                  Not now
                </Text>
              </Pressable>
              <Pressable
                style={styles.cancelPostedModalPrimaryBtn}
                onPress={() => void handleConfirmCancelPostedShift()}
                disabled={!cancelPostedModal}
                accessibilityRole="button"
                accessibilityLabel="Cancel shift"
              >
                <Text style={styles.cancelPostedModalPrimaryBtnText}>
                  Cancel shift
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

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
        visible={noShowModalShift !== null}
        transparent
        animationType="fade"
        onRequestClose={closeNoShowModal}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeNoShowModal}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.ratingModal}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.ratingModalTitle}>Report worker no-show</Text>
            {noShowModalShift ? (
              <Text style={styles.ratingModalSub}>
                {noShowModalShift.assignedWorkerName ?? "Worker"} ·{" "}
                {noShowModalShift.title}
              </Text>
            ) : null}
            <Text style={styles.noShowExplainer}>
              The worker will not be paid. If payment was only authorized (not
              captured), we will release the hold on your card.
            </Text>
            <TextInput
              style={styles.ratingCommentInput}
              placeholder="Optional details (visible to you in this app)"
              placeholderTextColor="#9ca3af"
              value={noShowNote}
              onChangeText={setNoShowNote}
              multiline
              maxLength={2000}
            />
            <View style={styles.ratingModalActions}>
              <Pressable
                style={[
                  styles.rateSubmitBtn,
                  (reportingNoShowId !== null || !noShowModalShift) &&
                    styles.btnDisabled,
                ]}
                onPress={() => void handleSubmitNoShow()}
                disabled={reportingNoShowId !== null || !noShowModalShift}
              >
                <Text style={styles.rateSubmitBtnText}>
                  {reportingNoShowId ? "Submitting…" : "Submit report"}
                </Text>
              </Pressable>
              <Pressable
                style={styles.rateCancelBtn}
                onPress={closeNoShowModal}
                disabled={reportingNoShowId !== null}
              >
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
              <Text style={styles.profileField}>
                No-shows (last 30 days):{" "}
                {workerProfileModalApp?.workerNoShowCount ?? 0}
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
    flexWrap: "nowrap",
    gap: 10,
    marginTop: 8,
    marginBottom: 20,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
  },
  kpiCard: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: "#E8EDF3",
    backgroundColor: "#FAFBFD",
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 88,
    shadowColor: "#64748B",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  kpiLabel: {
    color: "#475569",
    fontWeight: "900",
    fontSize: 12,
    textAlign: "center",
    letterSpacing: 0.2,
  },
  kpiValue: {
    marginTop: 8,
    fontSize: 24,
    fontWeight: "900",
    color: BLUE,
    textAlign: "center",
  },

  tabRowScroll: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 3,
    marginBottom: 14,
    alignItems: "center",
  },
  tab: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  tabActive: {
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
  },
  tabText: { color: "#475569", fontWeight: "800", fontSize: 13 },
  tabTextActive: { color: BLUE, fontSize: 13, fontWeight: "900" },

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

  chipNoShow: { backgroundColor: "#FFF1F2", borderColor: "#FECACA" },
  chipTextNoShow: { color: "#B91C1C" },

  chipCancelledSoft: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
  },
  chipTextCancelledSoft: { color: "#64748B" },

  chipExpired: {
    backgroundColor: WARN_AMBER_SOFT_BG,
    borderColor: WARN_AMBER_SOFT_BORDER,
  },
  chipTextExpired: { color: WARN_AMBER_ICON },

  cancelledShiftNote: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "700",
    lineHeight: 19,
  },

  editPostedShiftBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
  },
  editPostedShiftBtnText: {
    fontWeight: "900",
    color: BLUE,
    fontSize: 14,
  },

  cancelPostedShiftBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FCD34D",
    backgroundColor: "#FFFBEB",
  },
  cancelPostedShiftBtnText: {
    fontWeight: "900",
    color: "#B45309",
    fontSize: 14,
  },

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

  appNoShowStat: {
    marginTop: 8,
    fontSize: 13,
    color: "#64748B",
    fontWeight: "800",
  },
  appNoShowStatHighlight: {
    color: "#B45309",
  },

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

  cancelAcceptedShiftBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#FDBA74",
    backgroundColor: "#FFF7ED",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelAcceptedShiftBtnText: { color: "#C2410C", fontWeight: "900" },

  noShowBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FFF1F2",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  noShowBtnText: { color: "#B91C1C", fontWeight: "900" },

  shiftCardDescription: {
    marginTop: 10,
    fontSize: 14,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 20,
  },
  shiftSkillsOnCard: {
    marginTop: 10,
  },
  noShowSectionLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  noShowMeta: {
    marginTop: 8,
    fontSize: 13,
    color: "#64748B",
    fontWeight: "700",
  },
  noShowNoteLabel: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: "900",
    color: "#64748B",
  },
  noShowNote: {
    marginTop: 6,
    fontSize: 14,
    color: "#334155",
    fontWeight: "700",
    lineHeight: 20,
  },
  noShowExplainer: {
    marginTop: 12,
    fontSize: 14,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 20,
  },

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
  cancelPostedModalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 360,
  },
  cancelPostedModalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  cancelPostedModalShiftTitle: {
    marginTop: 6,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "700",
    lineHeight: 20,
  },
  cancelPostedModalMessage: {
    marginTop: 14,
    fontSize: 14,
    fontWeight: "600",
    color: "#475569",
    lineHeight: 21,
  },
  cancelPostedModalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
  cancelPostedModalSecondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelPostedModalSecondaryBtnText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#475569",
  },
  cancelPostedModalPrimaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: WARN_AMBER_SOFT_BG,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: WARN_AMBER_SOFT_BORDER,
  },
  cancelPostedModalPrimaryBtnText: {
    fontSize: 15,
    fontWeight: "900",
    color: WARN_AMBER_ICON,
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
