import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { doc, getDoc } from "firebase/firestore";
import type {
  Shift,
  ShiftApplicationStatus,
  BusinessRating,
  UserProfile,
<<<<<<< HEAD
} from "@shiftmarketplace/shared";
import { applicationStatusByShiftIdFromApplications } from "@shiftmarketplace/shared";
=======
} from "@/lib/shared";
>>>>>>> feature/read-cv
import {
  createApplication,
  getMyApplications,
  withdrawApplication,
} from "../../../api/applications";
import { getShifts } from "../../../api/shifts";
import { getBusinessRatingsForBusiness } from "../../../api/ratings";
import { auth, db } from "../../../lib/firebase";
import { getUserProfile } from "../../../lib/profile";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useUnreadShifts } from "../../../lib/useUnreadShifts";
import { AppConfirmModal } from "../../../components/AppConfirmModal";
import {
  AppTextNoticeModal,
  type TextNoticeTone,
} from "../../../components/AppTextNoticeModal";
import { ApplicationSubmittedModal } from "../../../components/ApplicationSubmittedModal";
import { WithdrawApplicationDialog } from "../../../components/WithdrawApplicationDialog";
import { WithdrawSuccessDialog } from "../../../components/WithdrawSuccessDialog";

const BLUE = "#1D4ED8";
/** Withdraw control: distinct from neutral info / message icon buttons. */
const WITHDRAW_BTN_BG = "#FFFBEB";
const WITHDRAW_BTN_BORDER = "#FDE68A";
const WITHDRAW_BTN_ICON = "#B45309";
const WITHDRAW_BTN_PRESSED_BG = "#FEF3C7";
const SORT_OPTIONS = ["Newest", "Pay ↑", "Pay ↓"] as const;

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

const isUnknownBusinessName = (value?: string) => {
  const text = (value ?? "").trim();
  if (!text) return true;
  return text.toLowerCase() === "unknown business";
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

// "HH:MM" (24h) -> minutes since midnight
const parseTimeOfDay = (value: string): number | null => {
  const v = value.trim();
  if (!v) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  if (hh < 0 || hh > 23) return null;
  if (mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
};

const minutesSinceMidnight = (iso: string): number | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
};

// Turns user input into a friendly HH:MM as they type.
// Examples: "9" -> "9", "93" -> "93", "930" -> "09:30", "0930" -> "09:30"
const formatTimeTyping = (input: string): string => {
  const digits = input.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  const hh = digits.slice(0, 2);
  const mm = digits.slice(2);
  return `${hh}:${mm}`;
};

// Normalizes to a strict HH:MM if possible, otherwise returns "" (clears).
// Accepts "H", "HH", "HMM", "HHMM", "H:MM", "HH:MM".
const finalizeTime = (input: string): string => {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const colonMatch = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);
  let hhStr = "";
  let mmStr = "";
  if (colonMatch) {
    hhStr = colonMatch[1];
    mmStr = colonMatch[2];
  } else {
    const digits = trimmed.replace(/\D/g, "").slice(0, 4);
    if (digits.length === 1) {
      hhStr = digits;
      mmStr = "00";
    } else if (digits.length === 2) {
      hhStr = digits;
      mmStr = "00";
    } else if (digits.length === 3) {
      hhStr = digits.slice(0, 1);
      mmStr = digits.slice(1);
    } else if (digits.length === 4) {
      hhStr = digits.slice(0, 2);
      mmStr = digits.slice(2);
    } else {
      return "";
    }
  }

  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "";
  if (hh < 0 || hh > 23) return "";
  if (mm < 0 || mm > 59) return "";
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
};

export default function ShiftsScreen() {
  const userId = auth.currentUser?.uid ?? "";
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [applyingShiftId, setApplyingShiftId] = useState<string | null>(null);
  const [withdrawingShiftId, setWithdrawingShiftId] = useState<string | null>(
    null,
  );
  const [withdrawDialog, setWithdrawDialog] = useState<{
    shiftId: string;
    title: string;
  } | null>(null);
  const [withdrawSuccess, setWithdrawSuccess] = useState<{
    title: string;
  } | null>(null);
  const [applySubmittedOpen, setApplySubmittedOpen] = useState(false);
  const [textNotice, setTextNotice] = useState<{
    title: string;
    message: string;
    tone: TextNoticeTone;
  } | null>(null);
  const [businessShiftSheet, setBusinessShiftSheet] = useState<{
    shift: Shift;
    body: string;
  } | null>(null);
  /** Per-shift application status so worker sees Rejected vs Applied vs none */
  const [applicationStatusByShiftId, setApplicationStatusByShiftId] = useState<
    Record<string, ShiftApplicationStatus>
  >({});
  const [search, setSearch] = useState("");
  const [activeSort, setActiveSort] =
    useState<(typeof SORT_OPTIONS)[number]>("Newest");
  const [filterOpen, setFilterOpen] = useState(false);
  const [minRateText, setMinRateText] = useState("");
  const [maxRateText, setMaxRateText] = useState("");
  const [whenFilter, setWhenFilter] = useState<
    "any" | "today" | "tomorrow" | "this_week"
  >("any");
  const [startTimeFromText, setStartTimeFromText] = useState(""); // HH:MM
  const [startTimeToText, setStartTimeToText] = useState(""); // HH:MM
  const [minDurationHoursText, setMinDurationHoursText] = useState("");
  const [maxDurationHoursText, setMaxDurationHoursText] = useState("");
  const [applicationStatusFilter, setApplicationStatusFilter] = useState<
    "all" | "open" | "applied" | "rejected"
  >("all");
  const [minBusinessRating, setMinBusinessRating] = useState<number | null>(
    null,
  ); // null = any

  const [businessNameById, setBusinessNameById] = useState<
    Record<string, string>
  >({});
  const [workerNameById, setWorkerNameById] = useState<Record<string, string>>(
    {},
  );
  const [businessRatingById, setBusinessRatingById] = useState<
    Record<string, { average: number; count: number } | null>
  >({});
  const [ratingModalBusinessId, setRatingModalBusinessId] = useState<
    string | null
  >(null);
  const [ratingModalLoading, setRatingModalLoading] = useState(false);
  const [ratingModalError, setRatingModalError] = useState<string | null>(null);
  const [ratingModalRatings, setRatingModalRatings] = useState<
    BusinessRating[]
  >([]);

  const isBusiness = profile?.role === "business";
  const router = useRouter();
  const { unreadShiftIds } = useUnreadShifts(userId);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const resolveBusinessName = useCallback(
    (shift: Shift) => {
      if (!isUnknownBusinessName(shift.businessName)) return shift.businessName;
      return businessNameById[shift.businessId] ?? "Unknown business";
    },
    [businessNameById],
  );

  const resolveWorkerNameFromShift = useCallback(
    (shift: Shift) => {
      const explicitName = shift.assignedWorkerName?.trim();
      if (explicitName) return explicitName;

      if (!shift.assignedWorkerId) return "Not accepted yet";

      return (
        workerNameById[shift.assignedWorkerId] ??
        `Worker ${shift.assignedWorkerId.slice(0, 6)}`
      );
    },
    [workerNameById],
  );

  const getWorkerNameForDetails = useCallback(
    async (shift: Shift) => {
      const explicitName = shift.assignedWorkerName?.trim();
      if (explicitName) return explicitName;

      const workerId = shift.assignedWorkerId;
      if (!workerId) return "Not accepted yet";

      if (workerNameById[workerId]) return workerNameById[workerId];

      try {
        const snapshot = await getDoc(doc(db, "users", workerId));
        if (snapshot.exists()) {
          const data = snapshot.data() as Partial<UserProfile>;
          const workerName = data.fullName?.trim();
          if (workerName) {
            setWorkerNameById((previous) => ({
              ...previous,
              [workerId]: workerName,
            }));
            return workerName;
          }
        }
      } catch {
        // ignore
      }

      return `Worker ${workerId.slice(0, 6)}`;
    },
    [workerNameById],
  );

  const loadShifts = useCallback(
    async (showSpinner: boolean) => {
      if (!userId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showSpinner) setLoading(true);

      try {
        const userProfile = await getUserProfile(userId);
        setProfile(userProfile);

        if (userProfile?.role === "business") {
          const allShifts = await getShifts({ mine: true, limit: 100 });
          setShifts(
            allShifts.filter((shift) => shift.businessId === userId),
          );
        } else {
          const [openShifts, myApps] = await Promise.all([
            getShifts({ status: "posted", limit: 50 }),
            getMyApplications(),
          ]);
          setShifts(openShifts);
          setApplicationStatusByShiftId(
            applicationStatusByShiftIdFromApplications(myApps),
          );
        }
      } catch {
        setTextNotice({
          title: "Error",
          message: "Unable to load shifts right now.",
          tone: "error",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  const hydrateBusinessNames = useCallback(async () => {
    const unresolvedIds = Array.from(
      new Set(
        shifts
          .filter(
            (shift) =>
              isUnknownBusinessName(shift.businessName) &&
              !businessNameById[shift.businessId],
          )
          .map((shift) => shift.businessId)
          .filter(Boolean),
      ),
    );

    if (unresolvedIds.length === 0) return;

    const updates: Record<string, string> = {};
    await Promise.all(
      unresolvedIds.map(async (businessId) => {
        try {
          const snapshot = await getDoc(doc(db, "users", businessId));
          if (!snapshot.exists()) return;
          const data = snapshot.data() as Partial<UserProfile>;
          const name =
            data.businessName?.trim() ||
            data.fullName?.trim() ||
            "Unknown business";
          updates[businessId] = name;
        } catch {
          // ignore
        }
      }),
    );

    if (Object.keys(updates).length > 0) {
      setBusinessNameById((previous) => ({ ...previous, ...updates }));
    }
  }, [businessNameById, shifts]);

  const hydrateWorkerNames = useCallback(async () => {
    if (!isBusiness) return;

    const unresolvedIds = Array.from(
      new Set(
        shifts
          .filter(
            (shift) =>
              shift.assignedWorkerId &&
              !shift.assignedWorkerName &&
              !workerNameById[shift.assignedWorkerId],
          )
          .map((shift) => shift.assignedWorkerId as string),
      ),
    );

    if (unresolvedIds.length === 0) return;

    const updates: Record<string, string> = {};
    await Promise.all(
      unresolvedIds.map(async (workerId) => {
        try {
          const snapshot = await getDoc(doc(db, "users", workerId));
          if (!snapshot.exists()) return;
          const data = snapshot.data() as Partial<UserProfile>;
          const name = data.fullName?.trim();
          if (name) updates[workerId] = name;
        } catch {
          // ignore
        }
      }),
    );

    if (Object.keys(updates).length > 0) {
      setWorkerNameById((previous) => ({ ...previous, ...updates }));
    }
  }, [isBusiness, shifts, workerNameById]);

  const hydrateBusinessRatings = useCallback(async () => {
    if (isBusiness) return;

    const unresolvedBusinessIds = Array.from(
      new Set(
        shifts
          .map((shift) => shift.businessId)
          .filter(
            (businessId) => !!businessId && !(businessId in businessRatingById),
          ),
      ),
    );

    if (unresolvedBusinessIds.length === 0) return;

    const updates: Record<string, { average: number; count: number } | null> =
      {};
    await Promise.all(
      unresolvedBusinessIds.map(async (businessId) => {
        try {
          const ratings = await getBusinessRatingsForBusiness(businessId);
          if (ratings.length === 0) {
            updates[businessId] = null;
            return;
          }
          const total = ratings.reduce((sum, r) => sum + (r.rating ?? 0), 0);
          const average = total / ratings.length;
          updates[businessId] = {
            average: Number.isFinite(average) ? average : 0,
            count: ratings.length,
          };
        } catch {
          // Ignore rating fetch errors on list view.
        }
      }),
    );

    if (Object.keys(updates).length > 0) {
      setBusinessRatingById((previous) => ({ ...previous, ...updates }));
    }
  }, [businessRatingById, isBusiness, shifts]);

  useFocusEffect(
    useCallback(() => {
      void loadShifts(true);
    }, [loadShifts]),
  );

  useFocusEffect(
    useCallback(() => {
      void hydrateBusinessNames();
      void hydrateWorkerNames();
      void hydrateBusinessRatings();
    }, [hydrateBusinessNames, hydrateWorkerNames, hydrateBusinessRatings]),
  );

  const filteredShifts = useMemo(() => {
    const query = search.trim().toLowerCase();
    let result = [...shifts];

    const minRate = Number(minRateText);
    const maxRate = Number(maxRateText);
    const hasMin = minRateText.trim().length > 0 && Number.isFinite(minRate);
    const hasMax = maxRateText.trim().length > 0 && Number.isFinite(maxRate);

    if (query) {
      result = result.filter((shift) => {
        const businessName = resolveBusinessName(shift).toLowerCase();
        return (
          shift.title.toLowerCase().includes(query) ||
          shift.location.toLowerCase().includes(query) ||
          businessName.includes(query)
        );
      });
    }

    if (hasMin) {
      result = result.filter((s) => (s.hourlyRate ?? 0) >= minRate);
    }
    if (hasMax) {
      result = result.filter((s) => (s.hourlyRate ?? 0) <= maxRate);
    }

    if (whenFilter !== "any") {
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

      const range =
        whenFilter === "today"
          ? [startOfToday, startOfTomorrow]
          : whenFilter === "tomorrow"
            ? [startOfTomorrow, startOfDayAfterTomorrow]
            : [startOfToday, endOfThisWeek];

      result = result.filter((s) => {
        const t = Date.parse(s.startTime);
        if (Number.isNaN(t)) return false;
        return t >= range[0] && t < range[1];
      });
    }

    // Start time-of-day range (HH:MM)
    const startFrom = parseTimeOfDay(startTimeFromText);
    const startTo = parseTimeOfDay(startTimeToText);
    if (startFrom != null || startTo != null) {
      result = result.filter((s) => {
        const mins = minutesSinceMidnight(s.startTime);
        if (mins == null) return false;
        if (startFrom != null && mins < startFrom) return false;
        if (startTo != null && mins > startTo) return false;
        return true;
      });
    }

    // Shift duration range (hours)
    const minDur = Number(minDurationHoursText);
    const maxDur = Number(maxDurationHoursText);
    const hasMinDur =
      minDurationHoursText.trim().length > 0 && Number.isFinite(minDur);
    const hasMaxDur =
      maxDurationHoursText.trim().length > 0 && Number.isFinite(maxDur);
    if (hasMinDur || hasMaxDur) {
      result = result.filter((s) => {
        const a = Date.parse(s.startTime);
        const b = Date.parse(s.endTime);
        if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return false;
        const hours = (b - a) / (1000 * 60 * 60);
        if (hasMinDur && hours < minDur) return false;
        if (hasMaxDur && hours > maxDur) return false;
        return true;
      });
    }

    // Application status filter (worker browsing only)
    if (!isBusiness && applicationStatusFilter !== "all") {
      result = result.filter((s) => {
        const appStatus = applicationStatusByShiftId[s.id] ?? null;
        if (applicationStatusFilter === "open") {
          return appStatus !== "pending" && appStatus !== "accepted";
        }
        if (applicationStatusFilter === "applied")
          return appStatus === "pending";
        return (
          appStatus === "rejected" ||
          appStatus === "cancelled_by_business" ||
          appStatus === "cancelled_by_worker" ||
          appStatus === "cancelled_by_worker_excused" ||
          appStatus === "withdrawn"
        );
      });
    }

    // Business rating filter (worker browsing only)
    if (!isBusiness && minBusinessRating != null) {
      result = result.filter((s) => {
        const stats = businessRatingById[s.businessId] ?? null;
        if (!stats) return false;
        return (stats.average ?? 0) >= minBusinessRating;
      });
    }

    if (activeSort === "Newest") {
      result.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else if (activeSort === "Pay ↑") {
      result.sort((a, b) => a.hourlyRate - b.hourlyRate);
    } else {
      result.sort((a, b) => b.hourlyRate - a.hourlyRate);
    }

    return result;
  }, [
    activeSort,
    applicationStatusByShiftId,
    applicationStatusFilter,
    businessRatingById,
    isBusiness,
    maxDurationHoursText,
    maxRateText,
    minBusinessRating,
    minDurationHoursText,
    minRateText,
    resolveBusinessName,
    search,
    shifts,
    startTimeFromText,
    startTimeToText,
    whenFilter,
  ]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadShifts(false);
  };

  const minRate = Number(minRateText);
  const maxRate = Number(maxRateText);
  const hasMinRate = minRateText.trim().length > 0 && Number.isFinite(minRate);
  const hasMaxRate = maxRateText.trim().length > 0 && Number.isFinite(maxRate);

  const hasActiveFilters =
    activeSort !== "Newest" ||
    hasMinRate ||
    hasMaxRate ||
    whenFilter !== "any" ||
    startTimeFromText.trim().length > 0 ||
    startTimeToText.trim().length > 0 ||
    minDurationHoursText.trim().length > 0 ||
    maxDurationHoursText.trim().length > 0 ||
    (!isBusiness && applicationStatusFilter !== "all") ||
    (!isBusiness && minBusinessRating != null);
  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (hasMinRate || hasMaxRate) {
      const minLabel = hasMinRate ? String(minRate) : "—";
      const maxLabel = hasMaxRate ? String(maxRate) : "—";
      parts.push(`€${minLabel}–€${maxLabel}/hr`);
    }
    if (whenFilter === "today") parts.push("Today");
    if (whenFilter === "tomorrow") parts.push("Tomorrow");
    if (whenFilter === "this_week") parts.push("This week");
    if (startTimeFromText.trim() || startTimeToText.trim()) {
      const a = startTimeFromText.trim() || "—";
      const b = startTimeToText.trim() || "—";
      parts.push(`${a}–${b}`);
    }
    if (minDurationHoursText.trim() || maxDurationHoursText.trim()) {
      const a = minDurationHoursText.trim()
        ? `${minDurationHoursText.trim()}h`
        : "—";
      const b = maxDurationHoursText.trim()
        ? `${maxDurationHoursText.trim()}h`
        : "—";
      parts.push(`${a}–${b}`);
    }
    if (!isBusiness && applicationStatusFilter !== "all") {
      const label =
        applicationStatusFilter === "open"
          ? "Open"
          : applicationStatusFilter === "applied"
            ? "Applied"
            : "Rejected";
      parts.push(label);
    }
    if (!isBusiness && minBusinessRating != null) {
      parts.push(`Biz ≥${minBusinessRating.toFixed(1)}★`);
    }
    if (activeSort !== "Newest") parts.push(activeSort);
    return parts.length ? parts.join(" · ") : "All";
  }, [
    activeSort,
    applicationStatusFilter,
    hasMaxRate,
    hasMinRate,
    isBusiness,
    maxDurationHoursText,
    maxRate,
    minBusinessRating,
    minDurationHoursText,
    minRate,
    startTimeFromText,
    startTimeToText,
    whenFilter,
  ]);

  const onApplyForShift = async (shiftId: string) => {
    setApplyingShiftId(shiftId);
    try {
      await createApplication({ shiftId });
      setApplicationStatusByShiftId((prev) => ({
        ...prev,
        [shiftId]: "pending",
      }));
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
      setApplyingShiftId(null);
    }
  };

  const confirmWithdrawFromDialog = useCallback(async () => {
    if (!withdrawDialog) return;
    const { shiftId, title } = withdrawDialog;
    setWithdrawingShiftId(shiftId);
    try {
      await withdrawApplication({ shiftId });
      setApplicationStatusByShiftId((prev) => ({
        ...prev,
        [shiftId]: "withdrawn",
      }));
      setWithdrawDialog(null);
      setWithdrawSuccess({ title });
    } catch (error: unknown) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message: string }).message)
          : "Something went wrong. Please try again.";
      setTextNotice({
        title: "Could not withdraw",
        message,
        tone: "error",
      });
    } finally {
      setWithdrawingShiftId(null);
    }
  }, [withdrawDialog]);

  const onBusinessShiftPress = async (shift: Shift) => {
    const businessName = resolveBusinessName(shift);
    const acceptedBy = await getWorkerNameForDetails(shift);

    setBusinessShiftSheet({
      shift,
      body: `Business: ${businessName}\nStatus: ${
        statusLabel[shift.status] ?? shift.status
      }\nLocation: ${shift.location}\nStart: ${formatTime(
        shift.startTime,
      )}\nEnd: ${formatTime(shift.endTime)}\nAccepted by: ${acceptedBy}`,
    });
  };

  const renderShift = ({ item }: { item: Shift }) => {
    const businessName = resolveBusinessName(item);
    const businessRating = businessRatingById[item.businessId];

    return (
      <TouchableOpacity
        style={styles.itemCard}
        activeOpacity={isBusiness ? 0.85 : 1}
        onPress={() => {
          if (isBusiness) {
            void onBusinessShiftPress(item);
          } else {
            router.push({
              pathname: "/shifts/[id]",
              params: { id: item.id },
            });
          }
        }}
      >
        <View style={styles.itemTopRow}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={styles.itemTopRight}>
            {!isBusiness && businessRating ? (
              <Pressable
                style={({ pressed }) => [
                  styles.ratingTag,
                  pressed && { opacity: 0.9 },
                ]}
                onPress={async () => {
                  setRatingModalBusinessId(item.businessId);
                  setRatingModalError(null);
                  setRatingModalLoading(true);
                  try {
                    const ratings = await getBusinessRatingsForBusiness(
                      item.businessId,
                    );
                    setRatingModalRatings(ratings);
                  } catch {
                    setRatingModalError(
                      "Unable to load business reviews right now.",
                    );
                  } finally {
                    setRatingModalLoading(false);
                  }
                }}
              >
                <Ionicons name="star" size={12} color={BLUE} />
                <Text style={styles.ratingTagText}>
                  {businessRating.average.toFixed(1)}
                </Text>
              </Pressable>
            ) : null}
            <Text style={styles.chip}>
              {statusLabel[item.status] ?? item.status}
            </Text>
          </View>
        </View>

        <Text style={styles.meta} numberOfLines={1}>
          {businessName}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {item.location}
        </Text>
        <Text style={styles.meta}>
          {formatTime(item.startTime)}{" "}
          {item.endTime ? `• ${formatTime(item.endTime)}` : ""}
        </Text>

        <Text style={styles.rate}>{`€${item.hourlyRate}/hr`}</Text>

        {isBusiness ? (
          <Text style={styles.tapHint}>
            Accepted by: {resolveWorkerNameFromShift(item)}
          </Text>
        ) : null}

        {!isBusiness ? (
          (() => {
            const appStatus = applicationStatusByShiftId[item.id];
            const blocksApply =
              appStatus === "pending" ||
              appStatus === "accepted" ||
              appStatus === "rejected" ||
              appStatus === "cancelled_by_worker" ||
              appStatus === "cancelled_by_worker_excused";
            const isPending = appStatus === "pending";
            const isRejected = appStatus === "rejected";
            const isBusinessCancelled =
              appStatus === "cancelled_by_business";
            const isWorkerCancelled = appStatus === "cancelled_by_worker";
            const isWorkerExcused =
              appStatus === "cancelled_by_worker_excused";
            const buttonDisabled = applyingShiftId === item.id || blocksApply;
            const label =
              applyingShiftId === item.id
                ? "Applying..."
                : isBusinessCancelled
                  ? "Cancelled by employer"
                  : isWorkerExcused
                    ? "Excused · no pay"
                  : isWorkerCancelled
                    ? "Cancelled by you"
                  : isRejected
                    ? "Rejected"
                    : appStatus === "pending"
                      ? "Applied"
                      : appStatus === "accepted"
                        ? "Accepted"
                        : "Apply for shift";
            return (
              <View style={styles.workerActions}>
                <View style={styles.applySlot}>
                  <Pressable
                    style={[
                      styles.takeButton,
                      buttonDisabled && styles.takeButtonDisabled,
                      (isRejected ||
                        isBusinessCancelled ||
                        isWorkerCancelled) &&
                        styles.takeButtonRejected,
                    ]}
                    onPress={() => onApplyForShift(item.id)}
                    disabled={buttonDisabled}
                  >
                    <Text style={styles.takeButtonText}>{label}</Text>
                  </Pressable>

                  {isPending ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.withdrawIconButton,
                        pressed &&
                          withdrawingShiftId !== item.id && {
                            backgroundColor: WITHDRAW_BTN_PRESSED_BG,
                          },
                        withdrawingShiftId === item.id && { opacity: 0.8 },
                      ]}
                      onPress={() =>
                        setWithdrawDialog({
                          shiftId: item.id,
                          title: item.title,
                        })
                      }
                      disabled={withdrawingShiftId === item.id}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel="Withdraw application"
                    >
                      {withdrawingShiftId === item.id ? (
                        <ActivityIndicator size="small" color={WITHDRAW_BTN_ICON} />
                      ) : (
                        <Ionicons
                          name="arrow-undo-outline"
                          size={20}
                          color={WITHDRAW_BTN_ICON}
                        />
                      )}
                    </Pressable>
                  ) : null}
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.moreDetailsButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/shifts/[id]",
                      params: { id: item.id },
                    })
                  }
                >
                  <Ionicons
                    name="information-circle-outline"
                    size={18}
                    color="#0F172A"
                  />
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.messageIconButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/(app)/messages/new",
                      params: {
                        otherUid: item.businessId,
                        shiftId: item.id,
                        shiftTitle: item.title,
                      },
                    })
                  }
                >
                  <View style={styles.iconWithBadgeOnCard}>
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={18}
                      color="#0F172A"
                    />
                    {unreadShiftIds.has(item.id) ? (
                      <View style={styles.unreadDotOnCard} />
                    ) : null}
                  </View>
                </Pressable>
              </View>
            );
          })()
        ) : (
          <Text style={styles.tapHint}>Tap to view details</Text>
        )}
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={BLUE} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTextBlock}>
            <Text style={styles.headerTitle}>
              {isBusiness ? "Your Shifts" : "Browse Shifts"}
            </Text>
            <Text style={styles.headerSub}>
              {filteredShifts.length} result
              {filteredShifts.length === 1 ? "" : "s"}
            </Text>
          </View>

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
        </View>
      </View>

      <View style={styles.controls}>
        <View style={styles.toolsWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search title, location, business"
              placeholderTextColor="#94A3B8"
              value={search}
              onChangeText={setSearch}
              cursorColor={BLUE}
              selectionColor={BLUE}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search ? (
              <Pressable
                onPress={() => setSearch("")}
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
                          setActiveSort("Newest");
                          setMinRateText("");
                          setMaxRateText("");
                          setWhenFilter("any");
                          setStartTimeFromText("");
                          setStartTimeToText("");
                          setMinDurationHoursText("");
                          setMaxDurationHoursText("");
                          setApplicationStatusFilter("all");
                          setMinBusinessRating(null);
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
                        {filteredShifts.length}/{shifts.length}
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
            style={styles.filterModal}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={styles.filterModalTitle}>Filters</Text>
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

            <ScrollView
              style={styles.filterModalScroll}
              contentContainerStyle={styles.filterModalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.sectionLabel}>Sort</Text>
              <View style={styles.filterChipsWrap}>
                {SORT_OPTIONS.map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => setActiveSort(option)}
                    style={({ pressed }) => [
                      styles.filterChip,
                      activeSort === option && styles.filterChipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        activeSort === option && styles.filterChipTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </Pressable>
                ))}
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

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>When</Text>
              <View style={styles.filterChipsWrap}>
                {(
                  [
                    ["any", "Any"],
                    ["today", "Today"],
                    ["tomorrow", "Tomorrow"],
                    ["this_week", "This week"],
                  ] as const
                ).map(([k, label]) => (
                  <Pressable
                    key={k}
                    onPress={() => setWhenFilter(k)}
                    style={({ pressed }) => [
                      styles.filterChip,
                      whenFilter === k && styles.filterChipActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        whenFilter === k && styles.filterChipTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>Start time range (HH:MM)</Text>
              <View style={styles.rateRow}>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>From</Text>
                  <TextInput
                    value={startTimeFromText}
                    onChangeText={(t) =>
                      setStartTimeFromText(formatTimeTyping(t))
                    }
                    placeholder="09:00"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numbers-and-punctuation"
                    style={styles.rateInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onBlur={() =>
                      setStartTimeFromText((prev) => finalizeTime(prev))
                    }
                  />
                </View>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>To</Text>
                  <TextInput
                    value={startTimeToText}
                    onChangeText={(t) =>
                      setStartTimeToText(formatTimeTyping(t))
                    }
                    placeholder="17:00"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numbers-and-punctuation"
                    style={styles.rateInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onBlur={() =>
                      setStartTimeToText((prev) => finalizeTime(prev))
                    }
                  />
                </View>
              </View>

              <View style={styles.modalDivider} />

              <Text style={styles.sectionLabel}>Shift duration (hours)</Text>
              <View style={styles.rateRow}>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>Min</Text>
                  <TextInput
                    value={minDurationHoursText}
                    onChangeText={setMinDurationHoursText}
                    placeholder="e.g. 4"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    style={styles.rateInput}
                  />
                </View>
                <View style={styles.rateField}>
                  <Text style={styles.rateLabel}>Max</Text>
                  <TextInput
                    value={maxDurationHoursText}
                    onChangeText={setMaxDurationHoursText}
                    placeholder="e.g. 8"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    style={styles.rateInput}
                  />
                </View>
              </View>

              {!isBusiness ? (
                <>
                  <View style={styles.modalDivider} />

                  <Text style={styles.sectionLabel}>Application status</Text>
                  <View style={styles.filterChipsWrap}>
                    {(
                      [
                        ["all", "All"],
                        ["open", "Open"],
                        ["applied", "Applied"],
                        ["rejected", "Rejected"],
                      ] as const
                    ).map(([k, label]) => (
                      <Pressable
                        key={k}
                        onPress={() => setApplicationStatusFilter(k)}
                        style={({ pressed }) => [
                          styles.filterChip,
                          applicationStatusFilter === k &&
                            styles.filterChipActive,
                          pressed && { opacity: 0.9 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            applicationStatusFilter === k &&
                              styles.filterChipTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.modalDivider} />

                  <Text style={styles.sectionLabel}>Business rating</Text>
                  <View style={styles.filterChipsWrap}>
                    {(
                      [
                        [null, "Any"],
                        [3.0, "3.0+"],
                        [3.5, "3.5+"],
                        [4.0, "4.0+"],
                        [4.5, "4.5+"],
                      ] as const
                    ).map(([v, label]) => (
                      <Pressable
                        key={label}
                        onPress={() => setMinBusinessRating(v)}
                        style={({ pressed }) => [
                          styles.filterChip,
                          minBusinessRating === v && styles.filterChipActive,
                          pressed && { opacity: 0.9 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            minBusinessRating === v &&
                              styles.filterChipTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={() => {
                  setActiveSort("Newest");
                  setMinRateText("");
                  setMaxRateText("");
                  setWhenFilter("any");
                  setStartTimeFromText("");
                  setStartTimeToText("");
                  setMinDurationHoursText("");
                  setMaxDurationHoursText("");
                  setApplicationStatusFilter("all");
                  setMinBusinessRating(null);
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

      {filteredShifts.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>
            {isBusiness
              ? "No shifts posted yet."
              : "No available shifts right now."}
          </Text>
          <Text style={styles.emptySub}>
            {isBusiness
              ? "Post a shift from the dashboard to receive applications."
              : "Check back later or widen your search."}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredShifts}
          keyExtractor={(item) => item.id}
          renderItem={renderShift}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      )}
      <Modal
        visible={ratingModalBusinessId !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRatingModalBusinessId(null)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setRatingModalBusinessId(null)}
          accessibilityLabel="Close business reviews"
        >
          <Pressable
            style={styles.reviewsModal}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.reviewsTitle}>Business reviews</Text>
            {(() => {
              const stats =
                ratingModalRatings.length > 0
                  ? (() => {
                      const total = ratingModalRatings.reduce(
                        (sum, r) => sum + (r.rating ?? 0),
                        0,
                      );
                      const avg = total / ratingModalRatings.length;
                      return {
                        average: Number.isFinite(avg) ? avg : 0,
                        count: ratingModalRatings.length,
                      };
                    })()
                  : null;

              if (ratingModalLoading) {
                return (
                  <View style={styles.reviewsLoadingRow}>
                    <ActivityIndicator size="small" color={BLUE} />
                    <Text style={styles.reviewsLoadingText}>
                      Loading reviews…
                    </Text>
                  </View>
                );
              }

              if (ratingModalError) {
                return (
                  <Text style={styles.reviewsError}>{ratingModalError}</Text>
                );
              }

              return (
                <>
                  {stats ? (
                    <Text style={styles.reviewsSubtitle}>
                      {stats.average.toFixed(1)} / 5 · {stats.count} review
                      {stats.count > 1 ? "s" : ""}
                    </Text>
                  ) : null}

                  <ScrollView
                    style={styles.reviewsList}
                    contentContainerStyle={styles.reviewsListContent}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator
                    persistentScrollbar
                  >
                    {ratingModalRatings.length > 0 ? (
                      ratingModalRatings.map((r) => (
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
                            <Text style={styles.reviewComment}>
                              {r.comment}
                            </Text>
                          ) : null}
                        </View>
                      ))
                    ) : (
                      <Text style={styles.noReviewsText}>No reviews yet.</Text>
                    )}
                  </ScrollView>
                </>
              );
            })()}

            <Pressable
              style={styles.reviewsCloseBtn}
              onPress={() => setRatingModalBusinessId(null)}
            >
              <Text style={styles.reviewsCloseBtnText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <WithdrawApplicationDialog
        visible={withdrawDialog != null}
        shiftTitle={withdrawDialog?.title}
        loading={
          withdrawDialog != null &&
          withdrawingShiftId === withdrawDialog.shiftId
        }
        onClose={() => setWithdrawDialog(null)}
        onConfirm={() => {
          void confirmWithdrawFromDialog();
        }}
      />

      <WithdrawSuccessDialog
        visible={withdrawSuccess != null}
        shiftTitle={withdrawSuccess?.title}
        onDismiss={() => setWithdrawSuccess(null)}
      />

      <ApplicationSubmittedModal
        visible={applySubmittedOpen}
        onDismiss={() => setApplySubmittedOpen(false)}
      />

      <AppTextNoticeModal
        visible={textNotice !== null}
        title={textNotice?.title ?? ""}
        message={textNotice?.message ?? ""}
        tone={textNotice?.tone ?? "error"}
        onDismiss={() => setTextNotice(null)}
      />

      <AppConfirmModal
        visible={
          businessShiftSheet !== null &&
          Boolean(businessShiftSheet.shift.assignedWorkerId)
        }
        title={businessShiftSheet?.shift.title ?? ""}
        message={businessShiftSheet?.body ?? ""}
        cancelLabel="Close"
        confirmLabel="Message worker"
        onCancel={() => setBusinessShiftSheet(null)}
        onConfirm={() => {
          const s = businessShiftSheet;
          setBusinessShiftSheet(null);
          const uid = s?.shift.assignedWorkerId;
          if (uid) {
            router.push({
              pathname: "/(app)/messages/new",
              params: {
                otherUid: uid,
                shiftId: s.shift.id,
                shiftTitle: s.shift.title,
              },
            });
          }
        }}
      />

      <AppTextNoticeModal
        visible={
          businessShiftSheet !== null &&
          !businessShiftSheet.shift.assignedWorkerId
        }
        title={businessShiftSheet?.shift.title ?? ""}
        message={businessShiftSheet?.body ?? ""}
        tone="info"
        onDismiss={() => setBusinessShiftSheet(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },

  header: {
    backgroundColor: BLUE,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerTextBlock: { flexShrink: 1, paddingRight: 12 },
  headerTitle: { color: "#fff", fontSize: 24, fontWeight: "900" },
  headerSub: { color: "#DBEAFE", marginTop: 4, fontWeight: "700" },

  // NEW back button style (matches the “nice” look)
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

  controls: {
    padding: 16,
    paddingTop: 12,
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
  searchInput: {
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
  rateRow: { flexDirection: "row", gap: 10, marginTop: 2 },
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
  noReviewsText: { marginTop: 10, color: "#64748B", fontWeight: "800" },

  list: { paddingHorizontal: 16, paddingBottom: 24 },

  itemCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  itemTopRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  itemTitle: { flex: 1, fontSize: 16, fontWeight: "900", color: "#0F172A" },
  ratingTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  ratingTagText: {
    color: BLUE,
    fontWeight: "900",
    fontSize: 12,
  },

  chip: {
    fontSize: 12,
    fontWeight: "900",
    color: BLUE,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  meta: { marginTop: 4, color: "#475569", fontWeight: "700" },
  rate: { marginTop: 10, color: "#0F172A", fontWeight: "900" },

  takeButton: {
    flex: 1,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  takeButtonDisabled: { opacity: 0.6 },
  takeButtonRejected: { backgroundColor: "#991b1b" },
  takeButtonText: { color: "#FFFFFF", fontWeight: "900" },

  tapHint: { marginTop: 10, color: "#475569", fontWeight: "800" },

  workerActions: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  applySlot: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
    minHeight: 44,
  },
  withdrawIconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WITHDRAW_BTN_BORDER,
    backgroundColor: WITHDRAW_BTN_BG,
    alignItems: "center",
    justifyContent: "center",
  },

  messageIconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  iconWithBadgeOnCard: { position: "relative" },
  unreadDotOnCard: {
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

  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  emptyTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  emptySub: { marginTop: 6, color: "#64748B", textAlign: "center" },
<<<<<<< HEAD
  moreDetailsButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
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
  reviewsLoadingRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  reviewsLoadingText: {
    color: "#475569",
    fontWeight: "700",
  },
  reviewsError: {
    marginTop: 12,
    color: "#DC2626",
    fontWeight: "800",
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
=======
>>>>>>> feature/read-cv
});
