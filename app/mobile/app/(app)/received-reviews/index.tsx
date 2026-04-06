import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type {
  BusinessRating,
  Shift,
  ShiftRating,
  UserProfile,
} from "@shiftmarketplace/shared";
import { auth } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";
import {
  getBusinessRatingsForBusiness,
  getWorkerRatingsForWorker,
} from "../../../api/ratings";
import { getShiftsByIds } from "../../../api/shifts";
import { AppTextNoticeModal } from "../../../components/AppTextNoticeModal";

const BLUE = "#1D4ED8";

const formatDate = (iso: string) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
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

const shortId = (id: string) => {
  const v = (id ?? "").trim();
  if (v.length <= 14) return v || "—";
  return `${v.slice(0, 6)}…${v.slice(-4)}`;
};

function StarRow({ rating }: { rating: number }) {
  const r = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <View style={styles.starsRow}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons
          key={n}
          name={r >= n ? "star" : "star-outline"}
          size={16}
          color={r >= n ? BLUE : "#CBD5E1"}
        />
      ))}
      <Text style={styles.starsText}>{r}/5</Text>
    </View>
  );
}

export default function ReceivedReviewsScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workerRatings, setWorkerRatings] = useState<ShiftRating[]>([]);
  const [businessRatings, setBusinessRatings] = useState<BusinessRating[]>([]);
  const [counterpartyById, setCounterpartyById] = useState<
    Record<string, UserProfile>
  >({});
  const [shiftById, setShiftById] = useState<Record<string, Shift>>({});

  const [starFilter, setStarFilter] = useState<number | null>(null); // null = all
  const [commentOnly, setCommentOnly] = useState(false);
  const [sort, setSort] = useState<"newest" | "oldest" | "highest" | "lowest">(
    "newest",
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [loadErrorOpen, setLoadErrorOpen] = useState(false);

  const isWorker = profile?.role === "worker";
  const isBusiness = profile?.role === "business";

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (!uid) {
        router.replace("/(auth)/login");
        return;
      }

      if (showSpinner) setLoading(true);
      try {
        const me = await getUserProfile(uid);
        if (!me?.role) {
          router.replace("/(app)/home");
          return;
        }
        setProfile(me);

        if (me.role === "worker") {
          const ratings = await getWorkerRatingsForWorker(uid);
          setWorkerRatings(ratings);
          setBusinessRatings([]);

          try {
            const shiftIds = Array.from(
              new Set(ratings.map((r) => r.shiftId).filter(Boolean)),
            );
            const shifts = await getShiftsByIds(shiftIds);
            const map: Record<string, Shift> = {};
            for (const s of shifts) map[s.id] = s;
            setShiftById(map);
          } catch {
            setShiftById({});
          }

          const businessIds = Array.from(
            new Set(ratings.map((r) => r.businessId).filter(Boolean)),
          );
          const items = await Promise.all(
            businessIds.map(async (id) => ({
              id,
              profile: await getUserProfile(id),
            })),
          );
          const map: Record<string, UserProfile> = {};
          for (const it of items) if (it.profile) map[it.id] = it.profile;
          setCounterpartyById(map);
          return;
        }

        const ratings = await getBusinessRatingsForBusiness(uid);
        setBusinessRatings(ratings);
        setWorkerRatings([]);

        try {
          const shiftIds = Array.from(
            new Set(ratings.map((r) => r.shiftId).filter(Boolean)),
          );
          const shifts = await getShiftsByIds(shiftIds);
          const map: Record<string, Shift> = {};
          for (const s of shifts) map[s.id] = s;
          setShiftById(map);
        } catch {
          setShiftById({});
        }

        const workerIds = Array.from(
          new Set(ratings.map((r) => r.workerId).filter(Boolean)),
        );
        const items = await Promise.all(
          workerIds.map(async (id) => ({
            id,
            profile: await getUserProfile(id),
          })),
        );
        const map: Record<string, UserProfile> = {};
        for (const it of items) if (it.profile) map[it.id] = it.profile;
        setCounterpartyById(map);
      } catch {
        setLoadErrorOpen(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router, uid],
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

  const ratings = (isWorker ? workerRatings : businessRatings) as (
    | ShiftRating
    | BusinessRating
  )[];

  const filteredRatings = useMemo(() => {
    let list = ratings.slice();

    if (starFilter != null) {
      list = list.filter((r) => Math.round(r.rating) === starFilter);
    }

    if (commentOnly) {
      list = list.filter(
        (r) => typeof r.comment === "string" && r.comment.trim().length > 0,
      );
    }

    const toTime = (iso: string) => {
      const t = Date.parse(iso);
      return Number.isNaN(t) ? 0 : t;
    };

    list.sort((a, b) => {
      if (sort === "highest") return (b.rating ?? 0) - (a.rating ?? 0);
      if (sort === "lowest") return (a.rating ?? 0) - (b.rating ?? 0);
      const at = toTime(a.createdAt);
      const bt = toTime(b.createdAt);
      return sort === "oldest" ? at - bt : bt - at;
    });

    return list;
  }, [commentOnly, ratings, sort, starFilter]);

  const average = useMemo(() => {
    if (filteredRatings.length === 0) return null;
    const sum = filteredRatings.reduce(
      (acc, r) => acc + (typeof r.rating === "number" ? r.rating : 0),
      0,
    );
    return sum / filteredRatings.length;
  }, [filteredRatings]);

  const title = isBusiness ? "Received Reviews" : "Received Reviews";
  const subtitle = isBusiness
    ? "What workers said after shifts"
    : "What businesses said after shifts";

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (starFilter != null) parts.push(`${starFilter}★`);
    if (commentOnly) parts.push("With comment");
    if (sort !== "newest") {
      parts.push(
        sort === "oldest"
          ? "Oldest"
          : sort === "highest"
            ? "Highest"
            : "Lowest",
      );
    }
    return parts.length ? parts.join(" · ") : "All";
  }, [commentOnly, sort, starFilter]);

  const hasActiveFilters =
    starFilter != null || commentOnly || sort !== "newest";

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BLUE} />
          <Text style={styles.loadingText}>Loading reviews…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!profile?.role) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>No account role set</Text>
          <Text style={styles.emptyText}>
            Complete onboarding to view reviews.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && { opacity: 0.95 },
            ]}
            onPress={() => router.replace("/(onboarding)/role")}
          >
            <Text style={styles.primaryButtonText}>Complete setup</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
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
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Showing</Text>
            <Text style={styles.kpiValue}>
              {filteredRatings.length}/{ratings.length}
            </Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Average (filtered)</Text>
            <Text style={styles.kpiValue}>
              {average == null ? "—" : average.toFixed(1)}
            </Text>
          </View>
        </View>

        <View style={styles.filtersCard}>
          <Pressable
            onPress={() => setFilterOpen(true)}
            style={({ pressed }) => [
              styles.filterButton,
              pressed && { opacity: 0.97 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open filters"
          >
            <View style={styles.filterIconWrap}>
              <Ionicons name="options-outline" size={18} color="#0F172A" />
              {hasActiveFilters ? <View style={styles.activeDot} /> : null}
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.filterButtonTopRow}>
                <Text style={styles.filterButtonTitle}>Filters</Text>
                <View style={styles.filterRightRow}>
                  {hasActiveFilters ? (
                    <Pressable
                      onPress={() => {
                        setStarFilter(null);
                        setCommentOnly(false);
                        setSort("newest");
                      }}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.clearInline,
                        pressed && { opacity: 0.8 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Clear filters"
                    >
                      <Text style={styles.clearInlineText}>Clear</Text>
                    </Pressable>
                  ) : null}

                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>
                      {filteredRatings.length}/{ratings.length}
                    </Text>
                  </View>

                  <Ionicons name="chevron-down" size={18} color="#64748B" />
                </View>
              </View>

              <Text style={styles.filterButtonSub} numberOfLines={1}>
                {activeFilterSummary}
              </Text>
            </View>
          </Pressable>
        </View>

        <Modal
          visible={filterOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setFilterOpen(false)}
        >
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setFilterOpen(false)}
            accessibilityLabel="Close filters"
          >
            <Pressable
              style={styles.modalCard}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Filters</Text>
                <Pressable
                  onPress={() => setFilterOpen(false)}
                  style={({ pressed }) => [
                    styles.closeBtn,
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Ionicons name="close" size={18} color="#0F172A" />
                </Pressable>
              </View>

              <Text style={styles.sectionLabel}>Rating</Text>
              <View style={styles.chipsWrap}>
                <Pressable
                  onPress={() => setStarFilter(null)}
                  style={({ pressed }) => [
                    styles.chip,
                    starFilter == null && styles.chipActive,
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      starFilter == null && styles.chipTextActive,
                    ]}
                  >
                    All
                  </Text>
                </Pressable>
                {[5, 4, 3, 2, 1].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setStarFilter(n)}
                    style={({ pressed }) => [
                      styles.chip,
                      starFilter === n && styles.chipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        starFilter === n && styles.chipTextActive,
                      ]}
                    >
                      {n}★
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>Comment</Text>
              <Pressable
                onPress={() => setCommentOnly((v) => !v)}
                style={({ pressed }) => [
                  styles.rowToggle,
                  pressed && { opacity: 0.95 },
                ]}
              >
                <Text style={styles.rowToggleText}>With comment only</Text>
                <View style={[styles.pill, commentOnly && styles.pillOn]}>
                  <Text
                    style={[styles.pillText, commentOnly && styles.pillTextOn]}
                  >
                    {commentOnly ? "On" : "Off"}
                  </Text>
                </View>
              </Pressable>

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>Sort</Text>
              <View style={styles.chipsWrap}>
                {(
                  [
                    ["newest", "Newest"],
                    ["oldest", "Oldest"],
                    ["highest", "Highest"],
                    ["lowest", "Lowest"],
                  ] as const
                ).map(([k, label]) => (
                  <Pressable
                    key={k}
                    onPress={() => setSort(k)}
                    style={({ pressed }) => [
                      styles.chip,
                      sort === k && styles.chipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sort === k && styles.chipTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.modalFooter}>
                <Pressable
                  onPress={() => {
                    setStarFilter(null);
                    setCommentOnly(false);
                    setSort("newest");
                  }}
                  style={({ pressed }) => [
                    styles.clearBtn,
                    pressed && { opacity: 0.95 },
                  ]}
                >
                  <Text style={styles.clearBtnText}>Clear</Text>
                </Pressable>
                <Pressable
                  onPress={() => setFilterOpen(false)}
                  style={({ pressed }) => [
                    styles.applyBtn,
                    pressed && { opacity: 0.95 },
                  ]}
                >
                  <Text style={styles.applyBtnText}>Done</Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        {ratings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No reviews yet</Text>
            <Text style={styles.emptyText}>
              After you complete shifts, the other party can leave feedback and
              it will show up here.
            </Text>
          </View>
        ) : filteredRatings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No matches</Text>
            <Text style={styles.emptyText}>
              Try adjusting your filters to see more reviews.
            </Text>
          </View>
        ) : (
          filteredRatings.map((r) => {
            const counterpartyId = isWorker
              ? (r as ShiftRating).businessId
              : (r as BusinessRating).workerId;
            const counterparty = counterpartyId
              ? counterpartyById[counterpartyId]
              : undefined;
            const counterpartyName =
              (isWorker
                ? counterparty?.businessName
                : counterparty?.fullName) ??
              counterparty?.fullName ??
              "Unknown";

            const shift = shiftById[r.shiftId];
            const shiftTitle =
              typeof shift?.title === "string" && shift.title.trim().length > 0
                ? shift.title.trim()
                : `Shift ${shortId(r.shiftId)}`;

            return (
              <View key={r.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {isWorker ? "Business feedback" : "Worker feedback"}
                    </Text>
                    <Text style={styles.counterparty} numberOfLines={1}>
                      {counterpartyName}
                    </Text>
                    <Pressable
                      onPress={() =>
                        router.push(
                          `/(app)/shifts/${encodeURIComponent(r.shiftId)}`,
                        )
                      }
                      accessibilityRole="button"
                      accessibilityLabel="Open shift details"
                      style={({ pressed }) => [
                        styles.shiftLinkRow,
                        pressed && { opacity: 0.9 },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.metaTitle} numberOfLines={1}>
                          {shiftTitle}
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color="#64748B"
                      />
                    </Pressable>
                  </View>
                  <Text style={styles.date}>{formatDate(r.createdAt)}</Text>
                </View>

                <View style={styles.divider} />

                <StarRow rating={r.rating} />

                {r.comment ? (
                  <Text style={styles.comment} numberOfLines={6}>
                    “{r.comment}”
                  </Text>
                ) : (
                  <Text style={styles.noComment}>No written feedback.</Text>
                )}
              </View>
            );
          })
        )}

        <View style={{ height: 20 }} />
      </ScrollView>

      <AppTextNoticeModal
        visible={loadErrorOpen}
        title="Error"
        message="Unable to load your received reviews."
        tone="error"
        onDismiss={() => setLoadErrorOpen(false)}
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

  kpiRow: { flexDirection: "row", gap: 12, marginTop: 6, marginBottom: 14 },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 12,
  },
  kpiLabel: { color: "#64748B", fontWeight: "900", fontSize: 11 },
  kpiValue: { marginTop: 6, fontSize: 20, fontWeight: "900", color: "#0F172A" },

  emptyCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
  },
  emptyTitle: {
    fontWeight: "900",
    color: "#0F172A",
    fontSize: 16,
    textAlign: "center",
  },
  emptyText: {
    marginTop: 8,
    color: "#475569",
    lineHeight: 20,
    fontWeight: "700",
    textAlign: "center",
  },
  primaryButton: {
    marginTop: 12,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: "center",
  },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "900" },

  card: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: "900", color: "#0F172A" },
  counterparty: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: "800",
    color: "#475569",
  },
  metaTitle: {
    marginTop: 4,
    color: "#334155",
    fontWeight: "900",
    fontSize: 13,
  },
  meta: { marginTop: 4, color: "#64748B", fontWeight: "700", fontSize: 12 },
  date: { color: "#64748B", fontWeight: "800", fontSize: 12 },
  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 12 },
  shiftLinkRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  filtersCard: {
    marginTop: 2,
    marginBottom: 12,
  },
  filterLabel: {
    color: "#64748B",
    fontWeight: "900",
    fontSize: 12,
    marginRight: 2,
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  filterIconWrap: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  activeDot: {
    position: "absolute",
    right: -1,
    top: -1,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: BLUE,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  filterButtonTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  filterButtonTitle: { fontWeight: "900", color: "#0F172A", fontSize: 14 },
  filterRightRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  countBadge: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  countBadgeText: { fontWeight: "900", color: "#334155", fontSize: 12 },
  filterButtonSub: {
    marginTop: 2,
    color: "#64748B",
    fontWeight: "800",
    fontSize: 11,
  },
  clearInline: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "transparent",
  },
  clearInlineText: { fontWeight: "900", color: BLUE, fontSize: 12 },
  chip: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
  },
  chipActive: { backgroundColor: BLUE, borderColor: BLUE },
  chipText: { fontWeight: "900", color: "#0F172A", fontSize: 12 },
  chipTextActive: { color: "#FFFFFF" },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
    padding: 16,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  modalTitle: { fontSize: 15, fontWeight: "900", color: "#0F172A" },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },
  sectionLabel: {
    marginTop: 10,
    marginBottom: 6,
    color: "#64748B",
    fontWeight: "900",
    fontSize: 11,
  },
  modalDivider: { height: 1, backgroundColor: "#E2E8F0", marginTop: 12 },
  rowToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowToggleText: { fontWeight: "900", color: "#0F172A", fontSize: 13 },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  pillOn: { borderColor: BLUE, backgroundColor: "#EFF6FF" },
  pillText: { fontWeight: "900", color: "#64748B", fontSize: 11 },
  pillTextOn: { color: BLUE },
  modalFooter: { flexDirection: "row", gap: 10, marginTop: 14 },
  clearBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  clearBtnText: { fontWeight: "900", color: "#0F172A" },
  applyBtn: {
    flex: 1,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  applyBtnText: { fontWeight: "900", color: "#FFFFFF" },

  starsRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  starsText: { marginLeft: 6, fontSize: 14, fontWeight: "900", color: BLUE },
  comment: {
    marginTop: 10,
    fontSize: 13,
    color: "#475569",
    fontWeight: "700",
    fontStyle: "italic",
    lineHeight: 18,
  },
  noComment: { marginTop: 10, color: "#94A3B8", fontWeight: "800" },
});
