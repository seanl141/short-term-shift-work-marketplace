import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ListRenderItem,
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
import {
  formatPayoutCurrency,
  getPayoutsForWorker,
  summarizeWorkerPayouts,
  type PayoutItem,
  type WorkerPayoutSummary,
} from "../../../api/payouts";
import { auth } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";

const BLUE = "#1D4ED8";

const EARNINGS_SORT_OPTIONS = ["Newest", "Pay ↑", "Pay ↓"] as const;
type EarningsSortOption = (typeof EARNINGS_SORT_OPTIONS)[number];
type EarningsStatusFilter = "all" | "paid" | "pending";

type EarningsWhenFilter =
  | "any"
  | "today"
  | "tomorrow"
  | "this_week"
  | "last_30_days";

function payoutEventTimestamp(p: PayoutItem): number {
  const iso =
    p.status === "paid" && p.paidAt ? p.paidAt : p.createdAt;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function payoutMatchesWhen(p: PayoutItem, when: EarningsWhenFilter): boolean {
  if (when === "any") return true;
  const t = payoutEventTimestamp(p);
  if (t <= 0) return false;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0,
  ).getTime();
  const startOfTomorrow = startOfToday + 24 * 60 * 60 * 1000;
  const startOfDayAfterTomorrow = startOfTomorrow + 24 * 60 * 60 * 1000;
  const endOfThisWeek = startOfToday + 7 * 24 * 60 * 60 * 1000;

  if (when === "today") {
    return t >= startOfToday && t < startOfTomorrow;
  }
  if (when === "tomorrow") {
    return t >= startOfTomorrow && t < startOfDayAfterTomorrow;
  }
  if (when === "this_week") {
    return t >= startOfToday && t < endOfThisWeek;
  }
  const cutoff = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  return t >= cutoff;
}

type Ymd = { y: number; m: number; d: number };

function isValidYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
  );
}

/** Supports `YYYY-MM-DD` or `2026年3月27日` (month/day 1–2 digits). */
function parseDateInput(raw: string): Ymd | null {
  const s = raw.trim();
  if (!s) return null;
  const cn = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(s);
  if (cn) {
    const y = Number(cn[1]);
    const m = Number(cn[2]);
    const d = Number(cn[3]);
    return isValidYmd(y, m, d) ? { y, m, d } : null;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    return isValidYmd(y, m, d) ? { y, m, d } : null;
  }
  return null;
}

function ymdStartMsLocal(x: Ymd): number {
  return new Date(x.y, x.m - 1, x.d, 0, 0, 0, 0).getTime();
}

/** Exclusive upper bound (start of day after `x`). */
function ymdEndExclusiveMsLocal(x: Ymd): number {
  return new Date(x.y, x.m - 1, x.d + 1, 0, 0, 0, 0).getTime();
}

function payoutMatchesCustomDateRange(
  p: PayoutItem,
  start: Ymd | null,
  end: Ymd | null,
): boolean {
  const t = payoutEventTimestamp(p);
  if (t <= 0) return false;
  if (start != null && t < ymdStartMsLocal(start)) return false;
  if (end != null && t >= ymdEndExclusiveMsLocal(end)) return false;
  return true;
}

function customRangeSummary(start: Ymd | null, end: Ymd | null): string {
  const fmt = (x: Ymd) => `${x.y}年${x.m}月${x.d}日`;
  if (start && end) return `${fmt(start)}–${fmt(end)}`;
  if (start) return `${fmt(start)}–…`;
  if (end) return `…–${fmt(end)}`;
  return "";
}

const formatWhen = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function payoutMatchesQuery(p: PayoutItem, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const rateStr =
    p.hourlyRate != null && Number.isFinite(p.hourlyRate)
      ? `${p.hourlyRate} €/hr hourly`
      : "";
  const haystack = [
    p.shiftTitle ?? "",
    p.status ?? "",
    p.shiftId,
    formatPayoutCurrency(p.amount, p.currency),
    formatWhen(p.paidAt),
    formatWhen(p.createdAt),
    rateStr,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function payoutMatchesRate(
  p: PayoutItem,
  hasMin: boolean,
  hasMax: boolean,
  minRate: number,
  maxRate: number,
): boolean {
  if (!hasMin && !hasMax) return true;
  const r = p.hourlyRate;
  if (r == null || !Number.isFinite(r)) return false;
  if (hasMin && r < minRate) return false;
  if (hasMax && r > maxRate) return false;
  return true;
}

function payoutMatchesStatus(
  p: PayoutItem,
  status: EarningsStatusFilter,
): boolean {
  if (status === "all") return true;
  if (status === "paid") return p.status === "paid";
  return p.status !== "paid";
}

function sortPayoutsByOption(
  items: PayoutItem[],
  sort: EarningsSortOption,
): PayoutItem[] {
  const copy = [...items];
  if (sort === "Newest") {
    return copy.sort((a, b) => {
      const ta = new Date(a.paidAt ?? a.createdAt).getTime();
      const tb = new Date(b.paidAt ?? b.createdAt).getTime();
      const na = Number.isNaN(ta) ? 0 : ta;
      const nb = Number.isNaN(tb) ? 0 : tb;
      return nb - na;
    });
  }
  if (sort === "Pay ↑") {
    return copy.sort((a, b) => a.amount - b.amount);
  }
  return copy.sort((a, b) => b.amount - a.amount);
}

type EarningsListHeaderProps = {
  error: string | null;
  recordCount: number;
  summary: WorkerPayoutSummary;
  displayCurrency: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  filteredCount: number;
  totalForToolsCount: number;
  onOpenFilters: () => void;
  hasActiveFilters: boolean;
  activeFilterSummary: string;
  onClearFilters: () => void;
};

function EarningsListHeader({
  error,
  recordCount,
  summary,
  displayCurrency,
  searchQuery,
  onSearchChange,
  filteredCount,
  totalForToolsCount,
  onOpenFilters,
  hasActiveFilters,
  activeFilterSummary,
  onClearFilters,
}: EarningsListHeaderProps) {
  const matchSuffix = searchQuery.trim()
    ? ` · ${filteredCount} match${filteredCount !== 1 ? "es" : ""}`
    : "";

  return (
    <View style={styles.headerBlock}>
      {error ? (
        <View style={styles.errorBannerWrap}>
          <Ionicons name="alert-circle" size={18} color="#DC2626" />
          <Text style={styles.errorBanner}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Records</Text>
          <Text style={styles.summaryValue}>{recordCount}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Total paid</Text>
          <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {formatPayoutCurrency(summary.paidTotalCents, displayCurrency)}
          </Text>
        </View>
        <View style={[styles.summaryCard, styles.summaryCardPending]}>
          <Text style={styles.summaryLabel}>Pending</Text>
          <Text
            style={styles.summaryValuePending}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            {formatPayoutCurrency(summary.pendingTotalCents, displayCurrency)}
          </Text>
        </View>
      </View>

      <View style={styles.listHeadingRow}>
        <View style={styles.listHeadingAccent} />
        <Text style={styles.listHeading}>
          All payments
          <Text style={styles.listHeadingMuted}>{matchSuffix}</Text>
        </Text>
      </View>

      <View style={styles.controls}>
        <View style={styles.toolsWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#64748B" />
            <TextInput
              style={styles.toolsSearchInput}
              value={searchQuery}
              onChangeText={onSearchChange}
              placeholder="Search shifts, amount, date…"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
              cursorColor={BLUE}
              selectionColor={BLUE}
              returnKeyType="search"
              accessibilityLabel="Search earnings"
            />
            {searchQuery ? (
              <Pressable
                onPress={() => onSearchChange("")}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={16} color="#94A3B8" />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filtersCard}>
            <Pressable
              onPress={onOpenFilters}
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
                        onPress={onClearFilters}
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
                        {filteredCount}/{totalForToolsCount}
                      </Text>
                    </View>

                    <Ionicons name="chevron-down" size={18} color="#64748B" />
                  </View>
                </View>
                {hasActiveFilters ? (
                  <Text style={styles.filterButtonSub} numberOfLines={1}>
                    {activeFilterSummary}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

export default function AllEarningsScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [earningsSort, setEarningsSort] =
    useState<EarningsSortOption>("Newest");
  const [statusFilter, setStatusFilter] =
    useState<EarningsStatusFilter>("all");
  const [whenFilter, setWhenFilter] = useState<EarningsWhenFilter>("any");
  const [customRangeStartText, setCustomRangeStartText] = useState("");
  const [customRangeEndText, setCustomRangeEndText] = useState("");
  const [minRateText, setMinRateText] = useState("");
  const [maxRateText, setMaxRateText] = useState("");

  const load = useCallback(
    async (uidArg: string, withSpinner: boolean) => {
      if (!uidArg) {
        router.replace("/(auth)/login");
        return;
      }
      if (withSpinner) setLoading(true);
      setError(null);
      try {
        const profile = await getUserProfile(uidArg);
        if (!profile || profile.role !== "worker") {
          router.replace("/(app)/home");
          return;
        }
        const list = await getPayoutsForWorker();
        setPayouts(list);
      } catch {
        setError("Unable to load earnings. Pull down to try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router],
  );

  useFocusEffect(
    useCallback(() => {
      void load(uid, true);
    }, [load, uid]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    void load(uid, false);
  };

  const parsedRangeStart = useMemo(
    () => parseDateInput(customRangeStartText),
    [customRangeStartText],
  );
  const parsedRangeEnd = useMemo(
    () => parseDateInput(customRangeEndText),
    [customRangeEndText],
  );
  const useCustomDateRange = parsedRangeStart != null || parsedRangeEnd != null;

  const minRate = Number(minRateText);
  const maxRate = Number(maxRateText);
  const hasMinRate =
    minRateText.trim().length > 0 && Number.isFinite(minRate);
  const hasMaxRate =
    maxRateText.trim().length > 0 && Number.isFinite(maxRate);

  const filtered = useMemo(() => {
    const afterSearch = payouts.filter((p) =>
      payoutMatchesQuery(p, searchQuery),
    );
    const afterRate = afterSearch.filter((p) =>
      payoutMatchesRate(p, hasMinRate, hasMaxRate, minRate, maxRate),
    );
    const afterStatus = afterRate.filter((p) =>
      payoutMatchesStatus(p, statusFilter),
    );
    const afterWhen = afterStatus.filter((p) =>
      useCustomDateRange
        ? payoutMatchesCustomDateRange(p, parsedRangeStart, parsedRangeEnd)
        : payoutMatchesWhen(p, whenFilter),
    );
    return sortPayoutsByOption(afterWhen, earningsSort);
  }, [
    payouts,
    searchQuery,
    statusFilter,
    whenFilter,
    earningsSort,
    useCustomDateRange,
    parsedRangeStart,
    parsedRangeEnd,
    hasMinRate,
    hasMaxRate,
    minRate,
    maxRate,
  ]);

  const summary = useMemo(() => summarizeWorkerPayouts(payouts), [payouts]);
  const displayCurrency = payouts[0]?.currency ?? "EUR";

  const hasActiveFilters =
    earningsSort !== "Newest" ||
    hasMinRate ||
    hasMaxRate ||
    statusFilter !== "all" ||
    useCustomDateRange ||
    whenFilter !== "any";

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (statusFilter !== "all") {
      parts.push(statusFilter === "paid" ? "Paid" : "Pending");
    }
    if (earningsSort !== "Newest") {
      parts.push(earningsSort);
    }
    if (hasMinRate || hasMaxRate) {
      const minLabel = hasMinRate ? String(minRate) : "—";
      const maxLabel = hasMaxRate ? String(maxRate) : "—";
      parts.push(`€${minLabel}–€${maxLabel}/hr`);
    }
    if (useCustomDateRange) {
      parts.push(
        customRangeSummary(parsedRangeStart, parsedRangeEnd),
      );
    } else {
      if (whenFilter === "today") parts.push("Today");
      if (whenFilter === "tomorrow") parts.push("Tomorrow");
      if (whenFilter === "this_week") parts.push("This week");
      if (whenFilter === "last_30_days") parts.push("Last 30 days");
    }
    return parts.join(" · ");
  }, [
    statusFilter,
    earningsSort,
    whenFilter,
    useCustomDateRange,
    parsedRangeStart,
    parsedRangeEnd,
    hasMinRate,
    hasMaxRate,
    minRate,
    maxRate,
  ]);

  const resetFilters = useCallback(() => {
    setEarningsSort("Newest");
    setStatusFilter("all");
    setWhenFilter("any");
    setCustomRangeStartText("");
    setCustomRangeEndText("");
    setMinRateText("");
    setMaxRateText("");
  }, []);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const renderItem: ListRenderItem<PayoutItem> = useCallback(
    ({ item: p }) => (
      <Pressable
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        onPress={() => router.push(`/(app)/shifts/${p.shiftId}`)}
        accessibilityRole="button"
        accessibilityLabel={`${p.shiftTitle}, ${p.status}`}
      >
        <View style={styles.rowTitleRow}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {p.shiftTitle || "Shift"}
          </Text>
          <Text style={styles.rowAmount} numberOfLines={1}>
            {formatPayoutCurrency(p.amount, p.currency)}
          </Text>
        </View>
        <View style={styles.rowMetaRow}>
          <Text
            style={
              p.status === "paid" ? styles.badgePaid : styles.badgePending
            }
          >
            {p.status === "paid" ? "Paid" : "Pending"}
          </Text>
          <View style={styles.rowMetaTextWrap}>
            <Ionicons name="time-outline" size={14} color="#94A3B8" />
            <Text style={styles.rowMeta} numberOfLines={1}>
              {p.status === "paid"
                ? formatWhen(p.paidAt)
                : formatWhen(p.createdAt)}
            </Text>
          </View>
        </View>
      </Pressable>
    ),
    [router],
  );

  const listEmpty = useMemo(() => {
    if (payouts.length === 0) {
      return (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>No earnings yet</Text>
          <Text style={styles.emptyText}>
            When you complete shifts and payouts are recorded, they will show up
            here.
          </Text>
        </View>
      );
    }
    if (filtered.length === 0 && searchQuery.trim() && hasActiveFilters) {
      return (
        <View style={styles.emptyWrap}>
          <Ionicons name="funnel-outline" size={40} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>No matches</Text>
          <Text style={styles.emptyText}>
            Nothing matches your search and filters. Try widening filters or
            clearing the search.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.clearSearchBtn,
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => {
              setSearchQuery("");
              resetFilters();
            }}
          >
            <Text style={styles.clearSearchBtnText}>Clear search & filters</Text>
          </Pressable>
        </View>
      );
    }
    if (searchQuery.trim()) {
      return (
        <View style={styles.emptyWrap}>
          <Ionicons name="search-outline" size={40} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>No matches</Text>
          <Text style={styles.emptyText}>
            Nothing matches &quot;{searchQuery.trim()}&quot;. Try another word or
            clear the search.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.clearSearchBtn,
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => setSearchQuery("")}
          >
            <Text style={styles.clearSearchBtnText}>Clear search</Text>
          </Pressable>
        </View>
      );
    }
    if (hasActiveFilters) {
      return (
        <View style={styles.emptyWrap}>
          <Ionicons name="funnel-outline" size={40} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>No payouts match</Text>
          <Text style={styles.emptyText}>
            Try different status, time range, or sort, or clear filters to see
            everything.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.clearSearchBtn,
              pressed && { opacity: 0.9 },
            ]}
            onPress={resetFilters}
          >
            <Text style={styles.clearSearchBtnText}>Clear filters</Text>
          </Pressable>
        </View>
      );
    }
    return null;
  }, [payouts.length, filtered.length, searchQuery, hasActiveFilters, resetFilters]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={BLUE} />
          <Text style={styles.loadingText}>Loading earnings…</Text>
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
        <View style={styles.headerTitles}>
          <Text style={styles.title}>All earnings</Text>
          <Text style={styles.subtitle}>Every shift payment on your account</Text>
        </View>
      </View>

      <FlatList
        style={styles.list}
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={
          <EarningsListHeader
            error={error}
            recordCount={payouts.length}
            summary={summary}
            displayCurrency={displayCurrency}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filteredCount={filtered.length}
            totalForToolsCount={payouts.length}
            onOpenFilters={() => setFilterOpen(true)}
            hasActiveFilters={hasActiveFilters}
            activeFilterSummary={activeFilterSummary}
            onClearFilters={resetFilters}
          />
        }
        ListEmptyComponent={listEmpty}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      />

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
          <Pressable style={styles.filterModal} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.filterModalTitle}>Filters</Text>
              <Pressable
                onPress={() => setFilterOpen(false)}
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={18} color="#0F172A" />
              </Pressable>
            </View>

            <ScrollView
              style={styles.filterModalScroll}
              contentContainerStyle={styles.filterModalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.sectionLabel}>Sort</Text>
              <View style={styles.filterChipsWrap}>
                {EARNINGS_SORT_OPTIONS.map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => setEarningsSort(option)}
                    style={({ pressed }) => [
                      styles.filterChip,
                      earningsSort === option && styles.filterChipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        earningsSort === option && styles.filterChipTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>Status</Text>
              <View style={styles.filterChipsWrap}>
                {(
                  [
                    ["all", "All"],
                    ["paid", "Paid"],
                    ["pending", "Pending"],
                  ] as const
                ).map(([k, label]) => (
                  <Pressable
                    key={k}
                    onPress={() => setStatusFilter(k)}
                    style={({ pressed }) => [
                      styles.filterChip,
                      statusFilter === k && styles.filterChipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        statusFilter === k && styles.filterChipTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>Date range</Text>
              <View style={styles.filterChipsWrap}>
                {(
                  [
                    ["any", "Any"],
                    ["today", "Today"],
                    ["tomorrow", "Tomorrow"],
                    ["this_week", "This week"],
                    ["last_30_days", "Last 30 days"],
                  ] as const
                ).map(([k, label]) => (
                  <Pressable
                    key={k}
                    onPress={() => {
                      setWhenFilter(k);
                      setCustomRangeStartText("");
                      setCustomRangeEndText("");
                    }}
                    style={({ pressed }) => [
                      styles.filterChip,
                      whenFilter === k &&
                        !useCustomDateRange &&
                        styles.filterChipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        whenFilter === k &&
                          !useCustomDateRange &&
                          styles.filterChipTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.dateRangeSubLabel}>Custom (YYYY-MM-DD)</Text>
              <View style={styles.rateRow}>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>From</Text>
                  <TextInput
                    value={customRangeStartText}
                    onChangeText={(text) => {
                      setCustomRangeStartText(text);
                      if (text.trim() || customRangeEndText.trim()) {
                        setWhenFilter("any");
                      }
                    }}
                    placeholder="2026-03-01"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.rateInput}
                  />
                </View>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>To</Text>
                  <TextInput
                    value={customRangeEndText}
                    onChangeText={(text) => {
                      setCustomRangeEndText(text);
                      if (customRangeStartText.trim() || text.trim()) {
                        setWhenFilter("any");
                      }
                    }}
                    placeholder="2026-03-31"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.rateInput}
                  />
                </View>
              </View>

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>Rate range (€/hr)</Text>
              <View style={styles.rateRow}>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>Min</Text>
                  <TextInput
                    value={minRateText}
                    onChangeText={setMinRateText}
                    placeholder="e.g. 12"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    style={styles.rateInput}
                  />
                </View>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>Max</Text>
                  <TextInput
                    value={maxRateText}
                    onChangeText={setMaxRateText}
                    placeholder="e.g. 20"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    style={styles.rateInput}
                  />
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={resetFilters}
                style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.95 }]}
              >
                <Text style={styles.clearBtnText}>Clear</Text>
              </Pressable>
              <Pressable
                onPress={() => setFilterOpen(false)}
                style={({ pressed }) => [styles.applyBtn, pressed && { opacity: 0.95 }]}
              >
                <Text style={styles.applyBtnText}>Done</Text>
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
  list: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: { color: "#64748B", fontWeight: "700" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
    gap: 12,
    backgroundColor: "#F6F8FC",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E2E8F0",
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
  headerTitles: { flex: 1, minWidth: 0 },
  title: { fontSize: 20, fontWeight: "900", color: "#0F172A", letterSpacing: -0.3 },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
    lineHeight: 18,
  },
  controls: {
    marginTop: 0,
    marginBottom: 6,
  },
  toolsWrap: {
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#D8E1EE",
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 12,
    minHeight: 46,
  },
  toolsSearchInput: {
    flex: 1,
    color: "#0F172A",
    fontWeight: "700",
    fontSize: 14,
    paddingVertical: 0,
  },
  filtersCard: { marginTop: 2 },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  filterIconWrap: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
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
  filterButtonTitle: { fontWeight: "900", color: "#0F172A", fontSize: 13 },
  filterRightRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  countBadge: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countBadgeText: { fontWeight: "900", color: "#334155", fontSize: 11 },
  filterButtonSub: {
    marginTop: 2,
    color: "#64748B",
    fontWeight: "800",
    fontSize: 10,
  },
  clearInline: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 10 },
  clearInlineText: { fontWeight: "900", color: BLUE, fontSize: 12 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  filterModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  filterModalScroll: { maxHeight: 520 },
  filterModalScrollContent: { paddingBottom: 6 },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  filterModalTitle: { fontSize: 15, fontWeight: "900", color: "#0F172A" },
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
  dateRangeSubLabel: {
    marginTop: 14,
    marginBottom: 3,
    color: "#64748B",
    fontWeight: "800",
    fontSize: 11,
  },
  rateRow: { flexDirection: "row", gap: 10, marginTop: 0 },
  rateField: { flex: 1, gap: 6 },
  rateLabel: { color: "#64748B", fontWeight: "900", fontSize: 11 },
  rateInput: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#0F172A",
    fontWeight: "800",
  },
  filterChipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  modalDivider: { height: 1, backgroundColor: "#E2E8F0", marginTop: 12 },
  filterChip: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
  },
  filterChipActive: { backgroundColor: BLUE, borderColor: BLUE },
  filterChipText: { fontWeight: "900", color: "#0F172A", fontSize: 12 },
  filterChipTextActive: { color: "#FFFFFF" },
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
  listContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 36, flexGrow: 1 },
  headerBlock: { paddingBottom: 4 },
  errorBannerWrap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorBanner: {
    flex: 1,
    color: "#991B1B",
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 18,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
    marginBottom: 14,
  },
  summaryCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 76,
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 12,
    paddingHorizontal: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  summaryCardPending: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: "900",
    color: "#0F172A",
  },
  summaryValuePending: {
    fontSize: 16,
    fontWeight: "900",
    color: "#B45309",
  },
  listHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 2,
    marginBottom: 10,
  },
  listHeadingAccent: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: BLUE,
  },
  listHeading: {
    flex: 1,
    fontSize: 16,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: -0.2,
  },
  listHeadingMuted: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
  },
  row: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  rowPressed: { opacity: 0.96 },
  rowTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  rowTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "900",
    color: "#0F172A",
    lineHeight: 20,
    minWidth: 0,
  },
  badgePaid: {
    fontSize: 11,
    fontWeight: "900",
    color: "#15803D",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: "hidden",
    alignSelf: "flex-start",
  },
  badgePending: {
    fontSize: 11,
    fontWeight: "900",
    color: "#B45309",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: "hidden",
    alignSelf: "flex-start",
  },
  rowAmount: {
    fontSize: 17,
    fontWeight: "900",
    color: BLUE,
    marginTop: 2,
    maxWidth: "42%",
    textAlign: "right",
  },
  rowMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    gap: 10,
    flexWrap: "wrap",
  },
  rowMetaTextWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minWidth: 0,
  },
  rowMeta: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
    minWidth: 0,
  },
  emptyWrap: {
    paddingVertical: 40,
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: "#0F172A",
  },
  emptyText: {
    marginTop: 8,
    textAlign: "center",
    color: "#64748B",
    fontWeight: "600",
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  clearSearchBtn: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: BLUE,
  },
  clearSearchBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },
});
