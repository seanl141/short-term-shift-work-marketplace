import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { rateWorkerForShift, getRatingsForShifts } from "../../../api/ratings";
import { completeShift, getShifts } from "../../../api/shifts";
import { auth } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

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
  { key: "in_progress", label: "In-Progress" },
  { key: "completed", label: "Completed" },
];

export default function BusinessShiftsScreen() {
  const uid = auth.currentUser?.uid ?? "";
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
  const [ratingsByShiftId, setRatingsByShiftId] = useState<
    Record<string, ShiftRating>
  >({});
  const [ratingModalShift, setRatingModalShift] = useState<Shift | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");
  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  const router = useRouter();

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
      setRefreshing(!!refreshing);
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
            `€${(data.amountCents / 100).toFixed(2)} will be captured when you mark the shift as completed.`,
          );
        } else {
          Alert.alert(
            "Accepted",
            "You have accepted this worker for the shift.",
          );
        }
        await load(false);
      } catch (err: unknown) {
        const msg = getCallableErrorMessage(err, "Failed to accept.");
        Alert.alert("Error", msg);
      } finally {
        setActionApplicationId(null);
      }
    },
    [load, initPaymentSheet, presentPaymentSheet],
  );

  const handleCompleteShift = useCallback(
    async (shiftId: string) => {
      setCompletingShiftId(shiftId);
      try {
        const result = await completeShift({ shiftId });
        const message =
          result?.message ?? "Payment has been captured and the worker payout has been recorded.";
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

  const openRateModal = useCallback((shift: Shift) => {
    setRatingModalShift(shift);
    setRatingStars(5);
    setRatingComment("");
  }, []);

  const closeRateModal = useCallback(() => {
    setRatingModalShift(null);
    setRatingComment("");
  }, []);

  const handleSubmitRating = useCallback(
    async () => {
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
    },
    [ratingModalShift, ratingStars, ratingComment, closeRateModal, load],
  );

  if (profile?.role !== "business") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <Text style={styles.errorText}>
            Only business accounts can view this page.
          </Text>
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

  const showOpen = activeFilter === "all" || activeFilter === "open";
  const showInProgress =
    activeFilter === "all" || activeFilter === "in_progress";
  const showCompleted = activeFilter === "all" || activeFilter === "completed";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerTextBlock}>
          <Text style={styles.headerTitle}>Your Shifts</Text>
          <Text style={styles.headerSub}>
            Review applications and manage shifts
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
      <View style={styles.filterRow}>
        {FILTER_TABS.map(({ key, label }) => (
          <Pressable
            key={key}
            style={[
              styles.filterChip,
              activeFilter === key && styles.filterChipActive,
            ]}
            onPress={() => setActiveFilter(key)}
          >
            <Text
              style={[
                styles.filterChipText,
                activeFilter === key && styles.filterChipTextActive,
              ]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {showOpen && (
          <>
            <Text style={styles.sectionTitle}>Open Shifts</Text>
            {openShifts.length === 0 ? (
              <Text style={styles.empty}>
                No open shifts. Post a new shift to receive applications.
              </Text>
            ) : (
              openShifts.map((shift) => {
                const shiftApps = (
                  applicationsByShiftId[shift.id] ?? []
                ).filter((a) => a.status === "pending");
                return (
                  <View key={shift.id} style={styles.shiftCard}>
                    <View style={styles.shiftHeader}>
                      <Text style={styles.shiftTitle}>{shift.title}</Text>
                      <Text style={styles.shiftMeta}>{shift.location}</Text>
                      <Text style={styles.shiftMeta}>
                        Starts {formatDateTime(shift.startTime)} · Ends{" "}
                        {formatDateTime(shift.endTime)}
                      </Text>
                      <Text style={styles.shiftRate}>
                        EUR {shift.hourlyRate}/hr
                      </Text>
                    </View>
                    <Text style={styles.appsLabel}>
                      Applications ({shiftApps.length})
                    </Text>
                    {shiftApps.length === 0 ? (
                      <Text style={styles.noApps}>No pending applications</Text>
                    ) : (
                      shiftApps.map((app) => (
                        <View key={app.id} style={styles.applicationCard}>
                          <Text style={styles.appWorkerName}>
                            {app.workerName}
                          </Text>
                          {app.experienceSummary ? (
                            <Text style={styles.appSummary}>
                              Experience: {app.experienceSummary}
                            </Text>
                          ) : null}
                          {app.skills.length > 0 ? (
                            <Text style={styles.appSkills}>
                              Skills: {app.skills.join(", ")}
                            </Text>
                          ) : null}
                          <View style={styles.appActions}>
                            <Pressable
                              style={[
                                styles.acceptBtn,
                                actionApplicationId === app.id &&
                                  styles.btnDisabled,
                              ]}
                              onPress={() => handleAccept(app.id)}
                              disabled={actionApplicationId === app.id}
                            >
                              <Text style={styles.acceptBtnText}>
                                {actionApplicationId === app.id
                                  ? "..."
                                  : "Accept"}
                              </Text>
                            </Pressable>
                            <Pressable
                              style={[
                                styles.rejectBtn,
                                actionApplicationId === app.id &&
                                  styles.btnDisabled,
                              ]}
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
          </>
        )}

        {showInProgress && (
          <>
            <Text
              style={[
                styles.sectionTitle,
                (showOpen || showCompleted) && styles.sectionTitleSecond,
              ]}
            >
              Shifts In-Progress
            </Text>
            {inProgressShifts.length === 0 ? (
              <Text style={styles.empty}>
                No shifts in progress. Accept a worker from an open shift above.
              </Text>
            ) : (
              inProgressShifts.map((shift) => (
                <View key={shift.id} style={styles.shiftCard}>
                  <View style={styles.shiftHeader}>
                    <Text style={styles.shiftTitle}>{shift.title}</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {statusLabel[shift.status] ?? shift.status}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.shiftMeta}>{shift.location}</Text>
                  <Text style={styles.shiftMeta}>
                    Starts {formatDateTime(shift.startTime)} · Ends{" "}
                    {formatDateTime(shift.endTime)}
                  </Text>
                  <Text style={styles.shiftRate}>
                    EUR {shift.hourlyRate}/hr
                  </Text>
                  {shift.assignedWorkerName ? (
                    <Text style={styles.assignedWorker}>
                      Worker: {shift.assignedWorkerName}
                    </Text>
                  ) : null}
                  {shift.paymentIntentId ? (
                    <Pressable
                      style={[
                        styles.completeBtn,
                        completingShiftId === shift.id && styles.btnDisabled,
                      ]}
                      onPress={() => handleCompleteShift(shift.id)}
                      disabled={completingShiftId === shift.id}
                    >
                      <Text style={styles.completeBtnText}>
                        {completingShiftId === shift.id
                          ? "Completing..."
                          : "Mark as completed"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}
          </>
        )}

        {showCompleted && (
          <>
            <Text
              style={[
                styles.sectionTitle,
                (showOpen || showInProgress) && styles.sectionTitleSecond,
              ]}
            >
              Completed Shifts
            </Text>
            {completedShifts.length === 0 ? (
              <Text style={styles.empty}>No completed shifts yet.</Text>
            ) : (
              completedShifts.map((shift) => {
                const existingRating = ratingsByShiftId[shift.id];
                return (
                  <View key={shift.id} style={styles.shiftCard}>
                    <View style={styles.shiftHeader}>
                      <Text style={styles.shiftTitle}>{shift.title}</Text>
                      <View style={[styles.badge, styles.badgeCompleted]}>
                        <Text style={styles.badgeText}>
                          {statusLabel[shift.status] ?? shift.status}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.shiftMeta}>{shift.location}</Text>
                    <Text style={styles.shiftMeta}>
                      Start – End: {formatDateTime(shift.startTime)} –{" "}
                      {formatDateTime(shift.endTime)}
                    </Text>
                    <Text style={styles.shiftMeta}>
                      Completed · Worker: {shift.assignedWorkerName ?? "—"}
                    </Text>
                    <Text style={styles.shiftRate}>
                      EUR {shift.hourlyRate}/hr
                    </Text>
                    {existingRating ? (
                      <View style={styles.ratedRow}>
                        <Ionicons name="star" size={16} color="#0f766e" />
                        <Text style={styles.ratedText}>
                          Rated {existingRating.rating}/5
                          {existingRating.comment
                            ? ` · "${existingRating.comment}"`
                            : ""}
                        </Text>
                      </View>
                    ) : (
                      <Pressable
                        style={styles.rateBtn}
                        onPress={() => openRateModal(shift)}
                      >
                        <Ionicons name="star-outline" size={18} color="#fff" />
                        <Text style={styles.rateBtnText}>Rate worker</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })
            )}
          </>
        )}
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
                    color={ratingStars >= n ? "#0f766e" : "#9ca3af"}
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
                style={[styles.rateSubmitBtn, submittingRating && styles.btnDisabled]}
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
    color: "#fff",
    fontSize: 24,
    fontWeight: "700",
  },
  headerSub: {
    color: "#d0efe9",
    marginTop: 4,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  filterChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: "#f3f4f6",
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  filterChipActive: {
    backgroundColor: "#0f766e",
    borderColor: "#0f766e",
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
  },
  filterChipTextActive: {
    color: "#fff",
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
  badgeCompleted: {
    backgroundColor: "#e5e7eb",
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
  completeBtn: {
    marginTop: 12,
    backgroundColor: "#0f766e",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  completeBtnText: {
    color: "#fff",
    fontWeight: "600",
  },
  errorText: {
    color: "#b91c1c",
    fontSize: 16,
  },
  ratedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
  },
  ratedText: {
    fontSize: 14,
    color: "#0f766e",
    fontWeight: "600",
  },
  rateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "#0f766e",
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  rateBtnText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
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
  ratingModalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  ratingModalSub: {
    fontSize: 14,
    color: "#6b7280",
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
    borderColor: "#e5e7eb",
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
    fontSize: 14,
    color: "#111827",
    minHeight: 80,
    textAlignVertical: "top",
  },
  ratingModalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
  rateSubmitBtn: {
    flex: 1,
    backgroundColor: "#0f766e",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  rateSubmitBtnText: {
    color: "#fff",
    fontWeight: "600",
  },
  rateCancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d1d5db",
  },
  rateCancelBtnText: {
    color: "#6b7280",
    fontWeight: "600",
  },
});
