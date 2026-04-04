import { Fragment, useCallback, useState, useRef } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import MapView, { Marker } from "react-native-maps";

import { getShiftDetails } from "../../../api/shiftDetails";
import {
  createApplication,
  getMyApplications,
  withdrawApplication,
} from "../../../api/applications";
import { auth } from "../../../lib/firebase";
import type { BusinessRating, ShiftDetails } from "@shiftmarketplace/shared";
import { dominantApplicationStatusForShift } from "@shiftmarketplace/shared";
import { getBusinessRatingsForBusiness } from "../../../api/ratings";
import { Modal } from "react-native";
import {
  AppTextNoticeModal,
  type TextNoticeTone,
} from "../../../components/AppTextNoticeModal";
import { ApplicationSubmittedModal } from "../../../components/ApplicationSubmittedModal";
import { WithdrawApplicationDialog } from "../../../components/WithdrawApplicationDialog";
import { WithdrawSuccessDialog } from "../../../components/WithdrawSuccessDialog";

const BLUE = "#1D4ED8";
const WITHDRAW_BTN_BG = "#FFFBEB";
const WITHDRAW_BTN_BORDER = "#FDE68A";
const WITHDRAW_BTN_ICON = "#B45309";
const WITHDRAW_BTN_PRESSED_BG = "#FEF3C7";

const statusLabel: Record<string, string> = {
  posted: "Open",
  accepted: "Filled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
  cancelled_no_show: "Worker no-show",
  cancelled_by_worker_excused: "Excused",
};

const formatTime = (iso: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getCallableErrorMessage = (error: unknown, fallback: string): string => {
  if (!error || typeof error !== "object") return fallback;
  const e = error as {
    message?: string;
    details?: unknown;
    code?: string;
  };

  if (e.details && typeof e.details === "string") return e.details;
  if (
    e.details &&
    typeof e.details === "object" &&
    e.details !== null &&
    "message" in e.details
  ) {
    return String((e.details as { message: string }).message);
  }
  if (typeof e.message === "string" && e.message.trim().length > 0) {
    return e.message;
  }
  if (typeof e.code === "string" && e.code.trim().length > 0) {
    return e.code;
  }

  return fallback;
};

function isNativeMapViewAvailable(): boolean {
  try {
    return Boolean(UIManager.getViewManagerConfig?.("AIRMap"));
  } catch {
    return false;
  }
}

export default function ShiftDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const userId = auth.currentUser?.uid ?? "";
  const markerRef = useRef<any>(null);

  const [details, setDetails] = useState<ShiftDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false);
  const [withdrawSuccessOpen, setWithdrawSuccessOpen] = useState(false);
  const [applySubmittedOpen, setApplySubmittedOpen] = useState(false);
  const [textNotice, setTextNotice] = useState<{
    title: string;
    message: string;
    tone: TextNoticeTone;
  } | null>(null);
  const [applicationStatus, setApplicationStatus] = useState<string | null>(
    null,
  );
  const [businessRatings, setBusinessRatings] = useState<
    BusinessRating[] | null
  >(null);
  const [businessRatingsLoading, setBusinessRatingsLoading] = useState(false);
  const [businessRatingsError, setBusinessRatingsError] = useState<
    string | null
  >(null);
  const [businessReviewsVisible, setBusinessReviewsVisible] = useState(false);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/shifts");
  };

  const loadDetails = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    try {
      const [data, myApps] = await Promise.all([
        getShiftDetails(id),
        getMyApplications(),
      ]);

      setDetails(data);

      try {
        setBusinessRatingsLoading(true);
        setBusinessRatingsError(null);
        const ratings = await getBusinessRatingsForBusiness(
          data.shift.businessId,
        );
        setBusinessRatings(ratings);
      } catch (err: unknown) {
        setBusinessRatingsError(
          getCallableErrorMessage(err, "Unable to load business reviews."),
        );
      } finally {
        setBusinessRatingsLoading(false);
      }

      const resolved = dominantApplicationStatusForShift(myApps, id);
      setApplicationStatus(resolved ?? null);
    } catch {
      setTextNotice({
        title: "Error",
        message: "Unable to load shift details.",
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void loadDetails();
    }, [loadDetails]),
  );

  const onApply = async () => {
    if (!id) return;
    setApplying(true);
    try {
      await createApplication({ shiftId: id });
      setApplicationStatus("pending");
      setApplySubmittedOpen(true);
    } catch (error: unknown) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message: string }).message)
          : "Unable to apply for this shift.";
      setTextNotice({
        title: "Error",
        message,
        tone: "error",
      });
    } finally {
      setApplying(false);
    }
  };

  const onWithdraw = () => {
    if (!id) return;
    setWithdrawDialogOpen(true);
  };

  const confirmWithdraw = useCallback(async () => {
    if (!id) return;
    setWithdrawing(true);
    try {
      await withdrawApplication({ shiftId: id });
      setApplicationStatus("withdrawn");
      setWithdrawDialogOpen(false);
      setWithdrawSuccessOpen(true);
    } catch (error: unknown) {
      setTextNotice({
        title: "Could not withdraw",
        message: getCallableErrorMessage(
          error,
          "Something went wrong. Please try again.",
        ),
        tone: "error",
      });
    } finally {
      setWithdrawing(false);
    }
  }, [id]);

  // ── Loading state ──────────────────────────────────────────────
  const textNoticeModal = (
    <AppTextNoticeModal
      visible={textNotice !== null}
      title={textNotice?.title ?? ""}
      message={textNotice?.message ?? ""}
      tone={textNotice?.tone ?? "error"}
      onDismiss={() => setTextNotice(null)}
    />
  );

  if (loading) {
    return (
      <Fragment>
        <SafeAreaView style={styles.safe}>
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={BLUE} />
          </View>
        </SafeAreaView>
        {textNoticeModal}
      </Fragment>
    );
  }

  // ── Error / not found ──────────────────────────────────────────
  if (!details) {
    return (
      <Fragment>
        <SafeAreaView style={styles.safe}>
          <View style={styles.centered}>
            <Text style={styles.errorText}>Shift not found.</Text>
            <Pressable style={styles.backButton} onPress={goBack}>
              <Text style={styles.backButtonText}>Go back</Text>
            </Pressable>
          </View>
        </SafeAreaView>
        {textNoticeModal}
      </Fragment>
    );
  }

  const { shift, business } = details;
  const coords = business.location;
  const canRenderNativeMap = isNativeMapViewAvailable();
  const blocksApply =
    applicationStatus === "pending" ||
    applicationStatus === "accepted" ||
    applicationStatus === "rejected" ||
    applicationStatus === "cancelled_by_worker" ||
    applicationStatus === "cancelled_by_worker_excused";
  const isRejected = applicationStatus === "rejected";
  const isBusinessCancelled = applicationStatus === "cancelled_by_business";
  const isWorkerCancelled = applicationStatus === "cancelled_by_worker";
  const isWorkerExcused =
    applicationStatus === "cancelled_by_worker_excused";
  const isOwnShift = shift.businessId === userId;

  const businessRatingStats = (() => {
    if (!businessRatings || businessRatings.length === 0) return null;
    const total = businessRatings.reduce((sum, r) => sum + (r.rating ?? 0), 0);
    const avg = total / businessRatings.length;
    if (!Number.isFinite(avg)) return null;
    return {
      average: avg,
      count: businessRatings.length,
    };
  })();

  const applyLabel = applying
    ? "Applying..."
    : isBusinessCancelled
      ? "Cancelled by employer"
        : isWorkerExcused
          ? "Excused · no pay"
        : isWorkerCancelled
          ? "Cancelled by you"
          : isRejected
            ? "Rejected"
            : applicationStatus === "pending"
              ? "Applied"
              : applicationStatus === "accepted"
                ? "Accepted"
                : "Apply for shift";

  // ── Main content ───────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={goBack}
            hitSlop={10}
            style={({ pressed }) => [
              styles.backIcon,
              pressed && { opacity: 0.9 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>

          <Text style={styles.headerTitle} numberOfLines={1}>
            Shift Details
          </Text>

          <View style={{ width: 42 }} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Title + Status chip */}
        <View style={styles.titleRow}>
          <Text style={styles.shiftTitle}>{shift.title}</Text>
          <Text style={styles.statusChip}>
            {statusLabel[shift.status] ?? shift.status}
          </Text>
        </View>

        {/* Business info card */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Business</Text>
          <Text style={styles.cardValue}>{business.name}</Text>

          {business.description ? (
            <>
              <Text style={[styles.cardLabel, { marginTop: 12 }]}>About</Text>
              <Text style={styles.cardValueLight}>{business.description}</Text>
            </>
          ) : null}

          {business.address ? (
            <>
              <Text style={[styles.cardLabel, { marginTop: 12 }]}>Address</Text>
              <Text style={styles.cardValueLight}>{business.address}</Text>
            </>
          ) : null}

          {/* Business rating: always show section so worker can see rating / reviews before applying */}
          <View style={{ marginTop: 12 }}>
            <Text style={styles.cardLabel}>Rating</Text>
            {businessRatingsLoading ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <ActivityIndicator size="small" color={BLUE} />
                <Text style={styles.cardValueLight}>Loading reviews…</Text>
              </View>
            ) : businessRatingsError ? (
              <Text style={styles.cardValueLight}>{businessRatingsError}</Text>
            ) : businessRatingStats ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 2 }}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Ionicons
                      key={n}
                      name={
                        businessRatingStats.average >= n - 0.25
                          ? "star"
                          : "star-outline"
                      }
                      size={16}
                      color={BLUE}
                    />
                  ))}
                </View>
                <Text style={styles.cardValueLight}>
                  {businessRatingStats.average.toFixed(1)} ·{" "}
                  {businessRatingStats.count} review
                  {businessRatingStats.count > 1 ? "s" : ""}
                </Text>
                <Pressable
                  style={({ pressed }) => [
                    {
                      marginLeft: "auto",
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                      backgroundColor: "#FFFFFF",
                    },
                    pressed && { opacity: 0.9 },
                  ]}
                  onPress={() => setBusinessReviewsVisible(true)}
                >
                  <Text
                    style={{
                      color: BLUE,
                      fontWeight: "800",
                      fontSize: 12,
                    }}
                  >
                    View reviews
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Text style={styles.cardValueLight}>No reviews yet</Text>
                <Pressable
                  style={({ pressed }) => [
                    {
                      marginLeft: "auto",
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                      backgroundColor: "#FFFFFF",
                    },
                    pressed && { opacity: 0.9 },
                  ]}
                  onPress={() => setBusinessReviewsVisible(true)}
                >
                  <Text
                    style={{
                      color: BLUE,
                      fontWeight: "800",
                      fontSize: 12,
                    }}
                  >
                    View reviews
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>

        {/* Map */}
        {coords && canRenderNativeMap ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Location</Text>
            <View style={styles.mapContainer}>
              <MapView
                style={styles.map}
                initialRegion={{
                  latitude: coords.latitude,
                  longitude: coords.longitude,
                  latitudeDelta: 0.005,
                  longitudeDelta: 0.005,
                }}
              >
                <Marker
                  coordinate={{
                    latitude: coords.latitude,
                    longitude: coords.longitude,
                  }}
                  title={business.name}
                  description={business.address ?? shift.location}
                  onLayout={() => {
                    // Small delay to ensure the map is ready before showing callout
                    setTimeout(() => {
                      markerRef.current?.showCallout();
                    }, 300);
                  }}
                  ref={markerRef}
                />
              </MapView>
            </View>
            <Text style={styles.locationText}>{shift.location}</Text>
          </View>
        ) : coords ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Location</Text>
            <Text style={styles.cardValueLight}>{shift.location}</Text>
            <Pressable
              style={({ pressed }) => [
                styles.openMapButton,
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => {
                const url = `https://www.google.com/maps/search/?api=1&query=${coords.latitude},${coords.longitude}`;
                void Linking.openURL(url);
              }}
            >
              <Ionicons name="navigate-outline" size={14} color={BLUE} />
              <Text style={styles.openMapButtonText}>Open in Maps</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Location</Text>
            <Text style={styles.cardValueLight}>{shift.location}</Text>
          </View>
        )}

        {/* Shift details card */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Schedule</Text>
          <Text style={styles.cardValue}>
            {formatTime(shift.startTime)}
            {shift.endTime ? ` — ${formatTime(shift.endTime)}` : ""}
          </Text>

          <Text style={[styles.cardLabel, { marginTop: 12 }]}>Hourly Rate</Text>
          <Text style={styles.rateText}>€{shift.hourlyRate}/hr</Text>

          {shift.description ? (
            <>
              <Text style={[styles.cardLabel, { marginTop: 12 }]}>
                Description
              </Text>
              <Text style={styles.cardValueLight}>{shift.description}</Text>
            </>
          ) : null}

          {shift.requiredSkills && shift.requiredSkills.length > 0 ? (
            <>
              <Text style={[styles.cardLabel, { marginTop: 12 }]}>
                Required Skills
              </Text>
              <View style={styles.skillsRow}>
                {shift.requiredSkills.map((skill) => (
                  <Text key={skill} style={styles.skillChip}>
                    {skill}
                  </Text>
                ))}
              </View>
            </>
          ) : null}
        </View>

        {/* Actions */}
        {!isOwnShift ? (
          <View style={styles.actionsRow}>
            <View style={styles.applyWithWithdrawSlot}>
              <Pressable
                style={[
                  styles.applyButton,
                  (blocksApply || applying) && styles.applyButtonDisabled,
                  (isRejected || isBusinessCancelled || isWorkerCancelled) &&
                    styles.applyButtonRejected,
                ]}
                onPress={onApply}
                disabled={blocksApply || applying}
              >
                <Text style={styles.applyButtonText}>{applyLabel}</Text>
              </Pressable>

              {applicationStatus === "pending" ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.withdrawIconButton,
                    pressed &&
                      !withdrawing && {
                        backgroundColor: WITHDRAW_BTN_PRESSED_BG,
                      },
                    withdrawing && { opacity: 0.8 },
                  ]}
                  onPress={onWithdraw}
                  disabled={withdrawing}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel="Withdraw application"
                >
                  {withdrawing ? (
                    <ActivityIndicator size="small" color={WITHDRAW_BTN_ICON} />
                  ) : (
                    <Ionicons
                      name="arrow-undo-outline"
                      size={22}
                      color={WITHDRAW_BTN_ICON}
                    />
                  )}
                </Pressable>
              ) : null}
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.messageButton,
                pressed && { opacity: 0.95 },
              ]}
              onPress={() =>
                router.push({
                  pathname: "/(app)/messages/new",
                  params: {
                    otherUid: shift.businessId,
                    shiftId: shift.id,
                    shiftTitle: shift.title,
                  },
                })
              }
            >
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={20}
                color="#0F172A"
              />
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
      <Modal
        visible={businessReviewsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBusinessReviewsVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setBusinessReviewsVisible(false)}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.reviewsModal}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.reviewsTitle}>Business reviews</Text>
            {businessRatingStats ? (
              <Text style={styles.reviewsSubtitle}>
                {businessRatingStats.average.toFixed(1)} / 5 ·{" "}
                {businessRatingStats.count} review
                {businessRatingStats.count > 1 ? "s" : ""}
              </Text>
            ) : null}

            <ScrollView
              style={styles.reviewsList}
              contentContainerStyle={styles.reviewsListContent}
              nestedScrollEnabled
              showsVerticalScrollIndicator
              persistentScrollbar
            >
              {businessRatings && businessRatings.length > 0 ? (
                businessRatings.map((r) => (
                  <View key={r.id} style={styles.reviewItem}>
                    <View style={styles.reviewStarsRow}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Ionicons
                          key={n}
                          name={r.rating >= n ? "star" : "star-outline"}
                          size={14}
                          color={BLUE}
                        />
                      ))}
                      <Text style={styles.reviewScore}>{r.rating}/5</Text>
                    </View>
                    {r.comment ? (
                      <Text style={styles.reviewComment}>{r.comment}</Text>
                    ) : null}
                  </View>
                ))
              ) : (
                <Text style={styles.noReviewsText}>No reviews yet.</Text>
              )}
            </ScrollView>

            <Pressable
              style={styles.reviewsCloseBtn}
              onPress={() => setBusinessReviewsVisible(false)}
            >
              <Text style={styles.reviewsCloseBtnText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <WithdrawApplicationDialog
        visible={withdrawDialogOpen}
        shiftTitle={details?.shift.title}
        loading={withdrawing}
        onClose={() => setWithdrawDialogOpen(false)}
        onConfirm={() => {
          void confirmWithdraw();
        }}
      />

      <WithdrawSuccessDialog
        visible={withdrawSuccessOpen}
        shiftTitle={details?.shift.title}
        onDismiss={() => setWithdrawSuccessOpen(false)}
      />

      <ApplicationSubmittedModal
        visible={applySubmittedOpen}
        onDismiss={() => setApplySubmittedOpen(false)}
      />

      {textNoticeModal}
    </SafeAreaView>
  );
}

// ── Styles ─────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  errorText: { fontSize: 16, fontWeight: "900", color: "#0F172A" },

  // Header
  header: {
    backgroundColor: BLUE,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    flex: 1,
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center",
  },
  backIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Scroll content
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },

  // Title row
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    gap: 12,
  },
  shiftTitle: {
    flex: 1,
    fontSize: 22,
    fontWeight: "900",
    color: "#0F172A",
  },
  statusChip: {
    fontSize: 12,
    fontWeight: "900",
    color: BLUE,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  // Cards
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    marginBottom: 12,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  cardValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  cardValueLight: {
    fontSize: 14,
    fontWeight: "600",
    color: "#475569",
    lineHeight: 20,
  },

  // Map
  mapContainer: {
    borderRadius: 12,
    overflow: "hidden",
    marginTop: 8,
    marginBottom: 8,
  },
  map: {
    width: "100%",
    height: 200,
  },
  locationText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    marginTop: 4,
  },
  openMapButton: {
    marginTop: 10,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  openMapButtonText: {
    color: BLUE,
    fontWeight: "900",
    fontSize: 12,
  },

  // Rate
  rateText: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },

  // Skills
  skillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  skillChip: {
    fontSize: 12,
    fontWeight: "800",
    color: BLUE,
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  // Actions
  actionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
    alignItems: "stretch",
  },
  applyWithWithdrawSlot: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
    minHeight: 48,
  },
  withdrawIconButton: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WITHDRAW_BTN_BORDER,
    backgroundColor: WITHDRAW_BTN_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  applyButton: {
    flex: 1,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  applyButtonDisabled: { opacity: 0.6 },
  applyButtonRejected: { backgroundColor: "#991b1b" },
  applyButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  messageButton: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  backButton: {
    marginTop: 16,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  reviewsModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 380,
    maxHeight: "80%",
  },
  reviewsTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  reviewsSubtitle: {
    marginTop: 4,
    color: "#64748B",
    fontWeight: "700",
  },
  reviewsList: {
    marginTop: 16,
    maxHeight: 320,
  },
  reviewsListContent: {
    paddingRight: 6,
  },
  reviewItem: {
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  reviewStarsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  reviewScore: {
    marginLeft: 4,
    color: BLUE,
    fontWeight: "800",
    fontSize: 13,
  },
  reviewComment: {
    marginTop: 4,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 18,
  },
  noReviewsText: {
    color: "#475569",
    fontWeight: "700",
  },
  reviewsCloseBtn: {
    marginTop: 16,
    backgroundColor: "#0F172A",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  reviewsCloseBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
});
