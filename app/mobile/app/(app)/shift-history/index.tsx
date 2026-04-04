import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import {
  AppTextNoticeModal,
  type TextNoticeTone,
} from "../../../components/AppTextNoticeModal";
import { RatingSubmittedModal } from "../../../components/RatingSubmittedModal";
import { chatIdForShift } from "../../../lib/chat";
import { auth } from "../../../lib/firebase";
import { useChatUnread } from "../../../lib/useChatUnread";

const BLUE = "#1D4ED8";

type HistoryFilterTab =
  | "all"
  | "completed"
  | "cancelled"
  | "excused"
  | "no_show";

const HISTORY_FILTER_TABS: { key: HistoryFilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "excused", label: "Excused" },
  { key: "no_show", label: "No-show" },
];

const NO_SHOW_INSTRUCTION_LEAD =
  "The business reported that you did not attend this shift. It stays in your history as a no-show.";

const NO_SHOW_INSTRUCTION_GUIDANCE =
  "Going forward, only take shifts you know you can work. If plans change, cancel as early as you can so someone else can cover—skipping a shift without a good reason hurts businesses and can make it harder for you to get future work.";

const NO_SHOW_INSTRUCTION_IF_WRONG =
  "If that isn’t correct, contact the business from Messages.";

/** Matches no-show modal eyebrow + primary action (warm amber, not app blue). */
const NO_SHOW_NOTICE_ACCENT = "#A16207";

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
  const uid = auth.currentUser?.uid ?? "";
  const { unreadChatIds } = useChatUnread(uid);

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
  const [ratingThanksOpen, setRatingThanksOpen] = useState(false);
  const [textNotice, setTextNotice] = useState<{
    title: string;
    message: string;
    tone: TextNoticeTone;
  } | null>(null);
  const [noShowInstructionShift, setNoShowInstructionShift] =
    useState<Shift | null>(null);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilterTab>("all");

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const load = useCallback(async (showSpinner: boolean) => {
    if (showSpinner) setLoading(true);
    try {
      const historyShifts = await getMyCompletedShifts();
      setShifts(historyShifts);

      const completedIds = historyShifts
        .filter((s) => s.status === "completed")
        .map((s) => s.id);
      if (completedIds.length > 0) {
        try {
          const ratings = await getBusinessRatingsForShifts(completedIds);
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
      setTextNotice({
        title: "Error",
        message: "Unable to load your shift history.",
        tone: "error",
      });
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

  const openBusinessChat = useCallback(
    (shift: Shift) => {
      const otherUid = shift.businessId?.trim() ?? "";
      if (!otherUid) {
        setTextNotice({
          title: "Unavailable",
          message:
            "We couldn’t find the business contact for this shift.",
          tone: "info",
        });
        return;
      }
      router.push({
        pathname: "/(app)/messages/new",
        params: {
          otherUid,
          shiftId: shift.id,
          shiftTitle: shift.title,
        },
      });
    },
    [router],
  );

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
      closeRateModal();
      setRatingThanksOpen(true);
      await load(false);
    } catch (err: unknown) {
      const msg = getCallableErrorMessage(err, "Failed to submit rating.");
      setTextNotice({
        title: "Error",
        message: msg,
        tone: "error",
      });
    } finally {
      setSubmittingRating(false);
    }
  }, [ratingModalShift, ratingStars, ratingComment, closeRateModal, load]);

  /* ── Computed values ── */
  const completedShifts = useMemo(
    () => shifts.filter((s) => s.status === "completed"),
    [shifts],
  );
  const noShowShifts = useMemo(
    () => shifts.filter((s) => s.status === "cancelled_no_show"),
    [shifts],
  );

  /** Employer-cancelled shifts only (excludes emergency excused). */
  const employerCancelledShifts = useMemo(
    () => shifts.filter((s) => s.status === "cancelled"),
    [shifts],
  );

  const excusedShifts = useMemo(
    () => shifts.filter((s) => s.status === "cancelled_by_worker_excused"),
    [shifts],
  );

  /** KPI: same total as before splitting the Cancelled filter — employer cancel + excused. */
  const kpiCancelledCount = useMemo(
    () => employerCancelledShifts.length + excusedShifts.length,
    [employerCancelledShifts, excusedShifts],
  );

  const filteredShifts = useMemo(() => {
    if (historyFilter === "all") return shifts;
    if (historyFilter === "completed")
      return shifts.filter((s) => s.status === "completed");
    if (historyFilter === "cancelled")
      return shifts.filter((s) => s.status === "cancelled");
    if (historyFilter === "excused")
      return shifts.filter((s) => s.status === "cancelled_by_worker_excused");
    return shifts.filter((s) => s.status === "cancelled_no_show");
  }, [shifts, historyFilter]);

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
          <Text style={styles.subtitle}>
            Completed shifts, cancellations, excused emergencies, and no-shows
          </Text>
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
            <Text style={styles.kpiLabel}>Completed</Text>
            <Text style={styles.kpiValue}>{completedShifts.length}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Cancelled</Text>
            <Text style={styles.kpiValue}>{kpiCancelledCount}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>No-show</Text>
            <Text style={styles.kpiValue}>{noShowShifts.length}</Text>
          </View>
        </View>

        {/* Shift list */}
        {shifts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No shift history yet</Text>
            <Text style={styles.emptyText}>
              Completed shifts, shifts cancelled by the employer before start,
              and no-show reports will appear here. You can rate businesses for
              completed shifts only.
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
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterTabRow}
            >
              {HISTORY_FILTER_TABS.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => setHistoryFilter(t.key)}
                  style={({ pressed }) => [
                    styles.filterTab,
                    historyFilter === t.key && styles.filterTabActive,
                    pressed && { opacity: 0.95 },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: historyFilter === t.key }}
                  accessibilityLabel={`Filter: ${t.label}`}
                >
                  <Text
                    style={[
                      styles.filterTabText,
                      historyFilter === t.key && styles.filterTabTextActive,
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {filteredShifts.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  {historyFilter === "completed"
                    ? "No completed shifts"
                    : historyFilter === "cancelled"
                      ? "No cancelled shifts"
                      : historyFilter === "excused"
                        ? "No excused shifts"
                        : "No no-show reports"}
                </Text>
                <Text style={styles.emptyText}>
                  {historyFilter === "completed"
                    ? "Nothing matches this filter. Try Cancelled, Excused, No-show, or All."
                    : historyFilter === "cancelled"
                      ? "Nothing matches this filter. Employer-cancelled shifts (before start) appear here. Excused emergencies have their own filter."
                      : historyFilter === "excused"
                        ? "Nothing matches this filter. When a business accepts your emergency exception, it appears here. Try Cancelled or All."
                        : "Nothing matches this filter. Try Completed or All."}
                </Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() => setHistoryFilter("all")}
                >
                  <Text style={styles.secondaryButtonText}>Show all</Text>
                </Pressable>
              </View>
            ) : (
              filteredShifts.map((shift) => {
            const existingRating = ratingsByShiftId[shift.id];
            const isNoShow = shift.status === "cancelled_no_show";
            const isEmployerCancelled = shift.status === "cancelled";
            const isExcusedEmergency =
              shift.status === "cancelled_by_worker_excused";

            let hoursWorked: number | null = null;
            if (shift.startTime && shift.endTime) {
              const start = new Date(shift.startTime).getTime();
              const end = new Date(shift.endTime).getTime();
              if (!Number.isNaN(start) && !Number.isNaN(end)) {
                hoursWorked = (end - start) / (1000 * 60 * 60);
              }
            }

            const wageDetailLine =
              `€${shift.hourlyRate}/hr` +
              (!isNoShow &&
              !isEmployerCancelled &&
              !isExcusedEmergency &&
              hoursWorked != null
                ? ` · ${hoursWorked.toFixed(1)}h · €${(hoursWorked * shift.hourlyRate).toFixed(2)}`
                : isNoShow || isEmployerCancelled || isExcusedEmergency
                  ? isExcusedEmergency
                    ? " · excused · 0% pay"
                    : " · not paid"
                  : "");
            const hasBusinessChat = Boolean(shift.businessId?.trim());

            return (
              <View
                key={shift.id}
                style={[
                  styles.card,
                  isNoShow && styles.cardNoShow,
                  isExcusedEmergency && styles.cardExcused,
                ]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {shift.title}
                    </Text>
                    <Text style={styles.businessName} numberOfLines={1}>
                      {shift.businessName ?? "Business"}
                    </Text>
                  </View>
                  {isNoShow ? (
                    <View style={styles.chipNoShow}>
                      <Text style={styles.chipTextNoShow}>No-Show</Text>
                    </View>
                  ) : isExcusedEmergency ? (
                    <View style={styles.chipExcused}>
                      <Text style={styles.chipTextExcused}>Excused</Text>
                    </View>
                  ) : isEmployerCancelled ? (
                    <View style={styles.chipCancelled}>
                      <Text style={styles.chipTextCancelled}>Cancelled</Text>
                    </View>
                  ) : (
                    <View style={styles.chipCompleted}>
                      <Text style={styles.chipTextCompleted}>Completed</Text>
                    </View>
                  )}
                </View>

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
                  <View style={styles.detailTimeWageBlock}>
                    <View style={styles.detailRow}>
                      <Ionicons
                        name="time-outline"
                        size={14}
                        color="#64748B"
                      />
                      <Text style={styles.detailText}>
                        {formatDateTime(shift.startTime)}
                        {shift.endTime
                          ? ` – ${formatDateTime(shift.endTime)}`
                          : ""}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Ionicons name="cash-outline" size={14} color="#64748B" />
                      <Text
                        style={[
                          styles.detailText,
                          hasBusinessChat
                            ? styles.detailTextBesideMessageIcon
                            : null,
                        ]}
                      >
                        {wageDetailLine}
                      </Text>
                    </View>
                    {hasBusinessChat ? (
                      <Pressable
                        style={({ pressed }) => [
                          styles.historyMessageIconBtn,
                          styles.historyMessageIconBetweenRows,
                          pressed && { opacity: 0.92 },
                        ]}
                        onPress={() => openBusinessChat(shift)}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel="Message business"
                      >
                        <View style={styles.historyMessageIconWrap}>
                          <Ionicons
                            name="chatbubble-ellipses-outline"
                            size={18}
                            color="#0F172A"
                          />
                          {uid &&
                          unreadChatIds.has(
                            chatIdForShift(shift.id, uid, shift.businessId),
                          ) ? (
                            <View style={styles.historyMessageUnreadDot} />
                          ) : null}
                        </View>
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                {isNoShow ? (
                  <>
                    <View style={[styles.divider, styles.dividerNoShow]} />
                    <View style={styles.noShowReportedRow}>
                      <Text style={styles.noShowMeta} numberOfLines={2}>
                        Reported on{" "}
                        {shift.workerNoShowReportedAt
                          ? formatDateTime(shift.workerNoShowReportedAt)
                          : "—"}
                      </Text>
                      <Pressable
                        style={({ pressed }) => [
                          styles.noShowInstructionIconBtn,
                          pressed && { opacity: 0.75 },
                        ]}
                        onPress={() => setNoShowInstructionShift(shift)}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="No-show instructions"
                      >
                        <Ionicons
                          name="information-circle-outline"
                          size={22}
                          color="#B45309"
                        />
                      </Pressable>
                    </View>
                    {shift.workerNoShowNote ? (
                      <>
                        <Text style={styles.noShowNoteLabel}>
                          Message from the business
                        </Text>
                        <Text style={styles.noShowNote}>
                          {shift.workerNoShowNote}
                        </Text>
                      </>
                    ) : null}
                  </>
                ) : isExcusedEmergency ? (
                  <>
                    <View style={styles.divider} />
                    <Text style={styles.excusedEmergencyMeta}>
                      The employer accepted your emergency exception. This
                      shift closed with no pay and does not count as a no-show.
                    </Text>
                  </>
                ) : isEmployerCancelled ? (
                  <>
                    <View style={styles.divider} />
                    <Text style={styles.employerCancelledMeta}>
                      The employer cancelled this shift before it started. You
                      were not paid for it.
                    </Text>
                  </>
                ) : (
                  <>
                    <View style={styles.divider} />
                    {existingRating ? (
                      <View style={styles.ratedSection}>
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
                  </>
                )}
              </View>
            );
              })
            )}
          </>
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

      <Modal
        visible={noShowInstructionShift !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setNoShowInstructionShift(null)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setNoShowInstructionShift(null)}
          accessibilityLabel="Dismiss"
        >
          <Pressable
            style={styles.instructionsModalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.instructionsModalHeader}>
              <View style={styles.instructionsModalTitleCol}>
                <Text style={styles.instructionsModalEyebrow}>
                  No-show notice
                </Text>
                <Text style={styles.instructionsModalTitle}>
                  What this means
                </Text>
                {noShowInstructionShift ? (
                  <Text
                    style={styles.instructionsModalShiftTitle}
                    numberOfLines={2}
                  >
                    {noShowInstructionShift.title}
                  </Text>
                ) : null}
              </View>
              <Pressable
                style={({ pressed }) => [
                  styles.instructionsModalClose,
                  pressed && { opacity: 0.75 },
                ]}
                onPress={() => setNoShowInstructionShift(null)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.instructionsModalIntro}>
              <Text style={styles.instructionsModalIntroLead}>
                {NO_SHOW_INSTRUCTION_LEAD}
              </Text>
              <Text style={styles.instructionsModalIntroBody}>
                {NO_SHOW_INSTRUCTION_GUIDANCE}
              </Text>
            </View>

            <View style={styles.instructionsModalCallout}>
              <Text style={styles.instructionsModalCalloutBody}>
                {NO_SHOW_INSTRUCTION_IF_WRONG}
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.instructionsModalGotIt,
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => setNoShowInstructionShift(null)}
              accessibilityRole="button"
              accessibilityLabel="Got it, dismiss"
            >
              <Text style={styles.instructionsModalGotItText}>Got it</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <RatingSubmittedModal
        visible={ratingThanksOpen}
        onDismiss={() => setRatingThanksOpen(false)}
      />

      <AppTextNoticeModal
        visible={textNotice !== null}
        title={textNotice?.title ?? ""}
        message={textNotice?.message ?? ""}
        tone={textNotice?.tone ?? "error"}
        onDismiss={() => setTextNotice(null)}
      />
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
    flexWrap: "wrap",
    gap: 12,
    marginTop: 6,
    marginBottom: 14,
  },
  kpiCard: {
    flexGrow: 1,
    minWidth: "28%",
    flexBasis: 0,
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
  secondaryButton: {
    marginTop: 12,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  secondaryButtonText: { color: "#0F172A", fontWeight: "900" },

  filterTabRow: {
    flexDirection: "row",
    gap: 10,
    paddingBottom: 4,
    marginBottom: 14,
    alignItems: "center",
  },
  filterTab: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  filterTabActive: {
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
  },
  filterTabText: { color: "#475569", fontWeight: "900", fontSize: 13 },
  filterTabTextActive: { color: BLUE },

  /* ── Shift card ── */
  card: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  cardNoShow: {
    backgroundColor: "#FDFCFB",
    borderColor: "#E8E2DC",
  },
  cardExcused: {
    backgroundColor: "#F8FAFC",
    borderColor: "#BFDBFE",
  },
  chipExcused: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    alignSelf: "flex-start",
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  chipTextExcused: {
    fontSize: 12,
    fontWeight: "900",
    color: "#1D4ED8",
  },
  excusedEmergencyMeta: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#1E40AF",
    lineHeight: 18,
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

  chipCancelled: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  chipTextCancelled: { fontSize: 12, fontWeight: "900", color: "#64748B" },

  employerCancelledMeta: {
    marginTop: 4,
    fontSize: 13,
    color: "#64748B",
    fontWeight: "700",
    lineHeight: 18,
  },

  chipNoShow: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    alignSelf: "flex-start",
    backgroundColor: "#FFF7ED",
    borderColor: "#FDBA74",
  },
  chipTextNoShow: { fontSize: 12, fontWeight: "900", color: "#B45309" },

  noShowReportedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 2,
  },
  noShowInstructionIconBtn: {
    padding: 4,
  },

  noShowMeta: {
    flex: 1,
    fontSize: 13,
    color: "#64748B",
    fontWeight: "700",
  },
  noShowNoteLabel: {
    marginTop: 12,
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

  /* ── Shift detail rows ── */
  detailsGrid: { marginTop: 12, gap: 6 },
  detailTimeWageBlock: {
    position: "relative",
    gap: 6,
  },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailText: { color: "#475569", fontWeight: "700", fontSize: 13, flex: 1 },
  detailTextBesideMessageIcon: { paddingRight: 48 },

  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 12 },
  dividerNoShow: { backgroundColor: "#E8E2DC" },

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

  historyMessageIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  historyMessageIconBetweenRows: {
    position: "absolute",
    right: 0,
    bottom: 0,
  },
  historyMessageIconWrap: {
    position: "relative",
  },
  historyMessageUnreadDot: {
    position: "absolute",
    right: -4,
    top: -4,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: "#EF4444",
    borderWidth: 2,
    borderColor: "#FFFFFF",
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

  instructionsModalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingVertical: 22,
    paddingHorizontal: 20,
    width: "100%",
    maxWidth: 360,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  instructionsModalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 18,
  },
  instructionsModalTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  instructionsModalEyebrow: {
    fontSize: 12,
    fontWeight: "800",
    color: NO_SHOW_NOTICE_ACCENT,
    marginBottom: 4,
  },
  instructionsModalTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  instructionsModalClose: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginTop: -2,
  },
  instructionsModalShiftTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 8,
    lineHeight: 20,
  },
  instructionsModalIntro: {
    gap: 12,
    marginBottom: 16,
  },
  instructionsModalIntroLead: {
    fontSize: 15,
    fontWeight: "800",
    color: "#292524",
    lineHeight: 22,
  },
  instructionsModalIntroBody: {
    fontSize: 15,
    fontWeight: "600",
    color: "#44403C",
    lineHeight: 22,
  },
  instructionsModalCallout: {
    backgroundColor: "#FDFCFB",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#E8E2DC",
  },
  instructionsModalCalloutBody: {
    fontSize: 15,
    fontWeight: "600",
    color: "#44403C",
    lineHeight: 22,
  },
  instructionsModalGotIt: {
    marginTop: 20,
    backgroundColor: NO_SHOW_NOTICE_ACCENT,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  instructionsModalGotItText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },
});
