import { useCallback, useState, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import MapView, { Marker, Callout } from "react-native-maps";

import { getShiftDetails } from "../../../api/shiftDetails";
import {
  createApplication,
  getMyApplications,
} from "../../../api/applications";
import { auth } from "../../../lib/firebase";
import type { ShiftDetails } from "@shiftmarketplace/shared";

const BLUE = "#1D4ED8";

const statusLabel: Record<string, string> = {
  posted: "Open",
  accepted: "Filled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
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

export default function ShiftDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const userId = auth.currentUser?.uid ?? "";
  const markerRef = useRef<any>(null);

  const [details, setDetails] = useState<ShiftDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [applicationStatus, setApplicationStatus] = useState<string | null>(
    null,
  );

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

      // Check if the worker already applied to this shift
      const existing = myApps.find((a) => a.shiftId === id);
      if (existing) {
        setApplicationStatus(existing.status);
      }
    } catch {
      Alert.alert("Error", "Unable to load shift details.");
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
      Alert.alert(
        "Applied",
        "Your application has been submitted. The business will review it.",
      );
    } catch (error: unknown) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message: string }).message)
          : "Unable to apply for this shift.";
      Alert.alert("Error", message);
    } finally {
      setApplying(false);
    }
  };

  // ── Loading state ──────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={BLUE} />
        </View>
      </SafeAreaView>
    );
  }

  // ── Error / not found ──────────────────────────────────────────
  if (!details) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <Text style={styles.errorText}>Shift not found.</Text>
          <Pressable style={styles.backButton} onPress={goBack}>
            <Text style={styles.backButtonText}>Go back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const { shift, business } = details;
  const coords = business.location;
  const hasApplied = applicationStatus != null;
  const isRejected = applicationStatus === "rejected";
  const isOwnShift = shift.businessId === userId;

  const applyLabel = applying
    ? "Applying..."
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
        </View>

        {/* Map */}
        {coords ? (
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
            <Pressable
              style={[
                styles.applyButton,
                (hasApplied || applying) && styles.applyButtonDisabled,
                isRejected && styles.applyButtonRejected,
              ]}
              onPress={onApply}
              disabled={hasApplied || applying}
            >
              <Text style={styles.applyButtonText}>{applyLabel}</Text>
            </Pressable>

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
  },
  applyButton: {
    flex: 1,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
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
});
