import { useCallback, useRef, useState } from "react";
import {
  Alert,
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Pressable,
  Modal,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Calendar } from "react-native-calendars";
import type { Shift } from "@shiftmarketplace/shared";
import { getShifts, workerCancelAcceptedShift } from "@/api/shifts";
import { auth } from "@/lib/firebase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

const BLUE = "#1D4ED8";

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
  const [markedDates, setMarkedDates] = useState<
    Record<string, { marked: boolean; dotColor: string }>
  >({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasAutoSelected = useRef(false);

  const router = useRouter();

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
        const data = await getShifts({ status: "accepted", limit: 100 });
        const myShifts = data.filter((s) => s.assignedWorkerId === uid);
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
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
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
        Alert.alert(
          "Too late to cancel",
          "You can only cancel more than 2 hours before the scheduled start.",
        );
        return;
      }
      setCancelModalShift(shift);
    },
    [loadShifts],
  );

  const closeCancelModal = useCallback(() => setCancelModalShift(null), []);
  const closeCancelSuccessModal = useCallback(
    () => setCancelSuccessShift(null),
    [],
  );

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
      Alert.alert("Error", msg);
    } finally {
      setCancellingShiftId(null);
    }
  }, [cancelModalShift, closeCancelModal, loadShifts]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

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
                  <Text style={styles.rateValue}>€{shift.hourlyRate}/hr</Text>
                </View>

                <Text style={styles.cardLabel}>Business</Text>
                <Text style={styles.cardValue}>
                  {shift.businessName || "—"}
                </Text>

                <Text style={styles.cardLabel}>Location</Text>
                <Text style={styles.cardValue}>{shift.location || "—"}</Text>

                <Text style={styles.cardLabel}>Time</Text>
                <Text style={styles.cardValue}>
                  {formatDateTime(shift.startTime, shift.endTime)}
                </Text>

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
                  <Text style={styles.cancelHint}>
                    Cancellation closes 2 hours before start.
                  </Text>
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
                    {formatDateTime(cancelModalShift.startTime, cancelModalShift.endTime)}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.cancelModalNote}>
              <Text style={styles.cancelModalNoteText}>
                You can only cancel more than 2 hours before the scheduled start.
                If you cancel, you will not be paid for this shift, and you
                won{"'"}t be able to apply for it again.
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
                  cancellingShiftId === cancelModalShift?.id && { opacity: 0.6 },
                ]}
                onPress={() => void handleConfirmCancelShift()}
                disabled={!cancelModalShift || cancellingShiftId === cancelModalShift?.id}
                accessibilityRole="button"
                accessibilityLabel="Cancel shift"
              >
                <Ionicons name="close-circle" size={18} color="#92400E" />
                <Text style={styles.cancelModalPrimaryBtnText}>
                  {cancellingShiftId === cancelModalShift?.id ? "Cancelling…" : "Cancel shift"}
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
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  cardTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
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
    fontSize: 15,
    color: "#0F172A",
    fontWeight: "700",
  },
  rateValue: {
    fontSize: 14,
    fontWeight: "900",
    color: BLUE,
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
