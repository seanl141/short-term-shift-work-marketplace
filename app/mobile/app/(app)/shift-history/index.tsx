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
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { Shift, BusinessRating } from "@shiftmarketplace/shared";
import {
  getMyCompletedShifts,
  rateBusinessForShift,
  getBusinessRatingsForShifts,
} from "../../../api/ratings";

const BLUE = "#1D4ED8";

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

export default function ShiftHistoryScreen() {
  const router = useRouter();

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ratingsByShiftId, setRatingsByShiftId] = useState<
    Record<string, BusinessRating>
  >({});

  // Rating modal state
  const [ratingModalShift, setRatingModalShift] = useState<Shift | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const load = useCallback(async (showSpinner: boolean) => {
    if (showSpinner) setLoading(true);
    try {
      const completedShifts = await getMyCompletedShifts();
      setShifts(completedShifts);

      if (completedShifts.length > 0) {
        try {
          const ids = completedShifts.map((s) => s.id);
          const ratings = await getBusinessRatingsForShifts(ids);
          const byShift: Record<string, BusinessRating> = {};
          for (const r of ratings) byShift[r.shiftId] = r;
          setRatingsByShiftId(byShift);
        } catch {
          // keep previous ratings on error
        }
      } else {
        setRatingsByShiftId({});
      }
    } catch {
      Alert.alert("Error", "Unable to load your shift history.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    void load(false);
  };

  /* ── Rating modal handlers ── */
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
      await rateBusinessForShift({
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

  /* ── Computed values ── */
  const totalEarnings = useMemo(() => {
    return shifts.reduce((sum, s) => {
      if (!s.hourlyRate || !s.startTime || !s.endTime) return sum;
      const start = new Date(s.startTime).getTime();
      const end = new Date(s.endTime).getTime();
      if (Number.isNaN(start) || Number.isNaN(end)) return sum;
      const hours = (end - start) / (1000 * 60 * 60);
      return sum + hours * s.hourlyRate;
    }, 0);
  }, [shifts]);

  const ratedCount = useMemo(
    () => Object.keys(ratingsByShiftId).length,
    [ratingsByShiftId],
  );

  /* ── Loading state ── */
  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BLUE} />
          <Text style={styles.loadingText}>Loading shift history…</Text>
        </View>
      </SafeAreaView>
    );
  }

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
          <Text style={styles.title}>Shift History</Text>
          <Text style={styles.subtitle}>Your completed shifts</Text>
        </View>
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
            <Text style={styles.kpiLabel}>Shifts completed</Text>
            <Text style={styles.kpiValue}>{shifts.length}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Est. earnings</Text>
            <Text style={styles.kpiValue}>€{totalEarnings.toFixed(0)}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Reviews left</Text>
            <Text style={styles.kpiValue}>{ratedCount}</Text>
          </View>
        </View>

        {/* Shift list */}
        {shifts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No completed shifts yet</Text>
            <Text style={styles.emptyText}>
              Once you complete shifts, they’ll appear here with the option to
              rate the business.
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && { opacity: 0.95 },
              ]}
              onPress={() => router.push("/(app)/shifts")}
            >
              <Text style={styles.primaryButtonText}>Browse open shifts</Text>
            </Pressable>
          </View>
        ) : (
          shifts.map((shift) => {
            const existingRating = ratingsByShiftId[shift.id];
            // Calculate hours worked
            let hoursWorked: number | null = null;
            if (shift.startTime && shift.endTime) {
              const start = new Date(shift.startTime).getTime();
              const end = new Date(shift.endTime).getTime();
              if (!Number.isNaN(start) && !Number.isNaN(end)) {
                hoursWorked = (end - start) / (1000 * 60 * 60);
              }
            }

            return (
              <View key={shift.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {shift.title}
                    </Text>
                    <Text style={styles.businessName} numberOfLines={1}>
                      {shift.businessName ?? "Business"}
                    </Text>
                  </View>
                  <View style={styles.chipCompleted}>
                    <Text style={styles.chipTextCompleted}>Completed</Text>
                  </View>
                </View>

                {/* Shift details */}
                <View style={styles.detailsGrid}>
                  <View style={styles.detailRow}>
                    <Ionicons
                      name="location-outline"
                      size={14}
                      color="#64748B"
                    />
                    <Text style={styles.detailText} numberOfLines={1}>
                      {shift.location}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons name="time-outline" size={14} color="#64748B" />
                    <Text style={styles.detailText}>
                      {formatDateTime(shift.startTime)}
                      {shift.endTime
                        ? ` – ${formatDateTime(shift.endTime)}`
                        : ""}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons name="cash-outline" size={14} color="#64748B" />
                    <Text style={styles.detailText}>
                      €{shift.hourlyRate}/hr
                      {hoursWorked != null
                        ? ` · ${hoursWorked.toFixed(1)}h · €${(hoursWorked * shift.hourlyRate).toFixed(2)}`
                        : ""}
                    </Text>
                  </View>
                </View>

                <View style={styles.divider} />

                {/* Rating section */}
                {existingRating ? (
                  <View style={styles.ratedSection}>
                    <View style={styles.ratedStarsRow}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Ionicons
                          key={n}
                          name={
                            existingRating.rating >= n ? "star" : "star-outline"
                          }
                          size={16}
                          color={existingRating.rating >= n ? BLUE : "#CBD5E1"}
                        />
                      ))}
                      <Text style={styles.ratedScoreText}>
                        {existingRating.rating}/5
                      </Text>
                    </View>
                    {existingRating.comment ? (
                      <Text style={styles.ratedComment} numberOfLines={2}>
                        “{existingRating.comment}”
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
                    <Text style={styles.rateBtnText}>Rate business</Text>
                  </Pressable>
                )}
              </View>
            );
          })
        )}

        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Rating modal */}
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
            <Text style={styles.ratingModalTitle}>Rate business</Text>
            {ratingModalShift ? (
              <Text style={styles.ratingModalSub}>
                {ratingModalShift.businessName ?? "Business"} ·{" "}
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
              placeholder="Optional comment (e.g. friendly staff, good experience)"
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
                  submittingRating && { opacity: 0.6 },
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

  /* ── Header ── */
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

  /* ── KPI cards ── */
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
  kpiLabel: { color: "#64748B", fontWeight: "900", fontSize: 11 },
  kpiValue: {
    marginTop: 6,
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },

  /* ── Empty state ── */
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
  primaryButton: {
    marginTop: 12,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "900" },

  /* ── Shift card ── */
  card: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  businessName: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: "700",
    color: "#475569",
  },

  chipCompleted: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    borderColor: "#E2E8F0",
  },
  chipTextCompleted: { fontSize: 12, fontWeight: "900", color: "#334155" },

  /* ── Shift detail rows ── */
  detailsGrid: { marginTop: 12, gap: 6 },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailText: { color: "#475569", fontWeight: "700", fontSize: 13, flex: 1 },

  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 12 },

  /* ── Rating display ── */
  ratedSection: { gap: 6 },
  ratedStarsRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  ratedScoreText: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: "900",
    color: BLUE,
  },
  ratedComment: {
    fontSize: 13,
    color: "#475569",
    fontWeight: "700",
    fontStyle: "italic",
    lineHeight: 18,
  },

  /* ── Rate button ── */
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
  rateBtnText: { color: BLUE, fontWeight: "900", fontSize: 14 },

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
  ratingModalTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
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
  starBtn: { padding: 4 },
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
  ratingModalActions: { flexDirection: "row", gap: 12, marginTop: 20 },
  rateSubmitBtn: {
    flex: 1,
    backgroundColor: BLUE,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  rateSubmitBtnText: { color: "#FFFFFF", fontWeight: "900" },
  rateCancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  rateCancelBtnText: { color: "#475569", fontWeight: "900" },
});
