import { useCallback, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Pressable,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Calendar } from "react-native-calendars";
import type { Shift } from "@shiftmarketplace/shared";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getCalendarShifts,
  workerCancelAcceptedShift,
  submitWorkerEmergencyExceptionRequest,
  getPendingEmergencyExceptionRequestsForWorker,
  getEmergencyExceptionOutcomesForWorker,
} from "@/api/shifts";
import { chatIdForShift } from "@/lib/chat";
// import type { Shift } from "@/lib/shared";
// import { getShifts } from "@/api/shifts";
import { auth } from "@/lib/firebase";
import { useChatUnread } from "@/lib/useChatUnread";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  AppTextNoticeModal,
  type TextNoticeTone,
} from "@/components/AppTextNoticeModal";

const BLUE = "#1D4ED8";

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

const isCancelledStatus = (status?: string) => {
  const s = (status ?? "").trim().toLowerCase();
  return s === "cancelled" || s.startsWith("cancelled_");
};

const emergencyRejectedDismissedStorageKey = (workerUid: string) =>
  `worker:calendarEmergencyRejectedDismissed:${workerUid}`;

const formatDate = (iso: string) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IE", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

const formatTime = (iso: string) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IE", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDateTime = (startIso: string, endIso: string) => {
  const start = formatTime(startIso);
  const end = formatTime(endIso);
  return `${start} – ${end}`;
};

const EMERGENCY_REASON_MIN = 15;

export default function CalendarScreen() {
  const uid = auth.currentUser?.uid ?? "";
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [cancellingShiftId, setCancellingShiftId] = useState<string | null>(
    null,
  );
  const [cancelModalShift, setCancelModalShift] = useState<Shift | null>(null);
  const [cancelSuccessShift, setCancelSuccessShift] = useState<Shift | null>(
    null,
  );
  const [emergencyModalShift, setEmergencyModalShift] = useState<Shift | null>(
    null,
  );
  const [emergencyReason, setEmergencyReason] = useState("");
  const [emergencySubmitting, setEmergencySubmitting] = useState(false);
  const [emergencySuccessShift, setEmergencySuccessShift] =
    useState<Shift | null>(null);
  const [emergencyEditRequestId, setEmergencyEditRequestId] = useState<
    string | null
  >(null);
  const [pendingEmergencyByShiftId, setPendingEmergencyByShiftId] = useState<
    Record<string, { id: string; reason: string }>
  >({});
  /** Latest reviewed outcome per shift (API returns newest first). */
  const [emergencyDecidedByShiftId, setEmergencyDecidedByShiftId] = useState<
    Record<string, "accepted" | "rejected">
  >({});
  const [
    dismissedEmergencyRejectedShiftIds,
    setDismissedEmergencyRejectedShiftIds,
  ] = useState<string[]>([]);
  const [markedDates, setMarkedDates] = useState<
    Record<string, { marked: boolean; dotColor: string }>
  >({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasAutoSelected = useRef(false);
  const [textNotice, setTextNotice] = useState<{
    title: string;
    message: string;
    tone: TextNoticeTone;
  } | null>(null);

  const router = useRouter();
  const { unreadChatIds } = useChatUnread(uid);

  const loadShifts = useCallback(
    async (silent: boolean) => {
      if (!uid) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!silent) setLoading(true);
      else setRefreshing(true);

      try {
        try {
          const raw = await AsyncStorage.getItem(
            emergencyRejectedDismissedStorageKey(uid),
          );
          const ids = raw ? (JSON.parse(raw) as unknown) : [];
          setDismissedEmergencyRejectedShiftIds(
            Array.isArray(ids) ? ids.filter((v) => typeof v === "string") : [],
          );
        } catch {
          setDismissedEmergencyRejectedShiftIds([]);
        }

        const all = await getCalendarShifts();
        const myShifts = (all ?? [])
          .filter((s) => s && s.assignedWorkerId === uid)
          .filter((s) => !isCancelledStatus(s.status));
        setShifts(myShifts);

        const now = new Date();
        const markings: Record<string, { marked: boolean; dotColor: string }> =
          {};
        myShifts.forEach((shift) => {
          const date = shift.startTime.split("T")[0];
          const isUpcoming = new Date(shift.startTime) >= now;
          markings[date] = {
            marked: true,
            dotColor: isUpcoming ? BLUE : "#94A3B8",
          };
        });
        setMarkedDates(markings);

        let resolvedFromPending: Record<string, "accepted" | "rejected"> = {};
        try {
          const pendingBundle =
            await getPendingEmergencyExceptionRequestsForWorker();
          const pendingMap: Record<string, { id: string; reason: string }> = {};
          for (const r of pendingBundle.requests) {
            const sid = (r.shiftId ?? "").trim();
            if (sid) {
              pendingMap[sid] = { id: r.id, reason: r.reason };
            }
          }
          setPendingEmergencyByShiftId(pendingMap);
          resolvedFromPending = pendingBundle.resolvedByShiftId ?? {};
        } catch {
          setPendingEmergencyByShiftId({});
          resolvedFromPending = {};
        }

        try {
          const outcomeRows = await getEmergencyExceptionOutcomesForWorker();
          const decided: Record<string, "accepted" | "rejected"> = {};
          for (const o of outcomeRows) {
            const sid = (o.shiftId ?? "").trim();
            if (!sid || decided[sid]) continue;
            decided[sid] = o.status;
          }
          setEmergencyDecidedByShiftId({
            ...decided,
            ...resolvedFromPending,
          });
        } catch {
          setEmergencyDecidedByShiftId({ ...resolvedFromPending });
        }

        // Auto-select the nearest upcoming shift date on first load only
        if (!hasAutoSelected.current) {
          hasAutoSelected.current = true;
          const upcoming = myShifts
            .filter((s) => new Date(s.startTime) >= now)
            .sort(
              (a, b) =>
                new Date(a.startTime).getTime() -
                new Date(b.startTime).getTime(),
            );
          if (upcoming.length > 0) {
            setSelectedDate(upcoming[0].startTime.split("T")[0]);
          }
        }
      } catch {
        setShifts([]);
        setMarkedDates({});
        setPendingEmergencyByShiftId({});
        setEmergencyDecidedByShiftId({});
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [uid],
  );

  const dismissEmergencyRejected = useCallback(
    async (shiftId: string) => {
      const sid = (shiftId ?? "").trim();
      if (!sid || !uid) return;
      setDismissedEmergencyRejectedShiftIds((prev) => {
        if (prev.includes(sid)) return prev;
        const next = [...prev, sid];
        void AsyncStorage.setItem(
          emergencyRejectedDismissedStorageKey(uid),
          JSON.stringify(next),
        ).catch(() => {});
        return next;
      });
    },
    [uid],
  );

  useFocusEffect(
    useCallback(() => {
      void loadShifts(false);
    }, [loadShifts]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    void loadShifts(true);
  };

  const shiftsForSelectedDate = selectedDate
    ? shifts.filter((s) => s.startTime.startsWith(selectedDate))
    : [];

  const canCancelShift = (shift: Shift) => {
    const startMs = new Date(shift.startTime).getTime();
    if (Number.isNaN(startMs)) return false;
    return startMs - Date.now() >= 2 * 60 * 60 * 1000;
  };

  const confirmCancel = useCallback(
    (shift: Shift) => {
      if (!canCancelShift(shift)) {
        setTextNotice({
          title: "Too late to cancel",
          message:
            "You can only cancel more than 2 hours before the scheduled start.",
          tone: "warning",
        });
        return;
      }
      setCancelModalShift(shift);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loadShifts],
  );

  const closeCancelModal = useCallback(() => setCancelModalShift(null), []);
  const closeCancelSuccessModal = useCallback(
    () => setCancelSuccessShift(null),
    [],
  );

  const closeEmergencyModal = useCallback(() => {
    setEmergencyModalShift(null);
    setEmergencyReason("");
    setEmergencyEditRequestId(null);
  }, []);

  const openEmergencyModal = useCallback(
    (shift: Shift, existing?: { id: string; reason: string }) => {
      setEmergencyModalShift(shift);
      if (existing) {
        setEmergencyEditRequestId(existing.id);
        setEmergencyReason(existing.reason);
      } else {
        setEmergencyEditRequestId(null);
        setEmergencyReason("");
      }
    },
    [],
  );

  const closeEmergencySuccessModal = useCallback(
    () => setEmergencySuccessShift(null),
    [],
  );

  const handleSubmitEmergencyRequest = useCallback(async () => {
    if (!emergencyModalShift) return;
    const trimmed = emergencyReason.trim();
    if (trimmed.length < EMERGENCY_REASON_MIN) {
      setTextNotice({
        title: "Add a bit more detail",
        message: `Please write at least ${EMERGENCY_REASON_MIN} characters so the business can understand your situation.`,
        tone: "warning",
      });
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setTextNotice({
        title: "Sign in required",
        message: "You need to be signed in to submit this request.",
        tone: "info",
      });
      return;
    }
    setEmergencySubmitting(true);
    try {
      await user.getIdToken(true);
      const submittedFor = emergencyModalShift;
      const editingId = emergencyEditRequestId;
      const result = await submitWorkerEmergencyExceptionRequest({
        shiftId: emergencyModalShift.id,
        reason: trimmed,
        ...(editingId ? { requestId: editingId } : {}),
      });
      const shiftKey = (submittedFor.id ?? "").trim();
      setPendingEmergencyByShiftId((prev) => ({
        ...prev,
        [shiftKey]: { id: result.requestId, reason: trimmed },
      }));
      closeEmergencyModal();
      if (!result.updated) {
        setEmergencySuccessShift(submittedFor);
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      let msg =
        typeof e.message === "string" && e.message.trim().length > 0
          ? e.message.trim()
          : "Could not submit your request.";
      if (
        e.code === "functions/unauthenticated" ||
        msg.toLowerCase() === "unauthenticated"
      ) {
        msg =
          "Your login session is not valid for the server. Sign out, sign in again, then retry.";
      }
      setTextNotice({
        title: "Error",
        message: msg,
        tone: "error",
      });
    } finally {
      setEmergencySubmitting(false);
    }
  }, [
    emergencyModalShift,
    emergencyReason,
    emergencyEditRequestId,
    closeEmergencyModal,
  ]);

  const handleConfirmCancelShift = useCallback(async () => {
    if (!cancelModalShift) return;
    const shift = cancelModalShift;
    setCancellingShiftId(shift.id);
    try {
      await workerCancelAcceptedShift({ shiftId: shift.id });
      closeCancelModal();
      setCancelSuccessShift(shift);
      await loadShifts(false);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not cancel this shift.";
      setTextNotice({
        title: "Error",
        message: msg,
        tone: "error",
      });
    } finally {
      setCancellingShiftId(null);
    }
  }, [cancelModalShift, closeCancelModal, loadShifts]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const openBusinessChat = useCallback(
    (shift: Shift) => {
      const otherUid = shift.businessId?.trim() ?? "";
      if (!otherUid) {
        setTextNotice({
          title: "Unavailable",
          message: "We couldn’t find the business contact for this shift.",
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

  const onEmergencySuccessMessage = useCallback(() => {
    const s = emergencySuccessShift;
    if (!s) return;
    closeEmergencySuccessModal();
    openBusinessChat(s);
  }, [emergencySuccessShift, closeEmergencySuccessModal, openBusinessChat]);

  const shiftHasUnreadFromBusiness = useCallback(
    (shift: Shift) => {
      const bid = shift.businessId?.trim();
      if (!uid || !bid) return false;
      try {
        return unreadChatIds.has(chatIdForShift(shift.id, uid, bid));
      } catch {
        return false;
      }
    },
    [uid, unreadChatIds],
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={BLUE} />
        </View>
      </SafeAreaView>
    );
  }

  const calendarTheme = {
    backgroundColor: "#FFFFFF",
    calendarBackground: "#FFFFFF",
    todayTextColor: BLUE,
    selectedDayBackgroundColor: BLUE,
    selectedDayTextColor: "#FFFFFF",
    arrowColor: BLUE,
    monthTextColor: "#0F172A",
    dayTextColor: "#0F172A",
    textDayFontWeight: "600" as const,
    textMonthFontWeight: "900" as const,
    textDayHeaderFontWeight: "700" as const,
    textDayHeaderFontSize: 12,
    textMonthFontSize: 16,
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header (matches worker/business pages) */}
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          hitSlop={10}
          style={({ pressed }) => [
            styles.iconBackButton,
            pressed && { opacity: 0.92 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </Pressable>

        <View style={styles.headerTextBlock}>
          <Text style={styles.headerTitle}>My Shifts</Text>
          <Text style={styles.headerSub}>
            Tap a date to see your accepted shifts
          </Text>
        </View>
      </View>

      <View style={styles.calendarWrap}>
        <Calendar
          markedDates={markedDates}
          onDayPress={(day) => setSelectedDate(day.dateString)}
          theme={calendarTheme}
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {!selectedDate ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Select a date</Text>
            <Text style={styles.emptySub}>
              Choose a day on the calendar to see your shifts for that date.
            </Text>
          </View>
        ) : shiftsForSelectedDate.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>No shifts on this day</Text>
            <Text style={styles.emptySub}>
              You have no accepted shifts on{" "}
              {formatDate(selectedDate + "T12:00:00")}.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.sectionTitle}>
              {formatDate(selectedDate + "T12:00:00")} ·{" "}
              {shiftsForSelectedDate.length} shift
              {shiftsForSelectedDate.length !== 1 ? "s" : ""}
            </Text>

            {shiftsForSelectedDate.map((shift) => (
              <View key={shift.id} style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {shift.title}
                  </Text>
                  <View style={styles.cardHeaderRight}>
                    <Text style={styles.statusChip}>
                      {statusLabel[shift.status] ?? shift.status}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardMainRow}>
                  <View style={styles.cardLeftCol}>
                    <View style={styles.businessRow}>
                      <View style={styles.businessLeft}>
                        <Text style={styles.cardLabel}>Business</Text>
                        <Text style={styles.cardValue} numberOfLines={1}>
                          {shift.businessName || "—"}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.cardLabel}>Location</Text>
                    <Text style={styles.cardValue}>
                      {shift.location || "—"}
                    </Text>

                    <Text style={styles.cardLabel}>Time</Text>
                    <Text style={styles.cardValue}>
                      {formatDateTime(shift.startTime, shift.endTime)}
                    </Text>
                  </View>

                  <View style={styles.cardRightCol}>
                    <View style={styles.cardActionsRow}>
                      <Pressable
                        style={({ pressed }) => [
                          styles.infoBtn,
                          pressed && { opacity: 0.92 },
                        ]}
                        onPress={() =>
                          router.push({
                            pathname: "/shifts/[id]",
                            params: { id: shift.id },
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel="View shift details"
                      >
                        <Ionicons
                          name="information-circle-outline"
                          size={18}
                          color="#0F172A"
                        />
                      </Pressable>

                      <Pressable
                        style={({ pressed }) => [
                          styles.messageBtn,
                          pressed && { opacity: 0.92 },
                        ]}
                        onPress={() => openBusinessChat(shift)}
                        accessibilityRole="button"
                        accessibilityLabel="Message business"
                      >
                        <View style={styles.messageBtnIconWrap}>
                          <Ionicons
                            name="chatbubble-ellipses-outline"
                            size={18}
                            color="#0F172A"
                          />
                          {shiftHasUnreadFromBusiness(shift) ? (
                            <View style={styles.messageUnreadDot} />
                          ) : null}
                        </View>
                      </Pressable>
                    </View>
                  </View>
                </View>

                {canCancelShift(shift) ? (
                  <Pressable
                    style={({ pressed }) => [
                      styles.cancelBtn,
                      pressed && { opacity: 0.92 },
                      cancellingShiftId === shift.id && { opacity: 0.6 },
                    ]}
                    onPress={() => confirmCancel(shift)}
                    disabled={cancellingShiftId === shift.id}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel shift"
                  >
                    <Ionicons name="close-circle" size={18} color="#B45309" />
                    <Text style={styles.cancelBtnText}>
                      {cancellingShiftId === shift.id
                        ? "Cancelling…"
                        : "Cancel shift"}
                    </Text>
                  </Pressable>
                ) : (
                  <View style={styles.pastCancelBlock}>
                    <Text style={styles.cancelHint}>
                      Cancellation closes 2 hours before start.
                    </Text>
                    {(() => {
                      const shiftKey = (shift.id ?? "").trim();
                      const shiftEndMs = new Date(shift.endTime).getTime();
                      const shiftEnded =
                        Number.isNaN(shiftEndMs) || shiftEndMs <= Date.now();
                      const decided = emergencyDecidedByShiftId[shiftKey];
                      const pending = pendingEmergencyByShiftId[shiftKey];
                      const showEmergencyRow =
                        !shiftEnded ||
                        !!pending ||
                        decided === "rejected" ||
                        decided === "accepted";
                      if (!showEmergencyRow) return null;
                      if (decided === "rejected") {
                        if (
                          dismissedEmergencyRejectedShiftIds.includes(shiftKey)
                        ) {
                          return null;
                        }
                        return (
                          <View
                            style={styles.emergencyRejectedBar}
                            accessibilityRole="text"
                            accessibilityLabel="Emergency exception request rejected. You must complete this shift; otherwise you may be marked as a no-show."
                          >
                            <Ionicons
                              name="close-circle"
                              size={18}
                              color="#B91C1C"
                            />
                            <View style={styles.emergencyRejectedBarTextCol}>
                              <Text
                                style={styles.emergencyRejectedBarText}
                                numberOfLines={2}
                              >
                                Emergency exception request rejected
                              </Text>
                              <Text style={styles.emergencyRejectedBarSub}>
                                You must complete this shift; otherwise you may
                                be marked as a no-show.
                              </Text>
                            </View>
                            <Pressable
                              style={({ pressed }) => [
                                styles.emergencyRejectedDismissBtn,
                                pressed && { opacity: 0.88 },
                              ]}
                              onPress={() =>
                                void dismissEmergencyRejected(shift.id)
                              }
                              hitSlop={{
                                top: 10,
                                bottom: 10,
                                left: 6,
                                right: 6,
                              }}
                              accessibilityRole="button"
                              accessibilityLabel="Dismiss emergency rejection notice"
                            >
                              <Text style={styles.emergencyRejectedDismissText}>
                                Dismiss
                              </Text>
                            </Pressable>
                          </View>
                        );
                      }
                      if (decided === "accepted") {
                        return (
                          <View
                            style={styles.emergencyAcceptedNoticeBar}
                            accessibilityRole="text"
                            accessibilityLabel="Emergency exception accepted by the business."
                          >
                            <Ionicons
                              name="checkmark-circle"
                              size={18}
                              color="#166534"
                            />
                            <Text
                              style={styles.emergencyAcceptedNoticeBarText}
                              numberOfLines={2}
                            >
                              Emergency exception accepted
                            </Text>
                          </View>
                        );
                      }
                      if (pending) {
                        return (
                          <View style={styles.emergencySentBar}>
                            <Ionicons
                              name="medkit-outline"
                              size={18}
                              color={BLUE}
                            />
                            <Text
                              style={styles.emergencySentBarText}
                              numberOfLines={2}
                            >
                              Emergency exception request sent
                            </Text>
                            <Pressable
                              style={({ pressed }) => [
                                styles.emergencySentEditBtn,
                                pressed && { opacity: 0.88 },
                              ]}
                              onPress={() => openEmergencyModal(shift, pending)}
                              accessibilityRole="button"
                              accessibilityLabel="Edit emergency request"
                              hitSlop={8}
                            >
                              <Ionicons
                                name="create-outline"
                                size={18}
                                color={BLUE}
                              />
                            </Pressable>
                          </View>
                        );
                      }
                      if (!shiftEnded) {
                        return (
                          <Pressable
                            style={({ pressed }) => [
                              styles.emergencyBtn,
                              pressed && { opacity: 0.92 },
                            ]}
                            onPress={() => openEmergencyModal(shift)}
                            accessibilityRole="button"
                            accessibilityLabel="Emergency exception request"
                          >
                            <Ionicons
                              name="medkit-outline"
                              size={18}
                              color={BLUE}
                            />
                            <Text style={styles.emergencyBtnText}>
                              Emergency exception request
                            </Text>
                          </Pressable>
                        );
                      }
                      return null;
                    })()}
                  </View>
                )}
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <Modal
        visible={cancelModalShift !== null}
        transparent
        animationType="fade"
        onRequestClose={closeCancelModal}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeCancelModal}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.cancelModalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.cancelModalHeader}>
              <View style={styles.cancelModalIconCircle}>
                <Ionicons name="warning" size={22} color="#B45309" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.cancelModalTitle}>Cancel shift?</Text>
                {cancelModalShift ? (
                  <Text style={styles.cancelModalSub} numberOfLines={2}>
                    {cancelModalShift.title} ·{" "}
                    {formatDateTime(
                      cancelModalShift.startTime,
                      cancelModalShift.endTime,
                    )}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.cancelModalNote}>
              <Text style={styles.cancelModalNoteText}>
                You can only cancel more than 2 hours before the scheduled
                start. If you cancel, you will not be paid for this shift, and
                you won{"'"}t be able to apply for it again.
              </Text>
            </View>

            <View style={styles.cancelModalActions}>
              <Pressable
                style={styles.cancelModalSecondaryBtn}
                onPress={closeCancelModal}
                accessibilityRole="button"
                accessibilityLabel="Not now"
              >
                <Text style={styles.cancelModalSecondaryBtnText}>Not now</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.cancelModalPrimaryBtn,
                  cancellingShiftId === cancelModalShift?.id && {
                    opacity: 0.6,
                  },
                ]}
                onPress={() => void handleConfirmCancelShift()}
                disabled={
                  !cancelModalShift ||
                  cancellingShiftId === cancelModalShift?.id
                }
                accessibilityRole="button"
                accessibilityLabel="Cancel shift"
              >
                <Ionicons name="close-circle" size={18} color="#92400E" />
                <Text style={styles.cancelModalPrimaryBtnText}>
                  {cancellingShiftId === cancelModalShift?.id
                    ? "Cancelling…"
                    : "Cancel shift"}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={emergencyModalShift !== null}
        transparent
        animationType="fade"
        onRequestClose={closeEmergencyModal}
      >
        <KeyboardAvoidingView
          style={styles.emergencyModalKb}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={styles.modalOverlay}
            onPress={closeEmergencyModal}
            accessibilityLabel="Close"
          >
            <Pressable
              style={styles.emergencyModalCard}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.emergencyModalHeader}>
                <View style={styles.emergencyModalIconCircle}>
                  <Ionicons name="medkit-outline" size={22} color={BLUE} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.emergencyModalTitle}>
                    {emergencyEditRequestId
                      ? "Edit your request"
                      : "Emergency exception request"}
                  </Text>
                  {emergencyModalShift ? (
                    <Text style={styles.emergencyModalSub} numberOfLines={2}>
                      {emergencyModalShift.title} ·{" "}
                      {formatDateTime(
                        emergencyModalShift.startTime,
                        emergencyModalShift.endTime,
                      )}
                    </Text>
                  ) : null}
                </View>
              </View>

              <Text style={styles.emergencyModalLabel}>
                Explain why you cannot attend (min. {EMERGENCY_REASON_MIN}{" "}
                characters)
              </Text>
              <TextInput
                style={styles.emergencyModalInput}
                value={emergencyReason}
                onChangeText={setEmergencyReason}
                placeholder="E.g. sudden illness, family emergency, unsafe situation…"
                placeholderTextColor="#94A3B8"
                multiline
                textAlignVertical="top"
                editable={!emergencySubmitting}
                maxLength={2500}
              />

              <View style={styles.cancelModalActions}>
                <Pressable
                  style={styles.cancelModalSecondaryBtn}
                  onPress={closeEmergencyModal}
                  disabled={emergencySubmitting}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                >
                  <Text style={styles.cancelModalSecondaryBtnText}>Back</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.emergencyModalSubmitBtn,
                    (emergencyReason.trim().length < EMERGENCY_REASON_MIN ||
                      emergencySubmitting) && { opacity: 0.55 },
                  ]}
                  onPress={() => void handleSubmitEmergencyRequest()}
                  disabled={
                    emergencyReason.trim().length < EMERGENCY_REASON_MIN ||
                    emergencySubmitting
                  }
                  accessibilityRole="button"
                  accessibilityLabel={
                    emergencyEditRequestId ? "Save changes" : "Submit request"
                  }
                >
                  <Text style={styles.emergencyModalSubmitBtnText}>
                    {emergencySubmitting
                      ? emergencyEditRequestId
                        ? "Saving…"
                        : "Sending…"
                      : emergencyEditRequestId
                        ? "Save changes"
                        : "Submit request"}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={emergencySuccessShift !== null}
        transparent
        animationType="fade"
        onRequestClose={closeEmergencySuccessModal}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeEmergencySuccessModal}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.emergencySuccessCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.emergencySuccessHeader}>
              <View style={styles.emergencySuccessIconCircle}>
                <Ionicons name="checkmark-circle" size={26} color="#166534" />
              </View>
              <View style={styles.emergencySuccessHeaderText}>
                <Text style={styles.emergencySuccessTitle}>Request sent</Text>
                {emergencySuccessShift ? (
                  <Text style={styles.emergencySuccessSub} numberOfLines={2}>
                    {emergencySuccessShift.title} ·{" "}
                    {formatDateTime(
                      emergencySuccessShift.startTime,
                      emergencySuccessShift.endTime,
                    )}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.emergencySuccessNote}>
              <Text style={styles.emergencySuccessNoteLead}>
                The business can review your request in the app.
              </Text>
              <Text style={styles.emergencySuccessNoteText}>
                If you need to explain more or follow up, message them from
                here.
              </Text>
            </View>

            <View style={styles.emergencySuccessActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.emergencySuccessPrimaryBtn,
                  pressed && { opacity: 0.92 },
                ]}
                onPress={onEmergencySuccessMessage}
                accessibilityRole="button"
                accessibilityLabel="Message business"
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.emergencySuccessPrimaryBtnText}>
                  Message business
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.emergencySuccessSecondaryBtn,
                  pressed && { opacity: 0.92 },
                ]}
                onPress={closeEmergencySuccessModal}
                accessibilityRole="button"
                accessibilityLabel="Done"
              >
                <Text style={styles.emergencySuccessSecondaryBtnText}>
                  Done
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={cancelSuccessShift !== null}
        transparent
        animationType="fade"
        onRequestClose={closeCancelSuccessModal}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeCancelSuccessModal}
          accessibilityLabel="Close"
        >
          <Pressable
            style={styles.successModalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.successModalHeader}>
              <View style={styles.successModalIconCircle}>
                <Ionicons name="checkmark-circle" size={24} color="#166534" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.successModalTitle}>Shift cancelled</Text>
                {cancelSuccessShift ? (
                  <Text style={styles.successModalSub} numberOfLines={2}>
                    {cancelSuccessShift.title} ·{" "}
                    {formatDateTime(
                      cancelSuccessShift.startTime,
                      cancelSuccessShift.endTime,
                    )}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.successModalNote}>
              <Text style={styles.successModalNoteText}>
                This shift is now in your Shift History as Cancelled. You won
                {"'"}t be able to apply for it again.
              </Text>
            </View>

            <View style={styles.successModalActions}>
              <Pressable
                style={styles.successModalPrimaryBtn}
                onPress={closeCancelSuccessModal}
                accessibilityRole="button"
                accessibilityLabel="Done"
              >
                <Text style={styles.successModalPrimaryBtnText}>Done</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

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
  safe: {
    flex: 1,
    backgroundColor: "#F6F8FC",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBackButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  headerTextBlock: {
    flex: 1,
  },
  headerTitle: {
    color: "#0F172A",
    fontSize: 26,
    fontWeight: "900",
  },
  headerSub: {
    color: "#475569",
    marginTop: 4,
    fontSize: 14,
    fontWeight: "600",
  },

  calendarWrap: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },

  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#0F172A",
    marginBottom: 12,
  },

  emptyState: {
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  emptySub: {
    marginTop: 8,
    fontSize: 15,
    color: "#475569",
    lineHeight: 22,
    fontWeight: "600",
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 2,
  },
  cardTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  cardHeaderRight: {
    flexShrink: 0,
    alignItems: "flex-end",
    gap: 6,
  },
  statusChip: {
    fontSize: 13,
    fontWeight: "900",
    color: BLUE,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    alignSelf: "flex-end",
  },
  cardMainRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 12,
  },
  cardLeftCol: {
    flex: 1,
    minWidth: 0,
  },
  cardRightCol: {
    flexShrink: 0,
    alignItems: "flex-end",
    gap: 10,
  },
  businessRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 10,
  },
  businessLeft: {
    flex: 1,
    minWidth: 0,
  },
  cardActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  infoBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 14,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#64748B",
    marginTop: 10,
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  cardValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: "#0F172A",
    fontWeight: "700",
  },
  messageBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 14,
  },
  messageBtnIconWrap: {
    position: "relative",
  },
  messageUnreadDot: {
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
  cancelBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#F59E0B",
    borderRadius: 12,
    paddingVertical: 12,
  },
  cancelBtnText: { color: "#92400E", fontWeight: "900" },
  cancelHint: {
    marginTop: 10,
    color: "#64748B",
    fontWeight: "700",
    fontSize: 12,
  },
  pastCancelBlock: {
    marginTop: 4,
    gap: 10,
  },
  emergencySentBar: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 12,
  },
  emergencySentBarText: {
    flex: 1,
    minWidth: 0,
    color: BLUE,
    fontWeight: "900",
    fontSize: 14,
    lineHeight: 19,
  },
  emergencySentEditBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },
  emergencyRejectedBar: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
  },
  emergencyRejectedBarTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  emergencyRejectedBarText: {
    color: "#991B1B",
    fontWeight: "800",
    fontSize: 13,
    lineHeight: 18,
  },
  emergencyRejectedBarSub: {
    fontSize: 11,
    fontWeight: "600",
    color: "#B91C1C",
    lineHeight: 15,
    opacity: 0.92,
  },
  emergencyRejectedDismissBtn: {
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  emergencyRejectedDismissText: {
    color: "#B91C1C",
    fontWeight: "900",
    fontSize: 12,
  },
  emergencyAcceptedNoticeBar: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 12,
  },
  emergencyAcceptedNoticeBarText: {
    flex: 1,
    minWidth: 0,
    color: "#166534",
    fontWeight: "800",
    fontSize: 14,
    lineHeight: 19,
  },
  emergencyBtn: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 12,
  },
  emergencyBtnText: {
    flexShrink: 1,
    color: BLUE,
    fontWeight: "900",
    fontSize: 14,
    textAlign: "center",
  },

  emergencyModalKb: {
    flex: 1,
  },
  emergencyModalCard: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emergencyModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  emergencyModalIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(29, 78, 216, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  emergencyModalTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },
  emergencyModalSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  emergencyModalLabel: {
    marginTop: 14,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: "800",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  emergencyModalInput: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
    backgroundColor: "#F8FAFC",
  },
  emergencyModalSubmitBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    backgroundColor: BLUE,
    alignItems: "center",
  },
  emergencyModalSubmitBtnText: {
    fontWeight: "900",
    color: "#FFFFFF",
  },

  emergencySuccessCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: "#E8EDF3",
    shadowColor: "#0F172A",
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  emergencySuccessHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    paddingBottom: 16,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  emergencySuccessHeaderText: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2,
  },
  emergencySuccessIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#86EFAC",
  },
  emergencySuccessTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#0F172A",
    lineHeight: 28,
  },
  emergencySuccessSub: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
    lineHeight: 20,
  },
  emergencySuccessNote: {
    marginTop: 16,
    backgroundColor: "#F0FDF4",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  emergencySuccessNoteLead: {
    color: "#14532D",
    fontWeight: "900",
    fontSize: 14,
    lineHeight: 20,
  },
  emergencySuccessNoteText: {
    marginTop: 6,
    color: "#166534",
    fontWeight: "600",
    lineHeight: 21,
    fontSize: 14,
  },
  emergencySuccessActions: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
  },
  emergencySuccessSecondaryBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  emergencySuccessSecondaryBtnText: {
    fontWeight: "900",
    color: "#475569",
    fontSize: 16,
  },
  emergencySuccessPrimaryBtn: {
    flex: 3,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#166534",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  emergencySuccessPrimaryBtnText: {
    fontWeight: "900",
    color: "#FFFFFF",
    fontSize: 15,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  cancelModalCard: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cancelModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cancelModalIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F59E0B",
  },
  cancelModalTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },
  cancelModalSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  cancelModalNote: {
    marginTop: 14,
    backgroundColor: "#FFFBEB",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  cancelModalNoteText: {
    color: "#92400E",
    fontWeight: "700",
    lineHeight: 18,
    fontSize: 13,
  },
  cancelModalActions: {
    marginTop: 14,
    flexDirection: "row",
    gap: 12,
  },
  cancelModalSecondaryBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
  },
  cancelModalSecondaryBtnText: {
    fontWeight: "900",
    color: "#0F172A",
  },
  cancelModalPrimaryBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#F59E0B",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  cancelModalPrimaryBtnText: {
    fontWeight: "900",
    color: "#92400E",
  },

  successModalCard: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  successModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  successModalIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#86EFAC",
  },
  successModalTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },
  successModalSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  successModalNote: {
    marginTop: 14,
    backgroundColor: "#FFFBEB",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  successModalNoteText: {
    color: "#92400E",
    fontWeight: "700",
    lineHeight: 18,
    fontSize: 13,
  },
  successModalActions: {
    marginTop: 14,
    flexDirection: "row",
  },
  successModalPrimaryBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    backgroundColor: "#0F172A",
    alignItems: "center",
  },
  successModalPrimaryBtnText: {
    fontWeight: "900",
    color: "#FFFFFF",
  },
});
