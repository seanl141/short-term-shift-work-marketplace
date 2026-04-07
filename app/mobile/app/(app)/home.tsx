import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { signOut } from "firebase/auth";
import type {
  Shift,
  ShiftApplication,
  ShiftApplicationStatus,
  UserProfile,
<<<<<<< HEAD
} from "@shiftmarketplace/shared";
import { applicationStatusByShiftIdFromApplications } from "@shiftmarketplace/shared";
import {
  createApplication,
  getApplicationsForBusiness,
  getMyApplications,
  withdrawApplication,
} from "../../api/applications";
import { clearOnboardingIntentRole } from "../../lib/onboardingIntent";
=======
} from "@/lib/shared";
import { createApplication, getMyApplications } from "../../api/applications";
>>>>>>> feature/read-cv
import {
  createConnectOnboardingLink,
  getConnectAccountStatus,
  type ConnectAccountStatus,
} from "../../api/connect";
import { getPayoutsForWorker, type PayoutItem } from "../../api/payouts";
import {
  getEmergencyExceptionOutcomesForWorker,
  getEmergencyExceptionRequestsForBusiness,
  getShifts,
  getShiftsByIds,
  workerCancelAcceptedShift,
  type EmergencyExceptionOutcomeRow,
  type EmergencyExceptionRequestRow,
} from "../../api/shifts";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { auth } from "../../lib/firebase";
import {
  dismissConnectOnboardingBanner,
  getUserProfile,
} from "../../lib/profile";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useChatUnread } from "../../lib/useChatUnread";
import { WithdrawApplicationDialog } from "../../components/WithdrawApplicationDialog";
import {
  AppTextNoticeModal,
  type TextNoticeTone,
} from "../../components/AppTextNoticeModal";
import { ApplicationSubmittedModal } from "../../components/ApplicationSubmittedModal";
import { WithdrawSuccessDialog } from "../../components/WithdrawSuccessDialog";

const BLUE = "#1D4ED8";
const WITHDRAW_BTN_BG = "#FFFBEB";
const WITHDRAW_BTN_BORDER = "#FDE68A";
const WITHDRAW_BTN_ICON = "#B45309";
const WITHDRAW_BTN_PRESSED_BG = "#FEF3C7";

const employerCancelDismissedStorageKey = (workerUid: string) =>
  `worker:employerCancelDismissed:${workerUid}`;

const workerCancelDismissedStorageKey = (businessUid: string) =>
  `business:workerCancelDismissed:${businessUid}`;

const emergencyExceptionDismissedStorageKey = (businessUid: string) =>
  `business:emergencyExceptionDismissed:${businessUid}`;

const workerEmergencyOutcomeDismissedStorageKey = (workerUid: string) =>
  `worker:emergencyExceptionOutcomeDismissed:${workerUid}`;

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

const formatDateTime = (iso: string) => {
  if (!iso) return "";
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "";
  return value.toLocaleString("en-IE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function HomeScreen() {
  const router = useRouter();
  const user = auth.currentUser;
  const uid = user?.uid ?? "";
  const businessCarouselRef = useRef<FlatList<Shift> | null>(null);
  const [businessCarouselWidth, setBusinessCarouselWidth] = useState(0);
  const businessPageWidth = Math.max(1, businessCarouselWidth);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [actionShiftId, setActionShiftId] = useState<string | null>(null);
  const [withdrawingShiftId, setWithdrawingShiftId] = useState<string | null>(
    null,
  );
  const [homeWithdrawDialog, setHomeWithdrawDialog] = useState<{
    shiftId: string;
    title: string;
  } | null>(null);
  const [homeWithdrawSuccess, setHomeWithdrawSuccess] = useState<{
    title: string;
  } | null>(null);
  const [applySubmittedOpen, setApplySubmittedOpen] = useState(false);
  const [textNotice, setTextNotice] = useState<{
    title: string;
    message: string;
    tone: TextNoticeTone;
  } | null>(null);
  const [cancellingAcceptedShiftId, setCancellingAcceptedShiftId] = useState<
    string | null
  >(null);
  const [applicationStatusByShiftId, setApplicationStatusByShiftId] = useState<
    Record<string, ShiftApplicationStatus>
  >({});

  const [acceptedShifts, setAcceptedShifts] = useState<Shift[]>([]);
  const [employerCancelledShifts, setEmployerCancelledShifts] = useState<
    Shift[]
  >([]);
  const [dismissedEmployerCancelShiftIds, setDismissedEmployerCancelShiftIds] =
    useState<string[]>([]);
  const [workerEmergencyOutcomes, setWorkerEmergencyOutcomes] = useState<
    EmergencyExceptionOutcomeRow[]
  >([]);
  const [
    dismissedWorkerEmergencyOutcomeIds,
    setDismissedWorkerEmergencyOutcomeIds,
  ] = useState<string[]>([]);
  const [businessApplications, setBusinessApplications] = useState<
    ShiftApplication[]
  >([]);
  const [businessShiftById, setBusinessShiftById] = useState<
    Record<string, Shift>
  >({});
  const [
    dismissedWorkerCancelApplicationIds,
    setDismissedWorkerCancelApplicationIds,
  ] = useState<string[]>([]);
  const [businessEmergencyRequests, setBusinessEmergencyRequests] = useState<
    EmergencyExceptionRequestRow[]
  >([]);
  const [dismissedEmergencyRequestIds, setDismissedEmergencyRequestIds] =
    useState<string[]>([]);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [connectLoading, setConnectLoading] = useState(false);
  const [connectStatus, setConnectStatus] =
    useState<ConnectAccountStatus | null>(null);
  const [connectBannerDismissed, setConnectBannerDismissed] = useState(false);
  const [businessCarouselIndex, setBusinessCarouselIndex] = useState(0);

  const isWorker = profile?.role === "worker";
  const isBusiness = profile?.role === "business";

  const { unreadCount } = useChatUnread(uid);

  const loadDashboard = useCallback(
    async (silent: boolean) => {
      if (!uid) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (!silent) setLoading(true);

      setError(null);
      try {
        const profileData = await getUserProfile(uid);
        setProfile(profileData);

        setConnectBannerDismissed(
          profileData?.connectOnboardingDismissed === true,
        );

        const role = profileData?.role;
        if (!role) {
          setShifts([]);
          setPayouts([]);
          setConnectStatus(null);
          setApplicationStatusByShiftId({});
          setEmployerCancelledShifts([]);
          setDismissedEmployerCancelShiftIds([]);
          setBusinessApplications([]);
          setBusinessShiftById({});
          setDismissedWorkerCancelApplicationIds([]);
          setBusinessEmergencyRequests([]);
          setDismissedEmergencyRequestIds([]);
          setWorkerEmergencyOutcomes([]);
          setDismissedWorkerEmergencyOutcomeIds([]);
          return;
        }

        if (role === "worker") {
          setBusinessEmergencyRequests([]);
          setDismissedEmergencyRequestIds([]);
          const [
            openShifts,
            myApps,
            myPayouts,
            status,
            acceptedData,
            cancelledData,
          ] = await Promise.all([
            getShifts({ status: "posted", limit: 30 }),
            getMyApplications(),
            getPayoutsForWorker(),
            getConnectAccountStatus(),
            getShifts({ status: "accepted", limit: 100 }),
            getShifts({ status: "cancelled", limit: 100 }),
          ]);

          setShifts(openShifts);

          setApplicationStatusByShiftId(
            applicationStatusByShiftIdFromApplications(myApps),
          );

          setPayouts(myPayouts);
          setConnectStatus(status);
          setAcceptedShifts(
            acceptedData.filter((s) => s.assignedWorkerId === uid),
          );

          const myCancelled = cancelledData.filter(
            (s) => s.assignedWorkerId === uid,
          );
          setEmployerCancelledShifts(myCancelled);

          let dismissedIds: string[] = [];
          try {
            const raw = await AsyncStorage.getItem(
              employerCancelDismissedStorageKey(uid),
            );
            if (raw) dismissedIds = JSON.parse(raw) as string[];
            if (!Array.isArray(dismissedIds)) dismissedIds = [];
          } catch {
            dismissedIds = [];
          }
          setDismissedEmployerCancelShiftIds(dismissedIds);

          try {
            const outcomeRows = await getEmergencyExceptionOutcomesForWorker();
            setWorkerEmergencyOutcomes(outcomeRows);
          } catch {
            setWorkerEmergencyOutcomes([]);
          }

          let dismissedOutcomeIds: string[] = [];
          try {
            const rawOutcomes = await AsyncStorage.getItem(
              workerEmergencyOutcomeDismissedStorageKey(uid),
            );
            if (rawOutcomes) {
              dismissedOutcomeIds = JSON.parse(rawOutcomes) as string[];
              if (!Array.isArray(dismissedOutcomeIds)) dismissedOutcomeIds = [];
            }
          } catch {
            dismissedOutcomeIds = [];
          }
          setDismissedWorkerEmergencyOutcomeIds(dismissedOutcomeIds);
          return;
        }

        setEmployerCancelledShifts([]);
        setDismissedEmployerCancelShiftIds([]);
        setWorkerEmergencyOutcomes([]);
        setDismissedWorkerEmergencyOutcomeIds([]);
        setBusinessApplications([]);
        setBusinessShiftById({});
        setDismissedWorkerCancelApplicationIds([]);

        const [recentShifts, apps] = await Promise.all([
          getShifts({ mine: true, limit: 100 }),
          getApplicationsForBusiness(),
        ]);

        try {
          const emergencyRows = await getEmergencyExceptionRequestsForBusiness();
          setBusinessEmergencyRequests(emergencyRows);
        } catch {
          setBusinessEmergencyRequests([]);
        }

        setShifts(
          recentShifts
            .filter((shift) => shift.businessId === uid)
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
            ),
        );

        setPayouts([]);
        setConnectStatus(null);
        setApplicationStatusByShiftId({});

        setBusinessApplications(apps);
        const shiftMap: Record<string, Shift> = {};
        for (const s of recentShifts) shiftMap[s.id] = s;

        const cancelledApps = apps.filter(
          (a) =>
            a.status === "cancelled_by_worker" ||
            a.status === "cancelled_by_worker_excused",
        );
        const missingShiftIds = [
          ...new Set(cancelledApps.map((a) => a.shiftId)),
        ].filter((id) => !shiftMap[id]);
        if (missingShiftIds.length > 0) {
          try {
            const extra = await getShiftsByIds(missingShiftIds.slice(0, 200));
            for (const s of extra) shiftMap[s.id] = s;
          } catch {
            // ignore
          }
        }
        setBusinessShiftById(shiftMap);

        let dismissedAppIds: string[] = [];
        try {
          const raw = await AsyncStorage.getItem(
            workerCancelDismissedStorageKey(uid),
          );
          if (raw) dismissedAppIds = JSON.parse(raw) as string[];
          if (!Array.isArray(dismissedAppIds)) dismissedAppIds = [];
        } catch {
          dismissedAppIds = [];
        }
        setDismissedWorkerCancelApplicationIds(dismissedAppIds);

        let dismissedEmergencyIds: string[] = [];
        try {
          const rawEmergency = await AsyncStorage.getItem(
            emergencyExceptionDismissedStorageKey(uid),
          );
          if (rawEmergency) {
            dismissedEmergencyIds = JSON.parse(rawEmergency) as string[];
            if (!Array.isArray(dismissedEmergencyIds)) dismissedEmergencyIds = [];
          }
        } catch {
          dismissedEmergencyIds = [];
        }
        setDismissedEmergencyRequestIds(dismissedEmergencyIds);
      } catch {
        setError(
          "Unable to load your dashboard. Pull to refresh and try again.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [uid],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboard(false);
    }, [loadDashboard]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    void loadDashboard(true);
  };

  const handleSetUpPaymentAccount = useCallback(async () => {
    setConnectLoading(true);
    try {
      const { url } = await createConnectOnboardingLink();
      await WebBrowser.openBrowserAsync(url, {
<<<<<<< HEAD
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.FORM_SHEET,
=======
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
>>>>>>> feature/read-cv
      });
      await loadDashboard(true);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Could not open setup.";
      setTextNotice({
        title: "Error",
        message: msg,
        tone: "error",
      });
    } finally {
      setConnectLoading(false);
    }
  }, [loadDashboard]);

  const handleDismissConnectBanner = useCallback(async () => {
    if (!uid) return;

    setConnectBannerDismissed(true);
    try {
      await dismissConnectOnboardingBanner(uid);
    } catch {
      // ignore
    }
  }, [uid]);

  const handleDismissEmployerCancelNotices = useCallback(async () => {
    if (!uid) return;
    const toDismiss = employerCancelledShifts.filter(
      (s) =>
        applicationStatusByShiftId[s.id] === "cancelled_by_business" &&
        !dismissedEmployerCancelShiftIds.includes(s.id),
    );
    if (toDismiss.length === 0) return;
    const merged = [
      ...new Set([
        ...dismissedEmployerCancelShiftIds,
        ...toDismiss.map((s) => s.id),
      ]),
    ];
    setDismissedEmployerCancelShiftIds(merged);
    try {
      await AsyncStorage.setItem(
        employerCancelDismissedStorageKey(uid),
        JSON.stringify(merged),
      );
    } catch {
      // ignore
    }
  }, [
    uid,
    employerCancelledShifts,
    applicationStatusByShiftId,
    dismissedEmployerCancelShiftIds,
  ]);

  const visibleWorkerCancelNotices = useMemo(() => {
    if (!isBusiness) return [];
    return businessApplications
      .filter(
        (a) =>
          a.status === "cancelled_by_worker" &&
          !dismissedWorkerCancelApplicationIds.includes(a.id),
      )
      .sort(
        (a, b) =>
          new Date(b.reviewedAt ?? b.createdAt).getTime() -
          new Date(a.reviewedAt ?? a.createdAt).getTime(),
      )
      .filter((a) => !!businessShiftById[a.shiftId]);
  }, [
    isBusiness,
    businessApplications,
    dismissedWorkerCancelApplicationIds,
    businessShiftById,
  ]);

  const handleDismissWorkerCancelNotices = useCallback(async () => {
    if (!uid) return;
    const toDismiss = visibleWorkerCancelNotices;
    if (toDismiss.length === 0) return;
    const merged = [
      ...new Set([
        ...dismissedWorkerCancelApplicationIds,
        ...toDismiss.map((a) => a.id),
      ]),
    ];
    setDismissedWorkerCancelApplicationIds(merged);
    try {
      await AsyncStorage.setItem(
        workerCancelDismissedStorageKey(uid),
        JSON.stringify(merged),
      );
    } catch {
      // ignore
    }
  }, [uid, visibleWorkerCancelNotices, dismissedWorkerCancelApplicationIds]);

  const visiblePendingEmergencyRequests = useMemo(() => {
    if (!isBusiness) return [];
    return businessEmergencyRequests
      .filter(
        (r) => String(r.status ?? "pending").toLowerCase() === "pending",
      )
      .filter((r) => !dismissedEmergencyRequestIds.includes(r.id))
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [
    isBusiness,
    businessEmergencyRequests,
    dismissedEmergencyRequestIds,
  ]);

  const handleDismissEmergencyExceptionNotices = useCallback(async () => {
    if (!uid) return;
    const toDismiss = visiblePendingEmergencyRequests;
    if (toDismiss.length === 0) return;
    const merged = [
      ...new Set([
        ...dismissedEmergencyRequestIds,
        ...toDismiss.map((r) => r.id),
      ]),
    ];
    setDismissedEmergencyRequestIds(merged);
    try {
      await AsyncStorage.setItem(
        emergencyExceptionDismissedStorageKey(uid),
        JSON.stringify(merged),
      );
    } catch {
      // ignore
    }
  }, [
    uid,
    visiblePendingEmergencyRequests,
    dismissedEmergencyRequestIds,
  ]);

  const handleConnectGoogleCalendar = useCallback(async () => {
    if (!uid) return;

    try {
      const url = `https://europe-west2-shiftmarketplace-7a085.cloudfunctions.net/googleAuthStart?uid=${encodeURIComponent(
        uid,
      )}`;

      await WebBrowser.openBrowserAsync(url, {
<<<<<<< HEAD
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.FORM_SHEET,
=======
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
>>>>>>> feature/read-cv
      });
      await loadDashboard(true);
    } catch {
      setTextNotice({
        title: "Error",
        message: "Unable to connect Google Calendar.",
        tone: "error",
      });
    }
  }, [uid, loadDashboard]);

  const handleLogout = async () => {
    await signOut(auth);
    try {
      await clearOnboardingIntentRole();
    } catch {
      // ignore storage errors
    }
    router.replace("/(auth)/login");
  };

  const handleApplyForShift = async (shiftId: string) => {
    setActionShiftId(shiftId);
    try {
      await createApplication({ shiftId });
      setApplicationStatusByShiftId((prev) => ({
        ...prev,
        [shiftId]: "pending",
      }));
      setApplySubmittedOpen(true);
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Unable to apply for this shift right now.";
      setTextNotice({
        title: "Unable to apply",
        message,
        tone: "error",
      });
    } finally {
      setActionShiftId(null);
    }
  };

  const confirmHomeWithdraw = useCallback(async () => {
    if (!homeWithdrawDialog) return;
    const { shiftId, title } = homeWithdrawDialog;
    setWithdrawingShiftId(shiftId);
    try {
      await withdrawApplication({ shiftId });
      setApplicationStatusByShiftId((prev) => ({
        ...prev,
        [shiftId]: "withdrawn",
      }));
      setHomeWithdrawDialog(null);
      setHomeWithdrawSuccess({ title });
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Something went wrong. Please try again.";
      setTextNotice({
        title: "Could not withdraw",
        message,
        tone: "error",
      });
    } finally {
      setWithdrawingShiftId(null);
    }
  }, [homeWithdrawDialog]);

  const headerTitle = isBusiness ? "Business Dashboard" : "Worker Dashboard";
  const headerSubtitle = `Welcome, ${user?.displayName ?? "there"}!`;

  const googleCalendarConnected =
    (profile as unknown as { googleCalendar?: { connected?: boolean } })
      ?.googleCalendar?.connected === true;

  const shouldShowConnectCompleteBanner =
    isWorker && !!connectStatus?.detailsSubmitted && !connectBannerDismissed;

  const activePostingCount = useMemo(() => {
    if (!isBusiness) return 0;
    return shifts.filter((s) => s.status === "posted").length;
  }, [isBusiness, shifts]);

  const openShiftCount = useMemo(() => {
    if (!isWorker) return 0;
    return shifts.length;
  }, [isWorker, shifts]);

  const businessRecentList = useMemo(() => shifts.slice(0, 12), [shifts]);
  const canGoPrevBusinessCard = businessCarouselIndex > 0;
  const canGoNextBusinessCard =
    businessRecentList.length > 0 &&
    businessCarouselIndex < businessRecentList.length - 1;

  const scrollBusinessCardTo = useCallback(
    (nextIndex: number) => {
      if (!businessCarouselRef.current) return;
      const clamped = Math.max(
        0,
        Math.min(nextIndex, Math.max(0, businessRecentList.length - 1)),
      );
      businessCarouselRef.current.scrollToIndex({
        index: clamped,
        animated: true,
        viewPosition: 0.5,
      });
      setBusinessCarouselIndex(clamped);
    },
    [businessRecentList.length],
  );

  // Worker carousel: Jobs available
  const workerJobsList = useMemo(() => {
    const base = shifts.slice(0, 12).map((shift, idx) => ({ shift, idx }));
    const rank = (status?: string) => {
      if (
        status === "rejected" ||
        status === "cancelled_by_business" ||
        status === "cancelled_by_worker" ||
        status === "cancelled_by_worker_excused"
      )
        return 2;
      if (status === "pending" || status === "accepted") return 1;
      return 0; // not applied yet -> can apply
    };
    base.sort((a, b) => {
      const ra = rank(applicationStatusByShiftId[a.shift.id]);
      const rb = rank(applicationStatusByShiftId[b.shift.id]);
      if (ra !== rb) return ra - rb;
      return a.idx - b.idx; // keep original ordering within each group
    });
    return base.map((x) => x.shift);
  }, [shifts, applicationStatusByShiftId]);
  const workerEarningsList = useMemo(() => payouts.slice(0, 10), [payouts]);

  const upcomingAcceptedShifts = useMemo(() => {
    if (!isWorker) return [];
    const now = Date.now();
    return acceptedShifts
      .filter((s) => new Date(s.startTime).getTime() > now)
      .sort(
        (a, b) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
      )
      .slice(0, 5);
  }, [isWorker, acceptedShifts]);

  const nextUpcomingShift = upcomingAcceptedShifts[0] ?? null;

  const visibleEmployerCancelNotices = useMemo(() => {
    if (!isWorker) return [];
    return employerCancelledShifts
      .filter(
        (s) =>
          applicationStatusByShiftId[s.id] === "cancelled_by_business" &&
          !dismissedEmployerCancelShiftIds.includes(s.id),
      )
      .sort(
        (a, b) =>
          new Date(b.startTime).getTime() - new Date(a.startTime).getTime(),
      );
  }, [
    isWorker,
    employerCancelledShifts,
    applicationStatusByShiftId,
    dismissedEmployerCancelShiftIds,
  ]);

  const visibleWorkerEmergencyAcceptedOutcomes = useMemo(() => {
    if (!isWorker) return [];
    return workerEmergencyOutcomes
      .filter(
        (o) =>
          o.status === "accepted" &&
          !dismissedWorkerEmergencyOutcomeIds.includes(o.id),
      )
      .sort(
        (a, b) =>
          new Date(b.reviewedAt).getTime() - new Date(a.reviewedAt).getTime(),
      );
  }, [isWorker, workerEmergencyOutcomes, dismissedWorkerEmergencyOutcomeIds]);

  const visibleWorkerEmergencyRejectedOutcomes = useMemo(() => {
    if (!isWorker) return [];
    return workerEmergencyOutcomes
      .filter(
        (o) =>
          o.status === "rejected" &&
          !dismissedWorkerEmergencyOutcomeIds.includes(o.id),
      )
      .sort(
        (a, b) =>
          new Date(b.reviewedAt).getTime() - new Date(a.reviewedAt).getTime(),
      );
  }, [isWorker, workerEmergencyOutcomes, dismissedWorkerEmergencyOutcomeIds]);

  const handleDismissWorkerEmergencyAcceptedOutcomes = useCallback(() => {
    if (!uid) return;
    const extraIds = visibleWorkerEmergencyAcceptedOutcomes.map((o) => o.id);
    if (extraIds.length === 0) return;
    setDismissedWorkerEmergencyOutcomeIds((prev) => {
      const merged = [...new Set([...prev, ...extraIds])];
      void AsyncStorage.setItem(
        workerEmergencyOutcomeDismissedStorageKey(uid),
        JSON.stringify(merged),
      );
      return merged;
    });
  }, [uid, visibleWorkerEmergencyAcceptedOutcomes]);

  const handleDismissWorkerEmergencyRejectedOutcomes = useCallback(() => {
    if (!uid) return;
    const extraIds = visibleWorkerEmergencyRejectedOutcomes.map((o) => o.id);
    if (extraIds.length === 0) return;
    setDismissedWorkerEmergencyOutcomeIds((prev) => {
      const merged = [...new Set([...prev, ...extraIds])];
      void AsyncStorage.setItem(
        workerEmergencyOutcomeDismissedStorageKey(uid),
        JSON.stringify(merged),
      );
      return merged;
    });
  }, [uid, visibleWorkerEmergencyRejectedOutcomes]);

  const canWorkerCancelAcceptedShift = (shift: Shift) => {
    const startMs = new Date(shift.startTime).getTime();
    if (Number.isNaN(startMs)) return false;
    return startMs - Date.now() >= 2 * 60 * 60 * 1000;
  };

  const confirmWorkerCancelAcceptedShift = useCallback(
    (shift: Shift) => {
      if (!canWorkerCancelAcceptedShift(shift)) {
        setTextNotice({
          title: "Too late to cancel",
          message:
            "You can only cancel more than 2 hours before the scheduled start.",
          tone: "warning",
        });
        return;
      }
      setCancelAcceptedModalShift(shift);
    },
    [],
  );

  const [cancelAcceptedModalShift, setCancelAcceptedModalShift] = useState<
    Shift | null
  >(null);
  const [cancelSuccessShift, setCancelSuccessShift] = useState<Shift | null>(
    null,
  );
  const closeCancelAcceptedModal = useCallback(
    () => setCancelAcceptedModalShift(null),
    [],
  );
  const closeCancelSuccessModal = useCallback(
    () => setCancelSuccessShift(null),
    [],
  );

  const handleConfirmWorkerCancel = useCallback(async () => {
    if (!cancelAcceptedModalShift) return;
    const shift = cancelAcceptedModalShift;
    setCancellingAcceptedShiftId(shift.id);
    try {
      await workerCancelAcceptedShift({ shiftId: shift.id });
      closeCancelAcceptedModal();
      setCancelSuccessShift(shift);
      await loadDashboard(true);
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
      setCancellingAcceptedShiftId(null);
    }
  }, [cancelAcceptedModalShift, closeCancelAcceptedModal, loadDashboard]);

  const workerJobsCarouselRef = useRef<FlatList<Shift> | null>(null);
  const [workerJobsCarouselWidth, setWorkerJobsCarouselWidth] = useState(0);
  const workerJobsPageWidth = Math.max(1, workerJobsCarouselWidth);
  const [workerJobsCarouselIndex, setWorkerJobsCarouselIndex] = useState(0);

  const workerEarningsCarouselRef = useRef<FlatList<PayoutItem> | null>(null);
  const [workerEarningsCarouselWidth, setWorkerEarningsCarouselWidth] =
    useState(0);
  const workerEarningsPageWidth = Math.max(1, workerEarningsCarouselWidth);
  const [workerEarningsCarouselIndex, setWorkerEarningsCarouselIndex] =
    useState(0);

  const canGoPrevWorkerJobs = workerJobsCarouselIndex > 0;
  const canGoNextWorkerJobs =
    workerJobsList.length > 0 &&
    workerJobsCarouselIndex < workerJobsList.length - 1;

  const scrollWorkerJobsCardTo = useCallback(
    (nextIndex: number) => {
      if (!workerJobsCarouselRef.current) return;
      const clamped = Math.max(
        0,
        Math.min(nextIndex, Math.max(0, workerJobsList.length - 1)),
      );
      workerJobsCarouselRef.current.scrollToIndex({
        index: clamped,
        animated: true,
        viewPosition: 0.5,
      });
      setWorkerJobsCarouselIndex(clamped);
    },
    [workerJobsList.length],
  );

  const canGoPrevWorkerEarnings = workerEarningsCarouselIndex > 0;
  const canGoNextWorkerEarnings =
    workerEarningsList.length > 0 &&
    workerEarningsCarouselIndex < workerEarningsList.length - 1;

  const scrollWorkerEarningsCardTo = useCallback(
    (nextIndex: number) => {
      if (!workerEarningsCarouselRef.current) return;
      const clamped = Math.max(
        0,
        Math.min(nextIndex, Math.max(0, workerEarningsList.length - 1)),
      );
      workerEarningsCarouselRef.current.scrollToIndex({
        index: clamped,
        animated: true,
        viewPosition: 0.5,
      });
      setWorkerEarningsCarouselIndex(clamped);
    },
    [workerEarningsList.length],
  );

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={BLUE} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <View style={styles.card}>
          <Text style={styles.title}>{headerTitle}</Text>
          <Text style={styles.subtitle}>{headerSubtitle}</Text>

          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>
                {isBusiness ? "Active postings" : "Open shifts available"}
              </Text>
              <Text style={styles.kpiValue}>
                {isBusiness ? activePostingCount : openShiftCount}
              </Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>
                {isBusiness ? "Recent shifts" : "Recent payouts"}
              </Text>
              <Text style={styles.kpiValue}>
                {isBusiness
                  ? String(Math.min(shifts.length, 12))
                  : String(Math.min(payouts.length, 10))}
              </Text>
            </View>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {!profile?.role ? (
            <View style={styles.section}>
              <Text style={styles.body}>
                Your account type is not set yet. Finish setup to continue.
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
          ) : null}

          {isWorker ? (
            <View style={styles.section}>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/shifts")}
              >
                <Text style={styles.primaryButtonText}>Browse all shifts</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  styles.profileButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/worker-profile")}
              >
                <Ionicons
                  name="person-circle-outline"
                  size={20}
                  color="#0F172A"
                />
                <Text style={styles.secondaryButtonText}>Worker Profile</Text>
              </Pressable>

              {/* ── Navigation row: Calendar + Shift History ── */}
              <View style={styles.navRow}>
                <Pressable
                  style={({ pressed }) => [
                    styles.navButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() => router.push("/(app)/calendar")}
                >
                  <Ionicons name="calendar-outline" size={20} color="#0F172A" />
                  <Text style={styles.navButtonText}>Calendar</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.navButton,
                    pressed && { opacity: 0.95 },
                  ]}
                  onPress={() => router.push("/(app)/shift-history")}
                >
                  <Ionicons name="time-outline" size={20} color="#0F172A" />
                  <Text style={styles.navButtonText}>Shift History</Text>
                </Pressable>
              </View>

              {/* ── Upcoming shift notification banner ── */}
              {nextUpcomingShift ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.upcomingBanner,
                    pressed && { opacity: 0.92 },
                  ]}
                  onPress={() => router.push("/(app)/calendar")}
                  accessibilityRole="button"
                  accessibilityLabel="View upcoming shift in calendar"
                >
                  <View style={styles.upcomingBannerIcon}>
                    <Ionicons name="checkmark-circle" size={22} color={BLUE} />
                  </View>
                  <View style={styles.upcomingBannerContent}>
                    <Text style={styles.upcomingBannerTitle}>
                      {upcomingAcceptedShifts.length === 1
                        ? "Upcoming shift"
                        : `${upcomingAcceptedShifts.length} upcoming shifts`}
                    </Text>
                    <Text style={styles.upcomingBannerSub} numberOfLines={1}>
                      {nextUpcomingShift.title} ·{" "}
                      {formatDateTime(nextUpcomingShift.startTime)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={BLUE} />
                </Pressable>
              ) : null}

              {visibleEmployerCancelNotices.length > 0 ? (
                <View style={styles.employerCancelBanner}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.employerCancelBannerMain,
                      pressed && { opacity: 0.92 },
                    ]}
                    onPress={() => router.push("/(app)/shift-history")}
                    accessibilityRole="button"
                    accessibilityLabel={
                      visibleEmployerCancelNotices.length === 1
                        ? "Shift cancelled by employer. Opens shift history."
                        : `${visibleEmployerCancelNotices.length} shifts cancelled by employer. Opens shift history.`
                    }
                  >
                    <View style={styles.employerCancelBannerIcon}>
                      <Ionicons
                        name="warning"
                        size={22}
                        color="#C2410C"
                      />
                    </View>
                    <View style={styles.employerCancelBannerContent}>
                      <Text style={styles.employerCancelBannerTitle}>
                        {visibleEmployerCancelNotices.length === 1
                          ? "Shift cancelled"
                          : `${visibleEmployerCancelNotices.length} shifts cancelled`}
                      </Text>
                      <Text
                        style={styles.employerCancelBannerSub}
                        numberOfLines={1}
                      >
                        {visibleEmployerCancelNotices[0]!.title} ·{" "}
                        {formatDateTime(
                          visibleEmployerCancelNotices[0]!.startTime,
                        )}
                        {visibleEmployerCancelNotices.length > 1
                          ? ` · +${visibleEmployerCancelNotices.length - 1} more`
                          : ""}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.employerCancelBannerDismissBtn,
                      pressed && { opacity: 0.88 },
                    ]}
                    onPress={() => void handleDismissEmployerCancelNotices()}
                    hitSlop={{ top: 10, bottom: 10, left: 6, right: 4 }}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss cancellation notice"
                  >
                    <Text style={styles.employerCancelBannerDismissText}>
                      Dismiss
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {visibleWorkerEmergencyAcceptedOutcomes.length > 0 ? (
                <View style={styles.workerEmergencyAcceptedBanner}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerEmergencyAcceptedBannerMain,
                      pressed && { opacity: 0.92 },
                    ]}
                    onPress={() => router.push("/(app)/shift-history")}
                    accessibilityRole="button"
                    accessibilityLabel={
                      visibleWorkerEmergencyAcceptedOutcomes.length === 1
                        ? "Emergency exception accepted. Opens shift history."
                        : `${visibleWorkerEmergencyAcceptedOutcomes.length} emergency exceptions accepted. Opens shift history.`
                    }
                  >
                    <View style={styles.workerEmergencyAcceptedBannerIcon}>
                      <Ionicons
                        name="checkmark-circle"
                        size={22}
                        color="#166534"
                      />
                    </View>
                    <View style={styles.workerEmergencyAcceptedBannerContent}>
                      <Text style={styles.workerEmergencyAcceptedBannerTitle}>
                        {visibleWorkerEmergencyAcceptedOutcomes.length === 1
                          ? "Exception accepted"
                          : `${visibleWorkerEmergencyAcceptedOutcomes.length} exceptions accepted`}
                      </Text>
                      <Text
                        style={styles.workerEmergencyAcceptedBannerSub}
                        numberOfLines={1}
                      >
                        {visibleWorkerEmergencyAcceptedOutcomes[0]!.shiftTitle} ·{" "}
                        {formatDateTime(
                          visibleWorkerEmergencyAcceptedOutcomes[0]!.reviewedAt,
                        )}
                        {visibleWorkerEmergencyAcceptedOutcomes.length > 1
                          ? ` · +${visibleWorkerEmergencyAcceptedOutcomes.length - 1} more`
                          : ""}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerEmergencyAcceptedBannerDismissBtn,
                      pressed && { opacity: 0.88 },
                    ]}
                    onPress={handleDismissWorkerEmergencyAcceptedOutcomes}
                    hitSlop={{ top: 10, bottom: 10, left: 6, right: 4 }}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss exception accepted notice"
                  >
                    <Text style={styles.workerEmergencyAcceptedBannerDismissText}>
                      Dismiss
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {visibleWorkerEmergencyRejectedOutcomes.length > 0 ? (
                <View style={styles.workerEmergencyRejectedBanner}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerEmergencyRejectedBannerMain,
                      pressed && { opacity: 0.92 },
                    ]}
                    onPress={() => router.push("/(app)/calendar")}
                    accessibilityRole="button"
                    accessibilityLabel={
                      visibleWorkerEmergencyRejectedOutcomes.length === 1
                        ? "Emergency exception declined. Opens calendar."
                        : `${visibleWorkerEmergencyRejectedOutcomes.length} emergency exceptions declined. Opens calendar.`
                    }
                  >
                    <View style={styles.workerEmergencyRejectedBannerIcon}>
                      <Ionicons
                        name="information-circle"
                        size={22}
                        color="#1D4ED8"
                      />
                    </View>
                    <View style={styles.workerEmergencyRejectedBannerContent}>
                      <Text style={styles.workerEmergencyRejectedBannerTitle}>
                        {visibleWorkerEmergencyRejectedOutcomes.length === 1
                          ? "Exception declined"
                          : `${visibleWorkerEmergencyRejectedOutcomes.length} exceptions declined`}
                      </Text>
                      <Text
                        style={styles.workerEmergencyRejectedBannerSub}
                        numberOfLines={1}
                      >
                        {visibleWorkerEmergencyRejectedOutcomes[0]!.shiftTitle} ·{" "}
                        {formatDateTime(
                          visibleWorkerEmergencyRejectedOutcomes[0]!.reviewedAt,
                        )}
                        {visibleWorkerEmergencyRejectedOutcomes.length > 1
                          ? ` · +${visibleWorkerEmergencyRejectedOutcomes.length - 1} more`
                          : ""}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerEmergencyRejectedBannerDismissBtn,
                      pressed && { opacity: 0.88 },
                    ]}
                    onPress={handleDismissWorkerEmergencyRejectedOutcomes}
                    hitSlop={{ top: 10, bottom: 10, left: 6, right: 4 }}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss exception declined notice"
                  >
                    <Text style={styles.workerEmergencyRejectedBannerDismissText}>
                      Dismiss
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  styles.messagesButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/messages")}
              >
                <View style={styles.iconWithBadge}>
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={20}
                    color="#0F172A"
                  />
                  {unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
                </View>
                <Text style={styles.secondaryButtonText}>Messages</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/received-reviews")}
              >
                <Ionicons name="star-outline" size={20} color="#0F172A" />
                <Text style={styles.secondaryButtonText}>Received reviews</Text>
              </Pressable>

              {!connectStatus?.detailsSubmitted ? (
                <View style={styles.softCard}>
                  <Text style={styles.softTitle}>
                    {connectStatus?.hasAccount
                      ? "Complete your payment setup"
                      : "Receive payouts"}
                  </Text>
                  <Text style={styles.softText}>
                    {connectStatus?.hasAccount
                      ? "You started setup but did not finish. Complete it to receive payouts."
                      : "Set up your payment account to get paid for completed shifts."}
                  </Text>
                  <Pressable
                    style={({ pressed }) => [
                      styles.softButton,
                      pressed && { opacity: 0.95 },
                      connectLoading && { opacity: 0.6 },
                    ]}
                    onPress={handleSetUpPaymentAccount}
                    disabled={connectLoading}
                  >
                    <Text style={styles.softButtonText}>
                      {connectLoading
                        ? "Opening..."
                        : connectStatus?.hasAccount
                          ? "Complete setup"
                          : "Set up payment account"}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {shouldShowConnectCompleteBanner ? (
                <View style={styles.paymentAccountCard}>
                  <Text style={styles.paymentAccountTitle}>
                    Payment account connected
                  </Text>
                  <Text style={styles.paymentAccountSub}>
                    Your payment account is set up. You can now receive payouts
                    for completed shifts.
                  </Text>
                  <Pressable
                    style={styles.dismissButton}
                    onPress={handleDismissConnectBanner}
                  >
                    <Text style={styles.dismissButtonText}>Dismiss</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.paymentAccountCard}>
                <Text style={styles.paymentAccountTitle}>
                  Sync with Google Calendar
                </Text>

                {googleCalendarConnected ? (
                  <>
                    <Text style={styles.paymentAccountSub}>
                      ✅ Google Calendar connected. Accepted shifts will be
                      added automatically.
                    </Text>

                    <View style={styles.connectedPill}>
                      <Text style={styles.connectedPillText}>
                        Google Calendar Connected
                      </Text>
                    </View>

                    <Pressable
                      style={[
                        styles.connectButton,
                        styles.connectButtonOutline,
                      ]}
                      onPress={handleConnectGoogleCalendar}
                    >
                      <Text
                        style={[
                          styles.connectButtonText,
                          styles.connectButtonOutlineText,
                        ]}
                      >
                        Reconnect
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={styles.paymentAccountSub}>
                      Automatically add accepted shifts to your Google Calendar.
                    </Text>

                    <Pressable
                      style={styles.connectButton}
                      onPress={handleConnectGoogleCalendar}
                    >
                      <Text style={styles.connectButtonText}>
                        Connect Google Calendar
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>

              {/* ── Upcoming accepted shifts section ── */}
              {upcomingAcceptedShifts.length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>Your upcoming shifts</Text>
                  {upcomingAcceptedShifts.map((shift) => (
                    <View key={shift.id} style={styles.acceptedCard}>
                      <Pressable
                        style={({ pressed }) => [pressed && { opacity: 0.93 }]}
                        onPress={() => router.push("/(app)/calendar")}
                        accessibilityRole="button"
                        accessibilityLabel={`View ${shift.title} in calendar`}
                      >
                        <View style={styles.acceptedCardHeader}>
                          <Text
                            style={styles.acceptedCardTitle}
                            numberOfLines={1}
                          >
                            {shift.title}
                          </Text>
                          <Text style={styles.acceptedCardRate}>
                            €{shift.hourlyRate}/hr
                          </Text>
                        </View>
                        <View style={styles.acceptedCardRow}>
                          <Ionicons
                            name="business-outline"
                            size={14}
                            color={BLUE}
                          />
                          <Text
                            style={styles.acceptedCardMeta}
                            numberOfLines={1}
                          >
                            {shift.businessName || "—"}
                          </Text>
                        </View>
                        <View style={styles.acceptedCardRow}>
                          <Ionicons
                            name="location-outline"
                            size={14}
                            color={BLUE}
                          />
                          <Text
                            style={styles.acceptedCardMeta}
                            numberOfLines={1}
                          >
                            {shift.location || "—"}
                          </Text>
                        </View>
                        <View style={styles.acceptedCardRow}>
                          <Ionicons
                            name="calendar-outline"
                            size={14}
                            color={BLUE}
                          />
                          <Text style={styles.acceptedCardMeta}>
                            {formatDateTime(shift.startTime)}
                            {shift.endTime
                              ? ` – ${formatDateTime(shift.endTime)}`
                              : ""}
                          </Text>
                        </View>
                      </Pressable>

                      {canWorkerCancelAcceptedShift(shift) ? (
                        <Pressable
                          style={({ pressed }) => [
                            styles.acceptedCancelBtn,
                            pressed && { opacity: 0.92 },
                            cancellingAcceptedShiftId === shift.id && {
                              opacity: 0.6,
                            },
                          ]}
                          onPress={() => confirmWorkerCancelAcceptedShift(shift)}
                          disabled={cancellingAcceptedShiftId === shift.id}
                          accessibilityRole="button"
                          accessibilityLabel="Cancel shift"
                        >
                          <Ionicons
                            name="close-circle"
                            size={18}
                            color="#B45309"
                          />
                          <Text style={styles.acceptedCancelBtnText}>
                            {cancellingAcceptedShiftId === shift.id
                              ? "Cancelling…"
                              : "Cancel shift"}
                          </Text>
                        </Pressable>
                      ) : (
                        <Text style={styles.acceptedCancelHint}>
                          Cancellation closes 2 hours before start.
                        </Text>
                      )}
                    </View>
                  ))}
                  <Pressable
                    style={({ pressed }) => [
                      styles.viewCalendarLink,
                      pressed && { opacity: 0.8 },
                    ]}
                    onPress={() => router.push("/(app)/calendar")}
                    accessibilityRole="button"
                    accessibilityLabel="View all shifts in calendar"
                  >
                    <Ionicons name="calendar-outline" size={14} color={BLUE} />
                    <Text style={styles.viewCalendarLinkText}>
                      View all in Calendar
                    </Text>
                  </Pressable>
                </>
              ) : null}

              <Text style={styles.sectionTitle}>Jobs available to take</Text>

              {shifts.length === 0 ? (
                <Text style={styles.empty}>No open shifts right now.</Text>
              ) : (
                <>
                  <View style={styles.carouselRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Previous shift"
                      onPress={() =>
                        scrollWorkerJobsCardTo(workerJobsCarouselIndex - 1)
                      }
                      disabled={!canGoPrevWorkerJobs}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.carouselNavBtnInline,
                        styles.carouselNavBtnSide,
                        (!canGoPrevWorkerJobs || pressed) && {
                          opacity: !canGoPrevWorkerJobs ? 0.35 : 0.85,
                        },
                      ]}
                    >
                      <Ionicons name="chevron-back" size={15} color="#0F172A" />
                    </Pressable>

                    <View
                      style={styles.carouselCenter}
                      onLayout={(e) =>
                        setWorkerJobsCarouselWidth(e.nativeEvent.layout.width)
                      }
                    >
                      <FlatList
                        ref={(node) => {
                          workerJobsCarouselRef.current = node;
                        }}
                        data={workerJobsList}
                        keyExtractor={(item) => item.id}
                        horizontal
                        pagingEnabled
                        decelerationRate="fast"
                        snapToInterval={workerJobsPageWidth}
                        snapToAlignment="start"
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.businessCardsRow}
                        getItemLayout={(_, index) => ({
                          length: workerJobsPageWidth,
                          offset: workerJobsPageWidth * index,
                          index,
                        })}
                        onMomentumScrollEnd={(e) => {
                          const cardWidth = workerJobsPageWidth;
                          const index = Math.round(
                            e.nativeEvent.contentOffset.x / cardWidth,
                          );
                          setWorkerJobsCarouselIndex(
                            Math.max(
                              0,
                              Math.min(index, workerJobsList.length - 1),
                            ),
                          );
                        }}
                        renderItem={({ item: shift }) => {
                          const appStatus =
                            applicationStatusByShiftId[shift.id];
                          const blocksApply =
                            appStatus === "pending" ||
                            appStatus === "accepted" ||
                            appStatus === "rejected" ||
                            appStatus === "cancelled_by_worker" ||
                            appStatus === "cancelled_by_worker_excused";
                          const isPending = appStatus === "pending";
                          const isRejected = appStatus === "rejected";
                          const isWorkerCancelled =
                            appStatus === "cancelled_by_worker";
                          const isWorkerExcused =
                            appStatus === "cancelled_by_worker_excused";
                          const isBusinessCancelled =
                            appStatus === "cancelled_by_business";
                          const disabled =
                            actionShiftId === shift.id || blocksApply;

                          const label =
                            actionShiftId === shift.id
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
                            <View style={{ width: workerJobsPageWidth }}>
                              <View
                                style={[
                                  styles.itemCard,
                                  { marginBottom: 0, width: "100%" },
                                ]}
                              >
                                <View style={styles.itemTopRow}>
                                  <Text
                                    style={styles.itemTitle}
                                    numberOfLines={1}
                                  >
                                    {shift.title}
                                  </Text>
                                  <Text style={styles.rate}>
                                    {`€${shift.hourlyRate}/hr`}
                                  </Text>
                                </View>

                                <Text style={styles.meta} numberOfLines={1}>
                                  {shift.businessName}
                                </Text>
                                <Text style={styles.meta} numberOfLines={1}>
                                  {shift.location}
                                </Text>
                                <Text style={styles.meta}>
                                  {formatDateTime(shift.startTime)}
                                </Text>

                                <View style={styles.workerApplyRow}>
                                  <Pressable
                                    style={({ pressed }) => [
                                      styles.applyButton,
                                      styles.applyButtonInRow,
                                      pressed && !disabled && { opacity: 0.95 },
                                      disabled && { opacity: 0.6 },
                                      (isRejected ||
                                        isBusinessCancelled ||
                                        isWorkerCancelled) && {
                                        backgroundColor: "#991b1b",
                                      },
                                      isWorkerExcused && {
                                        backgroundColor: "#475569",
                                      },
                                    ]}
                                    onPress={() =>
                                      handleApplyForShift(shift.id)
                                    }
                                    disabled={disabled}
                                  >
                                    <Text style={styles.applyButtonText}>
                                      {label}
                                    </Text>
                                  </Pressable>

                                  {isPending ? (
                                    <Pressable
                                      style={({ pressed }) => [
                                        styles.workerWithdrawIconButton,
                                        pressed &&
                                          withdrawingShiftId !== shift.id && {
                                            backgroundColor:
                                              WITHDRAW_BTN_PRESSED_BG,
                                          },
                                        withdrawingShiftId === shift.id && {
                                          opacity: 0.8,
                                        },
                                      ]}
                                      onPress={() =>
                                        setHomeWithdrawDialog({
                                          shiftId: shift.id,
                                          title: shift.title,
                                        })
                                      }
                                      disabled={
                                        withdrawingShiftId === shift.id
                                      }
                                      hitSlop={{
                                        top: 6,
                                        bottom: 6,
                                        left: 6,
                                        right: 6,
                                      }}
                                      accessibilityRole="button"
                                      accessibilityLabel="Withdraw application"
                                    >
                                      {withdrawingShiftId === shift.id ? (
                                        <ActivityIndicator
                                          size="small"
                                          color={WITHDRAW_BTN_ICON}
                                        />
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
                              </View>
                            </View>
                          );
                        }}
                      />
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Next shift"
                      onPress={() =>
                        scrollWorkerJobsCardTo(workerJobsCarouselIndex + 1)
                      }
                      disabled={!canGoNextWorkerJobs}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.carouselNavBtnInline,
                        styles.carouselNavBtnSide,
                        (!canGoNextWorkerJobs || pressed) && {
                          opacity: !canGoNextWorkerJobs ? 0.35 : 0.85,
                        },
                      ]}
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={15}
                        color="#0F172A"
                      />
                    </Pressable>
                  </View>

                  {workerJobsList.length > 1 ? (
                    <View style={styles.carouselDotsRow}>
                      {workerJobsList.map((_, idx) => {
                        const active = idx === workerJobsCarouselIndex;
                        return (
                          <View
                             
                            key={idx}
                            style={[
                              styles.carouselDot,
                              active && styles.carouselDotActive,
                            ]}
                          />
                        );
                      })}
                    </View>
                  ) : null}

                  {shifts.length > workerJobsList.length ? (
                    <View style={styles.carouselFooterRow}>
                      <Text style={styles.carouselFooterText}>
                        Showing latest {workerJobsList.length} of{" "}
                        {shifts.length}
                      </Text>
                      <Pressable
                        onPress={() => router.push("/(app)/shifts")}
                        accessibilityRole="button"
                        accessibilityLabel="View all shifts"
                      >
                        <Text style={styles.carouselFooterLink}>View all</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              )}

              {payouts.length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>Recent earnings</Text>
                  <View style={styles.carouselRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Previous earning"
                      onPress={() =>
                        scrollWorkerEarningsCardTo(
                          workerEarningsCarouselIndex - 1,
                        )
                      }
                      disabled={!canGoPrevWorkerEarnings}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.carouselNavBtnInline,
                        styles.carouselNavBtnSide,
                        (!canGoPrevWorkerEarnings || pressed) && {
                          opacity: !canGoPrevWorkerEarnings ? 0.35 : 0.85,
                        },
                      ]}
                    >
                      <Ionicons name="chevron-back" size={15} color="#0F172A" />
                    </Pressable>

                    <View
                      style={styles.carouselCenter}
                      onLayout={(e) =>
                        setWorkerEarningsCarouselWidth(
                          e.nativeEvent.layout.width,
                        )
                      }
                    >
                      <FlatList
                        ref={(node) => {
                          workerEarningsCarouselRef.current = node;
                        }}
                        data={workerEarningsList}
                        keyExtractor={(item) => item.id}
                        horizontal
                        pagingEnabled
                        decelerationRate="fast"
                        snapToInterval={workerEarningsPageWidth}
                        snapToAlignment="start"
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.businessCardsRow}
                        getItemLayout={(_, index) => ({
                          length: workerEarningsPageWidth,
                          offset: workerEarningsPageWidth * index,
                          index,
                        })}
                        onMomentumScrollEnd={(e) => {
                          const cardWidth = workerEarningsPageWidth;
                          const index = Math.round(
                            e.nativeEvent.contentOffset.x / cardWidth,
                          );
                          setWorkerEarningsCarouselIndex(
                            Math.max(
                              0,
                              Math.min(index, workerEarningsList.length - 1),
                            ),
                          );
                        }}
                        renderItem={({ item: p }) => (
                          <View style={{ width: workerEarningsPageWidth }}>
                            <View
                              style={[
                                styles.earnCard,
                                { marginBottom: 0, width: "100%" },
                              ]}
                            >
                              <Text style={styles.earnTitle} numberOfLines={1}>
                                {p.shiftTitle || "Shift"}
                              </Text>
                              <View style={styles.earnRow}>
                                <Text style={styles.earnAmount}>
                                  €{(p.amount / 100).toFixed(2)}
                                </Text>
                                <Text
                                  style={
                                    p.status === "paid"
                                      ? styles.paid
                                      : styles.pending
                                  }
                                >
                                  {p.status === "paid" ? "Paid" : "Pending"}
                                </Text>
                              </View>
                            </View>
                          </View>
                        )}
                      />
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Next earning"
                      onPress={() =>
                        scrollWorkerEarningsCardTo(
                          workerEarningsCarouselIndex + 1,
                        )
                      }
                      disabled={!canGoNextWorkerEarnings}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.carouselNavBtnInline,
                        styles.carouselNavBtnSide,
                        (!canGoNextWorkerEarnings || pressed) && {
                          opacity: !canGoNextWorkerEarnings ? 0.35 : 0.85,
                        },
                      ]}
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={15}
                        color="#0F172A"
                      />
                    </Pressable>
                  </View>

                  {workerEarningsList.length > 1 ? (
                    <View style={styles.carouselDotsRow}>
                      {workerEarningsList.map((_, idx) => {
                        const active = idx === workerEarningsCarouselIndex;
                        return (
                          <View
                             
                            key={idx}
                            style={[
                              styles.carouselDot,
                              active && styles.carouselDotActive,
                            ]}
                          />
                        );
                      })}
                    </View>
                  ) : null}

                  <View style={styles.carouselFooterRow}>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.carouselFooterText,
                        { flex: 1, marginRight: 12 },
                      ]}
                    >
                      {payouts.length > workerEarningsList.length
                        ? `Showing latest ${workerEarningsList.length} of ${payouts.length}`
                        : `${payouts.length} payment${payouts.length !== 1 ? "s" : ""}`}
                    </Text>
                    <Pressable
                      onPress={() => router.push("/(app)/earnings")}
                      accessibilityRole="button"
                      accessibilityLabel="View all earnings"
                    >
                      <Text style={styles.carouselFooterLink}>View all</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {isBusiness ? (
            <View style={styles.section}>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/post-shift")}
              >
                <Text style={styles.primaryButtonText}>Post new shift</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/business-shifts")}
              >
                <Text style={styles.secondaryButtonText}>Your Shifts</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  styles.businessProfileButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/business-profile")}
              >
                <Ionicons name="business-outline" size={20} color="#0F172A" />
                <Text style={styles.secondaryButtonText}>Business Profile</Text>
              </Pressable>

              {visibleWorkerCancelNotices.length > 0 ? (
                <View style={styles.workerCancelBanner}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerCancelBannerMain,
                      pressed && { opacity: 0.92 },
                    ]}
                    onPress={() => router.push("/(app)/business-shifts")}
                    accessibilityRole="button"
                    accessibilityLabel={
                      visibleWorkerCancelNotices.length === 1
                        ? "A worker cancelled an accepted shift. Opens your shifts."
                        : `${visibleWorkerCancelNotices.length} workers cancelled accepted shifts. Opens your shifts.`
                    }
                  >
                    <View style={styles.workerCancelBannerIcon}>
                      <Ionicons name="warning" size={22} color="#C2410C" />
                    </View>
                    <View style={styles.workerCancelBannerContent}>
                      <Text style={styles.workerCancelBannerTitle}>
                        {visibleWorkerCancelNotices.length === 1
                          ? "Worker cancelled"
                          : `${visibleWorkerCancelNotices.length} cancellations`}
                      </Text>
                      <Text
                        style={styles.workerCancelBannerSub}
                        numberOfLines={1}
                      >
                        {visibleWorkerCancelNotices[0]!.workerName || "Worker"} ·{" "}
                        {businessShiftById[visibleWorkerCancelNotices[0]!.shiftId]!
                          .title}{" "}
                        ·{" "}
                        {formatDateTime(
                          businessShiftById[visibleWorkerCancelNotices[0]!.shiftId]!
                            .startTime,
                        )}
                        {visibleWorkerCancelNotices.length > 1
                          ? ` · +${visibleWorkerCancelNotices.length - 1} more`
                          : ""}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerCancelBannerDismissBtn,
                      pressed && { opacity: 0.88 },
                    ]}
                    onPress={() => void handleDismissWorkerCancelNotices()}
                    hitSlop={{ top: 10, bottom: 10, left: 6, right: 4 }}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss worker cancellation notice"
                  >
                    <Text style={styles.workerCancelBannerDismissText}>
                      Dismiss
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {visiblePendingEmergencyRequests.length > 0 ? (
                <View style={styles.workerCancelBanner}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerCancelBannerMain,
                      pressed && { opacity: 0.92 },
                    ]}
                    onPress={() => router.push("/(app)/business-shifts")}
                    accessibilityRole="button"
                    accessibilityLabel={
                      visiblePendingEmergencyRequests.length === 1
                        ? "Emergency exception from a worker. Opens your shifts."
                        : `${visiblePendingEmergencyRequests.length} emergency exception requests. Opens your shifts.`
                    }
                  >
                    <View style={styles.workerCancelBannerIcon}>
                      <Ionicons name="warning" size={22} color="#C2410C" />
                    </View>
                    <View style={styles.workerCancelBannerContent}>
                      <Text style={styles.workerCancelBannerTitle}>
                        {visiblePendingEmergencyRequests.length === 1
                          ? "Emergency exception"
                          : `${visiblePendingEmergencyRequests.length} emergency exceptions`}
                      </Text>
                      <Text
                        style={styles.workerCancelBannerSub}
                        numberOfLines={1}
                      >
                        {visiblePendingEmergencyRequests[0]!.workerName ||
                          "Worker"}{" "}
                        · {visiblePendingEmergencyRequests[0]!.shiftTitle} ·{" "}
                        {formatDateTime(
                          visiblePendingEmergencyRequests[0]!.createdAt,
                        )}
                        {visiblePendingEmergencyRequests.length > 1
                          ? ` · +${visiblePendingEmergencyRequests.length - 1} more`
                          : ""}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.workerCancelBannerDismissBtn,
                      pressed && { opacity: 0.88 },
                    ]}
                    onPress={() =>
                      void handleDismissEmergencyExceptionNotices()
                    }
                    hitSlop={{ top: 10, bottom: 10, left: 6, right: 4 }}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss emergency exception notice"
                  >
                    <Text style={styles.workerCancelBannerDismissText}>
                      Dismiss
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  styles.messagesButton,
                  pressed && { opacity: 0.95 },
                ]}
                onPress={() => router.push("/(app)/messages")}
              >
                <View style={styles.iconWithBadge}>
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={20}
                    color="#0F172A"
                  />
                  {unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
                </View>
                <Text style={styles.secondaryButtonText}>Messages</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && { opacity: 0.95 },
                  { marginBottom: 10 },
                ]}
                onPress={() => router.push("/(app)/received-reviews")}
              >
                <Ionicons name="star-outline" size={20} color="#0F172A" />
                <Text style={styles.secondaryButtonText}>Received reviews</Text>
              </Pressable>

              <Text style={styles.sectionTitle}>Your recent shifts</Text>

              {shifts.length === 0 ? (
                <Text style={styles.empty}>
                  You have not posted shifts yet.
                </Text>
              ) : (
                <>
                  <View style={styles.carouselRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Previous shift"
                      onPress={() =>
                        scrollBusinessCardTo(businessCarouselIndex - 1)
                      }
                      disabled={!canGoPrevBusinessCard}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.carouselNavBtnInline,
                        styles.carouselNavBtnSide,
                        (!canGoPrevBusinessCard || pressed) && {
                          opacity: !canGoPrevBusinessCard ? 0.35 : 0.85,
                        },
                      ]}
                    >
                      <Ionicons name="chevron-back" size={15} color="#0F172A" />
                    </Pressable>

                    <View
                      style={styles.carouselCenter}
                      onLayout={(e) =>
                        setBusinessCarouselWidth(e.nativeEvent.layout.width)
                      }
                    >
                      <FlatList
                        ref={(node) => {
                          businessCarouselRef.current = node;
                        }}
                        data={businessRecentList}
                        keyExtractor={(item) => item.id}
                        horizontal
                        pagingEnabled
                        decelerationRate="fast"
                        snapToInterval={businessPageWidth}
                        snapToAlignment="start"
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.businessCardsRow}
                        getItemLayout={(_, index) => ({
                          length: businessPageWidth,
                          offset: businessPageWidth * index,
                          index,
                        })}
                        onMomentumScrollEnd={(e) => {
                          const cardWidth = businessPageWidth;
                          const index = Math.round(
                            e.nativeEvent.contentOffset.x / cardWidth,
                          );
                          setBusinessCarouselIndex(
                            Math.max(
                              0,
                              Math.min(index, businessRecentList.length - 1),
                            ),
                          );
                        }}
                        renderItem={({ item: shift }) => (
                          <View style={{ width: businessPageWidth }}>
                            <View style={styles.businessItemCard}>
                              <View style={styles.itemTopRow}>
                                <Text
                                  style={styles.itemTitle}
                                  numberOfLines={1}
                                >
                                  {shift.title}
                                </Text>
                                <Text style={styles.chip}>
                                  {statusLabel[shift.status] ?? shift.status}
                                </Text>
                              </View>

                              <Text style={styles.meta} numberOfLines={1}>
                                {shift.location}
                              </Text>
                              <Text style={styles.meta}>
                                {formatDateTime(shift.startTime)}
                                {shift.endTime
                                  ? ` • ${formatDateTime(shift.endTime)}`
                                  : ""}
                              </Text>
                              <Text
                                style={styles.rate}
                              >{`€${shift.hourlyRate}/hr`}</Text>
                            </View>
                          </View>
                        )}
                      />
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Next shift"
                      onPress={() =>
                        scrollBusinessCardTo(businessCarouselIndex + 1)
                      }
                      disabled={!canGoNextBusinessCard}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.carouselNavBtnInline,
                        styles.carouselNavBtnSide,
                        (!canGoNextBusinessCard || pressed) && {
                          opacity: !canGoNextBusinessCard ? 0.35 : 0.85,
                        },
                      ]}
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={15}
                        color="#0F172A"
                      />
                    </Pressable>
                  </View>

                  {businessRecentList.length > 1 ? (
                    <View style={styles.carouselDotsRow}>
                      {businessRecentList.map((shift, idx) => {
                        const active = idx === businessCarouselIndex;
                        return (
                          <View
                             
                            key={idx}
                            style={[
                              styles.carouselDot,
                              active && styles.carouselDotActive,
                            ]}
                          />
                        );
                      })}
                    </View>
                  ) : null}

                  {shifts.length > businessRecentList.length ? (
                    <View style={styles.carouselFooterRow}>
                      <Text style={styles.carouselFooterText}>
                        Showing latest {businessRecentList.length} of{" "}
                        {shifts.length}
                      </Text>
                      <Pressable
                        onPress={() => router.push("/(app)/business-shifts")}
                        accessibilityRole="button"
                        accessibilityLabel="View all shifts"
                      >
                        <Text style={styles.carouselFooterLink}>View all</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && { opacity: 0.95 },
            ]}
            onPress={handleLogout}
          >
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={cancelAcceptedModalShift !== null}
        transparent
        animationType="fade"
        onRequestClose={closeCancelAcceptedModal}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeCancelAcceptedModal}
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
                {cancelAcceptedModalShift ? (
                  <Text style={styles.cancelModalSub} numberOfLines={2}>
                    {cancelAcceptedModalShift.title} ·{" "}
                    {formatDateTime(cancelAcceptedModalShift.startTime)}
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
                onPress={closeCancelAcceptedModal}
                accessibilityRole="button"
                accessibilityLabel="Not now"
              >
                <Text style={styles.cancelModalSecondaryBtnText}>Not now</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.cancelModalPrimaryBtn,
                  cancellingAcceptedShiftId === cancelAcceptedModalShift?.id && {
                    opacity: 0.6,
                  },
                ]}
                onPress={() => void handleConfirmWorkerCancel()}
                disabled={
                  !cancelAcceptedModalShift ||
                  cancellingAcceptedShiftId === cancelAcceptedModalShift?.id
                }
                accessibilityRole="button"
                accessibilityLabel="Cancel shift"
              >
                <Ionicons name="close-circle" size={18} color="#92400E" />
                <Text style={styles.cancelModalPrimaryBtnText}>
                  {cancellingAcceptedShiftId === cancelAcceptedModalShift?.id
                    ? "Cancelling…"
                    : "Cancel shift"}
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
                    {formatDateTime(cancelSuccessShift.startTime)}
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

      <WithdrawApplicationDialog
        visible={homeWithdrawDialog != null}
        shiftTitle={homeWithdrawDialog?.title}
        loading={
          homeWithdrawDialog != null &&
          withdrawingShiftId === homeWithdrawDialog.shiftId
        }
        onClose={() => setHomeWithdrawDialog(null)}
        onConfirm={() => {
          void confirmHomeWithdraw();
        }}
      />

      <WithdrawSuccessDialog
        visible={homeWithdrawSuccess != null}
        shiftTitle={homeWithdrawSuccess?.title}
        onDismiss={() => setHomeWithdrawSuccess(null)}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  container: { flex: 1, backgroundColor: "#F6F8FC" },
  content: { padding: 20 },

  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F6F8FC",
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },

  title: { fontSize: 26, fontWeight: "900", color: "#0F172A" },
  subtitle: { marginTop: 6, color: "#475569", fontSize: 14 },

  kpiRow: { marginTop: 14, flexDirection: "row", gap: 12 },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
  },
  kpiLabel: { color: "#64748B", fontWeight: "800", fontSize: 12 },
  kpiValue: { marginTop: 6, fontSize: 20, fontWeight: "900", color: "#0F172A" },

  section: { marginTop: 16 },
  body: { color: "#475569", lineHeight: 20, marginBottom: 12 },
  error: { marginTop: 10, color: "#DC2626", fontWeight: "800" },

  primaryButton: {
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16 },

  secondaryButton: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  messagesButton: {
    marginTop: 10,
    marginBottom: 10,
  },
  profileButton: {
    marginBottom: 10,
  },
  businessProfileButton: {
    marginTop: 10,
    marginBottom: 4,
  },
  secondaryButtonText: { color: "#0F172A", fontWeight: "900", fontSize: 16 },

  iconWithBadge: { position: "relative" },
  unreadDot: {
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

  /* ── Navigation row (Calendar + Shift History) ── */
  navRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
  },
  navButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 14,
  },
  navButtonText: { color: "#0F172A", fontWeight: "900", fontSize: 15 },

  softCard: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 16,
    padding: 14,
  },
  softTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  softText: { marginTop: 6, color: "#475569", lineHeight: 20 },
  softButton: {
    marginTop: 12,
    backgroundColor: "#0F172A",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  softButtonText: { color: "#FFFFFF", fontWeight: "900" },

  paymentAccountCard: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 16,
    padding: 14,
  },
  paymentAccountTitle: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  paymentAccountSub: { marginTop: 6, color: "#475569", lineHeight: 20 },

  connectButton: {
    marginTop: 12,
    backgroundColor: "#0F172A",
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  connectButtonDisabled: { opacity: 0.6 },
  connectButtonText: { color: "#fff", fontWeight: "900" },

  dismissButton: {
    marginTop: 12,
    backgroundColor: "#0F172A",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  dismissButtonText: { color: "#ffffff", fontWeight: "900", fontSize: 14 },

  sectionTitle: {
    marginTop: 18,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  empty: { color: "#64748B", fontWeight: "700" },

  itemCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  businessCardsRow: {
    paddingRight: 0,
  },
  carouselRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  carouselCenter: {
    flex: 1,
    minWidth: 0,
    zIndex: 1,
  },
  businessItemCard: {
    width: "97%",
    alignSelf: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
  },
  carouselNavBtnInline: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 2,
  },
  carouselNavBtnSide: {
    flexShrink: 0,
    marginHorizontal: -16,
    zIndex: 2,
  },
  carouselDotsRow: {
    marginTop: 10,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  carouselDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#CBD5E1",
  },
  carouselDotActive: {
    width: 10,
    borderRadius: 5,
    backgroundColor: BLUE,
  },
  carouselFooterRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  carouselFooterText: {
    color: "#64748B",
    fontWeight: "700",
  },
  carouselFooterLink: {
    color: BLUE,
    fontWeight: "900",
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  itemTitle: { flex: 1, fontSize: 16, fontWeight: "900", color: "#0F172A" },
  meta: { marginTop: 4, color: "#475569", fontWeight: "700" },
  rate: { marginTop: 8, color: "#0F172A", fontWeight: "900" },

  chip: {
    fontSize: 12,
    fontWeight: "900",
    color: BLUE,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  workerApplyRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
    minHeight: 44,
  },
  applyButton: {
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  applyButtonInRow: {
    flex: 1,
  },
  applyButtonText: { color: "#FFFFFF", fontWeight: "900" },
  workerWithdrawIconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WITHDRAW_BTN_BORDER,
    backgroundColor: WITHDRAW_BTN_BG,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },

  earnCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  earnTitle: { fontWeight: "900", color: "#0F172A" },
  earnRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
  },
  earnAmount: { fontSize: 16, fontWeight: "900", color: "#0F172A" },
  paid: { fontWeight: "900", color: "#16A34A" },
  pending: { fontWeight: "900", color: "#F59E0B" },

  logoutButton: {
    marginTop: 18,
    backgroundColor: "#EF4444",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  logoutText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16 },

  connectedPill: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#dcfce7",
    borderWidth: 1,
    borderColor: "#86efac",
    alignItems: "center",
  },
  connectedPillText: { color: "#166534", fontWeight: "700" },

  connectButtonOutline: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#0F172A",
  },
  connectButtonOutlineText: { color: "#0F172A" },

  /* ── Employer cancelled shift(s) banner (same row layout as upcoming) ── */
  employerCancelBanner: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FDBA74",
    borderRadius: 14,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 8,
  },
  employerCancelBannerMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  employerCancelBannerDismissBtn: {
    flexShrink: 0,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FDBA74",
  },
  employerCancelBannerDismissText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#9A3412",
  },
  employerCancelBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFEDD5",
    alignItems: "center",
    justifyContent: "center",
  },
  employerCancelBannerContent: {
    flex: 1,
    minWidth: 0,
  },
  employerCancelBannerTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#9A3412",
  },
  employerCancelBannerSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#C2410C",
  },

  /* ── Worker: emergency exception accepted (green, same layout as employer cancel) ── */
  workerEmergencyAcceptedBanner: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    borderRadius: 14,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 8,
  },
  workerEmergencyAcceptedBannerMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  workerEmergencyAcceptedBannerDismissBtn: {
    flexShrink: 0,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#6EE7B7",
  },
  workerEmergencyAcceptedBannerDismissText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#166534",
  },
  workerEmergencyAcceptedBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
  },
  workerEmergencyAcceptedBannerContent: {
    flex: 1,
    minWidth: 0,
  },
  workerEmergencyAcceptedBannerTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#14532D",
  },
  workerEmergencyAcceptedBannerSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#166534",
  },

  /* ── Worker: emergency exception declined (blue, same layout) ── */
  workerEmergencyRejectedBanner: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#93C5FD",
    borderRadius: 14,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 8,
  },
  workerEmergencyRejectedBannerMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  workerEmergencyRejectedBannerDismissBtn: {
    flexShrink: 0,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#93C5FD",
  },
  workerEmergencyRejectedBannerDismissText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#1E40AF",
  },
  workerEmergencyRejectedBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  workerEmergencyRejectedBannerContent: {
    flex: 1,
    minWidth: 0,
  },
  workerEmergencyRejectedBannerTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#1E3A8A",
  },
  workerEmergencyRejectedBannerSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#1D4ED8",
  },

  /* ── Worker cancelled accepted shift(s) banner (business) ── */
  workerCancelBanner: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FDBA74",
    borderRadius: 14,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 8,
  },
  workerCancelBannerMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  workerCancelBannerDismissBtn: {
    flexShrink: 0,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FDBA74",
  },
  workerCancelBannerDismissText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#9A3412",
  },
  workerCancelBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFEDD5",
    alignItems: "center",
    justifyContent: "center",
  },
  workerCancelBannerContent: {
    flex: 1,
    minWidth: 0,
  },
  workerCancelBannerTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#9A3412",
  },
  workerCancelBannerSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#C2410C",
  },

  /* ── Upcoming shift notification banner ── */
  upcomingBanner: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 14,
    padding: 12,
  },
  upcomingBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  upcomingBannerContent: {
    flex: 1,
  },
  upcomingBannerTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#1E3A8A",
  },
  upcomingBannerSub: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: "700",
    color: "#1D4ED8",
  },

  /* ── Accepted shift cards ── */
  acceptedCard: {
    borderWidth: 1.5,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  acceptedCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  acceptedCardTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "900",
    color: "#0F172A",
  },
  acceptedCardRate: {
    fontSize: 14,
    fontWeight: "900",
    color: BLUE,
  },
  acceptedCardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  acceptedCardMeta: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  acceptedCancelBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#F59E0B",
    borderRadius: 14,
    paddingVertical: 12,
  },
  acceptedCancelBtnText: { color: "#92400E", fontWeight: "900" },
  acceptedCancelHint: {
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

  /* ── View all in Calendar link ── */
  viewCalendarLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 4,
    marginBottom: 6,
  },
  viewCalendarLinkText: {
    color: BLUE,
    fontWeight: "900",
    fontSize: 14,
  },
});
