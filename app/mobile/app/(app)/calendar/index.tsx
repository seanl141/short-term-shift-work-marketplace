import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Calendar } from "react-native-calendars";
import type { Shift } from "@shiftmarketplace/shared";
import { getShifts } from "@/api/shifts";
import { auth } from "@/lib/firebase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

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
  const [markedDates, setMarkedDates] = useState<
    Record<string, { marked: boolean; dotColor: string }>
  >({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

        const markings: Record<string, { marked: boolean; dotColor: string }> =
          {};
        myShifts.forEach((shift) => {
          const date = shift.startTime.split("T")[0];
          markings[date] = { marked: true, dotColor: "#0f766e" };
        });
        setMarkedDates(markings);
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

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      </SafeAreaView>
    );
  }

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerTextBlock}>
          <Text style={styles.headerTitle}>My shifts</Text>
          <Text style={styles.headerSub}>
            Tap a date to see your accepted shifts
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
      <View style={styles.calendarWrap}>
        <Calendar
          markedDates={markedDates}
          onDayPress={(day) => setSelectedDate(day.dateString)}
          theme={{
            todayTextColor: "#0f766e",
            selectedDayBackgroundColor: "#0f766e",
            selectedDayTextColor: "#fff",
            arrowColor: "#0f766e",
            monthTextColor: "#1d1c1a",
            textDayFontWeight: "500",
            textMonthFontWeight: "700",
          }}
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
                <Text style={styles.cardTitle}>{shift.title}</Text>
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
                <View style={styles.rateRow}>
                  <Text style={styles.rateLabel}>Rate</Text>
                  <Text style={styles.rateValue}>€{shift.hourlyRate}/hr</Text>
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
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
    color: "rgba(255,255,255,0.85)",
    marginTop: 4,
    fontSize: 14,
  },
  calendarWrap: {
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    overflow: "hidden",
    paddingVertical: 8,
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
    fontWeight: "700",
    color: "#1d1c1a",
    marginBottom: 12,
  },
  emptyState: {
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1d1c1a",
  },
  emptySub: {
    marginTop: 8,
    fontSize: 15,
    color: "#5b554f",
    lineHeight: 22,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1d1c1a",
    marginBottom: 12,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5b554f",
    marginTop: 10,
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cardValue: {
    fontSize: 15,
    color: "#1d1c1a",
  },
  rateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#ece6df",
  },
  rateLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5b554f",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  rateValue: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0f766e",
  },
});
