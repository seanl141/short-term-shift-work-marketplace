import { useCallback, useRef, useState } from "react";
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
});
