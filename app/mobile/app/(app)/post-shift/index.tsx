import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
<<<<<<< HEAD
import { router, useLocalSearchParams } from "expo-router";
import type { CreateShiftInput } from "@shiftmarketplace/shared";
import {
  getShiftStartTimeBounds,
  SHIFT_MAX_DURATION_HOURS,
  SHIFT_MAX_DURATION_MS,
  validateShiftScheduleBounds,
  validateShiftStartTimeWindow,
} from "@shiftmarketplace/shared";
import {
  createShift,
  getShiftsByIds,
  updatePostedShift,
} from "../../../api/shifts";
import { AppTextNoticeModal } from "../../../components/AppTextNoticeModal";
import {
  APP_NOTICE_BLUE,
  AppNoticeModal,
  appNoticeModalStyles,
} from "../../../components/AppNoticeModal";
=======
import { router } from "expo-router";
import type { CreateShiftInput } from "@/lib/shared";
import { createShift } from "../../../api/shifts";
>>>>>>> feature/read-cv

const BLUE = APP_NOTICE_BLUE;

type PickerValue = Date;

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function formatDisplay(date: Date) {
  return date.toLocaleString("en-IE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function clampInt(n: number, min: number, max: number) {
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function daysInMonth(year: number, monthIndex0: number) {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function startWeekday(year: number, monthIndex0: number) {
  // 0 = Sunday ... 6 = Saturday
  return new Date(year, monthIndex0, 1).getDay();
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function setTimeParts(base: Date, hour24: number, minute: number) {
  const next = new Date(base);
  next.setHours(hour24);
  next.setMinutes(minute);
  next.setSeconds(0);
  next.setMilliseconds(0);
  return next;
}

function setDateParts(
  base: Date,
  year: number,
  monthIndex0: number,
  day: number,
) {
  const next = new Date(base);
  next.setFullYear(year);
  next.setMonth(monthIndex0);
  next.setDate(day);
  return next;
}

function to12Hour(hour24: number) {
  const isPM = hour24 >= 12;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return { hour12, isPM };
}

function to24Hour(hour12: number, isPM: boolean) {
  const h = clampInt(hour12, 1, 12);
  if (isPM) return h === 12 ? 12 : h + 12;
  return h === 12 ? 0 : h;
}

function initialScheduleForNewShift(): { start: Date; end: Date } {
  const { min, max } = getShiftStartTimeBounds();
  const wantStart = Date.now() + 2 * 60 * 60 * 1000;
  const startMs = Math.min(Math.max(wantStart, min.getTime()), max.getTime());
  const start = new Date(startMs);
  const end = new Date(startMs + 2 * 60 * 60 * 1000);
  return { start, end };
}

function dayFullyOutsideShiftWindow(
  viewYear: number,
  viewMonth: number,
  day: number,
  win: { min: Date; max: Date },
): boolean {
  const sod = new Date(viewYear, viewMonth, day, 0, 0, 0, 0);
  const eod = new Date(viewYear, viewMonth, day, 23, 59, 59, 999);
  return eod.getTime() < win.min.getTime() || sod.getTime() > win.max.getTime();
}

function StartTimeWindowErrorModal({
  visible,
  message,
  onDismiss,
}: {
  visible: boolean;
  message: string;
  onDismiss: () => void;
}) {
  return (
    <AppNoticeModal visible={visible} onDismiss={onDismiss}>
      <View style={appNoticeModalStyles.iconWrap}>
        <Ionicons name="time-outline" size={28} color={BLUE} />
      </View>
      <Text style={appNoticeModalStyles.title}>Start time not allowed</Text>
      <Text style={appNoticeModalStyles.body}>{message}</Text>
      <Text style={appNoticeModalStyles.hint}>
        Allowed window: 1–48 hours from now.
      </Text>
    </AppNoticeModal>
  );
}

/** Required-field validation — same visual language as schedule notices. */
function MissingFieldsModal({
  visible,
  onDismiss,
}: {
  visible: boolean;
  onDismiss: () => void;
}) {
  const items = ["Job title", "Location", "Hourly rate (€)"];
  return (
    <AppNoticeModal visible={visible} onDismiss={onDismiss}>
      <View style={appNoticeModalStyles.iconWrapLimit}>
        <Ionicons name="alert-circle-outline" size={30} color="#B45309" />
      </View>
      <Text style={appNoticeModalStyles.title}>Required fields</Text>
      <Text style={appNoticeModalStyles.bodyIntro}>
        Add the following before you can post this shift:
      </Text>
      <View style={appNoticeModalStyles.checklist}>
        {items.map((label) => (
          <View key={label} style={appNoticeModalStyles.checklistRow}>
            <View style={appNoticeModalStyles.checklistBullet} />
            <Text style={appNoticeModalStyles.checklistText}>{label}</Text>
          </View>
        ))}
      </View>
    </AppNoticeModal>
  );
}

function InvalidRateModal({
  visible,
  onDismiss,
}: {
  visible: boolean;
  onDismiss: () => void;
}) {
  return (
    <AppNoticeModal visible={visible} onDismiss={onDismiss}>
      <View style={appNoticeModalStyles.iconWrapLimit}>
        <Ionicons name="cash-outline" size={28} color="#B45309" />
      </View>
      <Text style={appNoticeModalStyles.title}>Invalid rate</Text>
      <Text
        style={[
          appNoticeModalStyles.body,
          appNoticeModalStyles.bodySpacingBeforeBtn,
        ]}
      >
        Please enter a valid hourly rate (e.g. 14.50).
      </Text>
    </AppNoticeModal>
  );
}

/** Schedule validation (duration, order) — matches app card style, not system Alert. */
function ScheduleNoticeModal({
  visible,
  title,
  body,
  hint,
  variant,
  onDismiss,
}: {
  visible: boolean;
  title: string;
  body: string;
  hint?: string;
  variant: "limit" | "times";
  onDismiss: () => void;
}) {
  const limit = variant === "limit";
  return (
    <AppNoticeModal visible={visible} onDismiss={onDismiss}>
      <View
        style={
          limit
            ? appNoticeModalStyles.iconWrapLimit
            : appNoticeModalStyles.iconWrap
        }
      >
        <Ionicons
          name={limit ? "hourglass-outline" : "swap-vertical-outline"}
          size={28}
          color={limit ? "#B45309" : BLUE}
        />
      </View>
      <Text style={appNoticeModalStyles.title}>{title}</Text>
      <Text
        style={[
          appNoticeModalStyles.body,
          !hint && appNoticeModalStyles.bodySpacingBeforeBtn,
        ]}
      >
        {body}
      </Text>
      {hint ? <Text style={appNoticeModalStyles.hint}>{hint}</Text> : null}
    </AppNoticeModal>
  );
}

function scheduleNoticeFromBoundsMessage(message: string): {
  title: string;
  body: string;
  hint?: string;
  variant: "limit" | "times";
} {
  const limitPhrase = `${SHIFT_MAX_DURATION_HOURS} hours`;
  if (message.toLowerCase().includes(limitPhrase.toLowerCase())) {
    return {
      title: `Shifts are limited to ${SHIFT_MAX_DURATION_HOURS} hours`,
      body: `From start to finish, one shift can run for at most ${SHIFT_MAX_DURATION_HOURS} hours. Shorten the block or change your start time so the end falls within that window.`,
      hint: "Need longer coverage? Post another shift right after this one.",
      variant: "limit",
    };
  }
  return {
    title: "Check start and end",
    body: message,
    hint: undefined,
    variant: "times",
  };
}

function DateTimeModal({
  visible,
  title,
  value,
  onCancel,
  onConfirm,
  timeWindow,
  onStartTimeWindowError,
}: {
  visible: boolean;
  title: string;
  value: PickerValue;
  onCancel: () => void;
  onConfirm: (next: PickerValue) => void;
  /** When set (start picker only), restricts date/time to the business posting window. */
  timeWindow?: { min: Date; max: Date };
  onStartTimeWindowError?: (message: string) => void;
}) {
  // Month being viewed in the calendar
  const [viewYear, setViewYear] = useState(value.getFullYear());
  const [viewMonth, setViewMonth] = useState(value.getMonth()); // 0-index

  // Selected date (day) inside the modal
  const [selected, setSelected] = useState<Date>(value);

  // Time inputs (12-hr + AM/PM)
  const initial12 = to12Hour(value.getHours());
  const [hourText, setHourText] = useState(String(initial12.hour12));
  const [minText, setMinText] = useState(pad2(value.getMinutes()));
  const [isPM, setIsPM] = useState(initial12.isPM);

  // When opening for a different value, refresh internal state
  // (Modal stays mounted on iOS sometimes, so this prevents stale state.)
  useMemo(() => {
    if (!visible) return null;
    setViewYear(value.getFullYear());
    setViewMonth(value.getMonth());
    setSelected(value);

    const t12 = to12Hour(value.getHours());
    setHourText(String(t12.hour12));
    setMinText(pad2(value.getMinutes()));
    setIsPM(t12.isPM);
    return null;
  }, [visible, value]);

  const monthLabel = useMemo(() => {
    const d = new Date(viewYear, viewMonth, 1);
    return d.toLocaleString("en-IE", { month: "long", year: "numeric" });
  }, [viewYear, viewMonth]);

  const calendarCells = useMemo(() => {
    const firstWeekday = startWeekday(viewYear, viewMonth);
    const totalDays = daysInMonth(viewYear, viewMonth);

    const cells: { key: string; day: number | null }[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ key: `e-${i}`, day: null });
    }
    for (let day = 1; day <= totalDays; day++) {
      cells.push({ key: `d-${day}`, day });
    }
    // pad to full weeks (optional)
    while (cells.length % 7 !== 0) {
      cells.push({ key: `t-${cells.length}`, day: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedDateLabel = useMemo(() => {
    return selected.toLocaleDateString("en-IE", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }, [selected]);

  const timePreview = useMemo(() => {
    const h12 = clampInt(parseInt(hourText, 10), 1, 12);
    const m = clampInt(parseInt(minText, 10), 0, 59);
    return `${h12}:${pad2(m)} ${isPM ? "PM" : "AM"}`;
  }, [hourText, minText, isPM]);

  const goPrevMonth = () => {
    const d = new Date(viewYear, viewMonth, 1);
    d.setMonth(d.getMonth() - 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const goNextMonth = () => {
    const d = new Date(viewYear, viewMonth, 1);
    d.setMonth(d.getMonth() + 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const selectDay = (day: number) => {
    // keep time from `selected`, only change date
    const next = setDateParts(selected, viewYear, viewMonth, day);
    setSelected(next);
  };

  const confirm = () => {
    const h12 = clampInt(parseInt(hourText, 10), 1, 12);
    const m = clampInt(parseInt(minText, 10), 0, 59);
    const hour24 = to24Hour(h12, isPM);
    const next = setTimeParts(selected, hour24, m);
    if (timeWindow) {
      const v = validateShiftStartTimeWindow(next.toISOString());
      if (!v.ok) {
        onStartTimeWindowError?.(v.message);
        return;
      }
    }
    onConfirm(next);
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={modalStyles.backdrop}>
        <View style={modalStyles.sheet}>
          <View style={modalStyles.header}>
            <Text style={modalStyles.headerTitle}>{title}</Text>
            <Pressable
              onPress={onCancel}
              hitSlop={10}
              style={modalStyles.iconBtn}
            >
              <Ionicons name="close" size={22} color="#0F172A" />
            </Pressable>
          </View>

          <View style={modalStyles.section}>
            <Text style={modalStyles.sectionLabel}>Selected date</Text>
            <View style={modalStyles.selectedRow}>
              <Ionicons name="calendar-outline" size={18} color={BLUE} />
              <Text style={modalStyles.selectedText}>{selectedDateLabel}</Text>
            </View>

            <View style={modalStyles.calendarCard}>
              <View style={modalStyles.monthRow}>
                <Pressable
                  onPress={goPrevMonth}
                  style={modalStyles.monthBtn}
                  hitSlop={10}
                >
                  <Ionicons name="chevron-back" size={18} color="#0F172A" />
                </Pressable>
                <Text style={modalStyles.monthLabel}>{monthLabel}</Text>
                <Pressable
                  onPress={goNextMonth}
                  style={modalStyles.monthBtn}
                  hitSlop={10}
                >
                  <Ionicons name="chevron-forward" size={18} color="#0F172A" />
                </Pressable>
              </View>

              <View style={modalStyles.weekRow}>
                {["S", "M", "T", "W", "T", "F", "S"].map((w, i) => (
                  <Text key={`${w}-${i}`} style={modalStyles.weekLabel}>
                    {w}
                  </Text>
                ))}
              </View>

              <View style={modalStyles.grid}>
                {calendarCells.map((cell) => {
                  if (!cell.day) {
                    return <View key={cell.key} style={modalStyles.dayCell} />;
                  }
                  const candidate = new Date(viewYear, viewMonth, cell.day);
                  const isSelected = sameDay(candidate, selected);
                  const dayDisabled =
                    !!timeWindow &&
                    dayFullyOutsideShiftWindow(
                      viewYear,
                      viewMonth,
                      cell.day,
                      timeWindow,
                    );
                  return (
                    <Pressable
                      key={cell.key}
                      style={[
                        modalStyles.dayCell,
                        modalStyles.dayBtn,
                        isSelected && modalStyles.daySelected,
                        dayDisabled && modalStyles.dayDisabled,
                      ]}
                      onPress={() => {
                        if (dayDisabled) return;
                        selectDay(cell.day!);
                      }}
                      disabled={dayDisabled}
                    >
                      <Text
                        style={[
                          modalStyles.dayText,
                          isSelected && modalStyles.dayTextSelected,
                          dayDisabled && modalStyles.dayTextDisabled,
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          <View style={modalStyles.section}>
            <Text style={modalStyles.sectionLabel}>Time</Text>

            <View style={modalStyles.timeRow}>
              <View style={modalStyles.timeBox}>
                <Text style={modalStyles.timeBoxLabel}>hour</Text>
                <TextInput
                  value={hourText}
                  onChangeText={(t) => {
                    // allow typing like "3" or "12"
                    const cleaned = t.replace(/[^0-9]/g, "");
                    setHourText(cleaned);
                  }}
                  keyboardType={
                    Platform.OS === "ios" ? "number-pad" : "numeric"
                  }
                  style={modalStyles.timeInput}
                  maxLength={2}
                  placeholder="1"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={modalStyles.timeBox}>
                <Text style={modalStyles.timeBoxLabel}>min</Text>
                <TextInput
                  value={minText}
                  onChangeText={(t) => {
                    const cleaned = t.replace(/[^0-9]/g, "");
                    setMinText(cleaned);
                  }}
                  keyboardType={
                    Platform.OS === "ios" ? "number-pad" : "numeric"
                  }
                  style={modalStyles.timeInput}
                  maxLength={2}
                  placeholder="00"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={modalStyles.ampmBox}>
                <Text style={modalStyles.timeBoxLabel}>AM/PM</Text>
                <View style={modalStyles.ampmToggle}>
                  <Pressable
                    onPress={() => setIsPM(false)}
                    style={[
                      modalStyles.ampmBtn,
                      !isPM && modalStyles.ampmBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        modalStyles.ampmText,
                        !isPM && modalStyles.ampmTextActive,
                      ]}
                    >
                      AM
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setIsPM(true)}
                    style={[
                      modalStyles.ampmBtn,
                      isPM && modalStyles.ampmBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        modalStyles.ampmText,
                        isPM && modalStyles.ampmTextActive,
                      ]}
                    >
                      PM
                    </Text>
                  </Pressable>
                </View>

                <Text style={modalStyles.preview}>{timePreview}</Text>
              </View>
            </View>

            <Text style={modalStyles.helper}>
              Tip: tap the hour/minute and type. Minutes are 00–59.
              {timeWindow
                ? " Start must be between 1 and 48 hours from now."
                : ""}
            </Text>
          </View>

          <View style={modalStyles.footer}>
            <Pressable style={modalStyles.cancelBtn} onPress={onCancel}>
              <Text style={modalStyles.cancelText}>Cancel</Text>
            </Pressable>

            <Pressable style={modalStyles.okBtn} onPress={confirm}>
              <Text style={modalStyles.okText}>OK</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function PostShiftScreen() {
  const params = useLocalSearchParams<{ editShiftId?: string }>();
  const editShiftId =
    typeof params.editShiftId === "string" ? params.editShiftId.trim() : "";
  const isEditMode = Boolean(editShiftId);

  const [loading, setLoading] = useState(false);
  const [prefillLoading, setPrefillLoading] = useState(isEditMode);

  const [form, setForm] = useState({
    title: "",
    description: "",
    location: "",
    hourlyRate: "",
    requiredSkills: "",
  });

  const [startTime, setStartTime] = useState<Date>(
    () => initialScheduleForNewShift().start,
  );
  const [endTime, setEndTime] = useState<Date>(
    () => initialScheduleForNewShift().end,
  );

  const [startOpen, setStartOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [startWindowError, setStartWindowError] = useState<string | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState<{
    title: string;
    body: string;
    hint?: string;
    variant: "limit" | "times";
  } | null>(null);
  const [missingFieldsOpen, setMissingFieldsOpen] = useState(false);
  const [invalidRateOpen, setInvalidRateOpen] = useState(false);
  const [postOutcome, setPostOutcome] = useState<{
    variant: "success" | "error";
    title: string;
    message: string;
  } | null>(null);
  const [textNotice, setTextNotice] = useState<{
    title: string;
    message: string;
    tone: "error" | "info";
    exitOnDismiss?: boolean;
  } | null>(null);

  const shiftStartWindow = useMemo(
    () => getShiftStartTimeBounds(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startOpen],
  );

  useEffect(() => {
    if (!editShiftId) {
      setPrefillLoading(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const shifts = await getShiftsByIds([editShiftId]);
        const s = shifts[0];
        if (cancelled) return;
        if (!s || s.status !== "posted") {
          setTextNotice({
            title: "Unavailable",
            message: "This shift cannot be edited.",
            tone: "info",
            exitOnDismiss: true,
          });
          return;
        }
        setForm({
          title: s.title ?? "",
          description: s.description ?? "",
          location: s.location ?? "",
          hourlyRate: String(s.hourlyRate ?? ""),
          requiredSkills: s.requiredSkills?.length
            ? s.requiredSkills.join(", ")
            : "",
        });
        setStartTime(new Date(s.startTime));
        setEndTime(new Date(s.endTime));
      } catch {
        if (!cancelled) {
          setTextNotice({
            title: "Error",
            message: "Could not load this shift.",
            tone: "error",
            exitOnDismiss: true,
          });
        }
      } finally {
        if (!cancelled) setPrefillLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editShiftId]);

  const submit = async () => {
    if (
      !form.title.trim() ||
      !form.location.trim() ||
      !form.hourlyRate.trim()
    ) {
      setMissingFieldsOpen(true);
      return;
    }

    const rate = Number(form.hourlyRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      setInvalidRateOpen(true);
      return;
    }

    const scheduleCheck = validateShiftScheduleBounds(
      startTime.toISOString(),
      endTime.toISOString(),
    );
    if (!scheduleCheck.ok) {
      setScheduleNotice(scheduleNoticeFromBoundsMessage(scheduleCheck.message));
      return;
    }

    const startCheck = validateShiftStartTimeWindow(startTime.toISOString());
    if (!startCheck.ok) {
      setStartWindowError(startCheck.message);
      return;
    }

    setLoading(true);
    try {
      const payload: CreateShiftInput = {
        title: form.title.trim(),
        description: form.description.trim(),
        location: form.location.trim(),
        hourlyRate: rate,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        requiredSkills: form.requiredSkills
          ? form.requiredSkills
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      };

      if (isEditMode) {
        await updatePostedShift({ shiftId: editShiftId, ...payload });
        setPostOutcome({
          variant: "success",
          title: "Shift updated",
          message: "Your changes have been saved.",
        });
      } else {
        await createShift(payload);
        setPostOutcome({
          variant: "success",
          title: "Shift posted",
          message: "Your shift is now listed so workers can apply.",
        });
      }
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : isEditMode
            ? "Failed to update shift."
            : "Failed to post shift.";
      setPostOutcome({
        variant: "error",
        title: isEditMode ? "Couldn't save changes" : "Couldn't post shift",
        message: msg,
      });
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  const dismissPostOutcome = () => {
    const leave = postOutcome?.variant === "success";
    setPostOutcome(null);
    if (leave) goBack();
  };

  const dismissTextNotice = () => {
    const exit = textNotice?.exitOnDismiss;
    setTextNotice(null);
    if (exit) goBack();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <View style={styles.topRow}>
              <Pressable
                onPress={goBack}
                style={({ pressed }) => [
                  styles.backIcon,
                  pressed && { opacity: 0.85 },
                ]}
                hitSlop={10}
              >
                <Ionicons name="chevron-back" size={22} color="#0F172A" />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>
                  {isEditMode ? "Edit shift" : "Post a Shift"}
                </Text>
                <Text style={styles.subTitle}>
                  {isEditMode
                    ? "You can change details while the shift is open and there are no pending or accepted applicants. Start time must stay between 1 and 48 hours from now."
                    : "Start time must be between 1 and 48 hours from when you post. Add the details below."}
                </Text>
              </View>
            </View>

            {prefillLoading ? (
              <View style={styles.prefillSpinner}>
                <ActivityIndicator size="large" color={BLUE} />
                <Text style={styles.prefillSpinnerText}>Loading shift…</Text>
              </View>
            ) : null}

            {(!isEditMode || !prefillLoading) && (
              <>
                <Text style={styles.label}>Job title *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Barista (Morning shift)"
                  placeholderTextColor="#94A3B8"
                  value={form.title}
                  onChangeText={(v) => setForm((p) => ({ ...p, title: v }))}
                />

                <Text style={styles.label}>Location *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Dublin 2"
                  placeholderTextColor="#94A3B8"
                  value={form.location}
                  onChangeText={(v) => setForm((p) => ({ ...p, location: v }))}
                />

                <Text style={styles.label}>Hourly rate (€) *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 14.50"
                  placeholderTextColor="#94A3B8"
                  value={form.hourlyRate}
                  onChangeText={(v) =>
                    setForm((p) => ({ ...p, hourlyRate: v }))
                  }
                  keyboardType={
                    Platform.OS === "ios" ? "decimal-pad" : "numeric"
                  }
                />

                <Text style={[styles.label, { marginTop: 6 }]}>Schedule</Text>
                <Text style={styles.scheduleHint}>
                  Start: between 1 and 48 hours from now. End must be after
                  start.
                </Text>

                <Pressable
                  style={({ pressed }) => [
                    styles.pickerRow,
                    pressed && { opacity: 0.92 },
                  ]}
                  onPress={() => setStartOpen(true)}
                >
                  <View style={styles.pickerLeft}>
                    <Ionicons name="calendar-outline" size={18} color={BLUE} />
                    <View>
                      <Text style={styles.pickerLabel}>Start *</Text>
                      <Text style={styles.pickerValue}>
                        {formatDisplay(startTime)}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#64748B" />
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.pickerRow,
                    pressed && { opacity: 0.92 },
                  ]}
                  onPress={() => setEndOpen(true)}
                >
                  <View style={styles.pickerLeft}>
                    <Ionicons name="time-outline" size={18} color={BLUE} />
                    <View>
                      <Text style={styles.pickerLabel}>End *</Text>
                      <Text style={styles.pickerValue}>
                        {formatDisplay(endTime)}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#64748B" />
                </Pressable>

                <Text style={styles.label}>Description</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="What will the worker do? Any dress code?"
                  placeholderTextColor="#94A3B8"
                  value={form.description}
                  onChangeText={(v) =>
                    setForm((p) => ({ ...p, description: v }))
                  }
                  multiline
                  numberOfLines={4}
                />

                <Text style={styles.label}>Required skills</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Comma-separated (e.g. Barista, Customer service)"
                  placeholderTextColor="#94A3B8"
                  value={form.requiredSkills}
                  onChangeText={(v) =>
                    setForm((p) => ({ ...p, requiredSkills: v }))
                  }
                />

                <Pressable
                  onPress={submit}
                  disabled={loading || prefillLoading}
                  style={({ pressed }) => [
                    styles.submit,
                    pressed && !loading && !prefillLoading && { opacity: 0.95 },
                    (loading || prefillLoading) && { opacity: 0.6 },
                  ]}
                >
                  <Text style={styles.submitText}>
                    {loading
                      ? isEditMode
                        ? "Saving..."
                        : "Posting..."
                      : isEditMode
                        ? "Save changes"
                        : "Post shift"}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>

        <DateTimeModal
          visible={startOpen && (!isEditMode || !prefillLoading)}
          title="Start time"
          value={startTime}
          timeWindow={shiftStartWindow}
          onCancel={() => setStartOpen(false)}
          onStartTimeWindowError={(msg) => setStartWindowError(msg)}
          onConfirm={(next) => {
            setStartOpen(false);
            setStartTime(next);
            const maxEnd = new Date(next.getTime() + SHIFT_MAX_DURATION_MS);
            // If end is now before start, nudge end to +2 hours to keep backend valid
            if (endTime <= next) {
              const bumped = new Date(next);
              bumped.setHours(bumped.getHours() + 2);
              setEndTime(bumped);
            } else if (endTime.getTime() > maxEnd.getTime()) {
              setEndTime(maxEnd);
            }
          }}
        />

        <DateTimeModal
          visible={endOpen && (!isEditMode || !prefillLoading)}
          title="End time"
          value={endTime}
          onStartTimeWindowError={(msg) => setStartWindowError(msg)}
          onCancel={() => setEndOpen(false)}
          onConfirm={(next) => {
            setEndOpen(false);
            if (next <= startTime) {
              setScheduleNotice({
                title: "End time comes first",
                body: "The shift has to end after it starts. Pick a later time on the same day or the next day.",
                hint: undefined,
                variant: "times",
              });
              return;
            }
            const maxEnd = new Date(
              startTime.getTime() + SHIFT_MAX_DURATION_MS,
            );
            if (next.getTime() > maxEnd.getTime()) {
              setScheduleNotice({
                title: `Shifts are limited to ${SHIFT_MAX_DURATION_HOURS} hours`,
                body: `That end time would make this shift longer than ${SHIFT_MAX_DURATION_HOURS} hours. Choose an earlier end, or move the start time so your block fits.`,
                hint: "For very long jobs, split them into two (or more) shifts.",
                variant: "limit",
              });
              return;
            }
            setEndTime(next);
          }}
        />

        <StartTimeWindowErrorModal
          visible={startWindowError !== null}
          message={startWindowError ?? ""}
          onDismiss={() => setStartWindowError(null)}
        />

        <ScheduleNoticeModal
          visible={scheduleNotice !== null}
          title={scheduleNotice?.title ?? ""}
          body={scheduleNotice?.body ?? ""}
          hint={scheduleNotice?.hint}
          variant={scheduleNotice?.variant ?? "times"}
          onDismiss={() => setScheduleNotice(null)}
        />

        <MissingFieldsModal
          visible={missingFieldsOpen}
          onDismiss={() => setMissingFieldsOpen(false)}
        />

        <InvalidRateModal
          visible={invalidRateOpen}
          onDismiss={() => setInvalidRateOpen(false)}
        />

        <AppTextNoticeModal
          visible={textNotice !== null}
          title={textNotice?.title ?? ""}
          message={textNotice?.message ?? ""}
          tone={textNotice?.tone === "info" ? "info" : "error"}
          onDismiss={dismissTextNotice}
        />

        <AppNoticeModal
          visible={postOutcome !== null}
          onDismiss={dismissPostOutcome}
        >
          {postOutcome ? (
            <>
              {postOutcome.variant === "success" ? (
                <View style={appNoticeModalStyles.iconWrapSuccess}>
                  <Ionicons name="checkmark-circle" size={32} color="#16A34A" />
                </View>
              ) : (
                <View style={appNoticeModalStyles.iconWrapLimit}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={30}
                    color="#B45309"
                  />
                </View>
              )}
              <Text style={appNoticeModalStyles.title}>
                {postOutcome.title}
              </Text>
              <Text
                style={[
                  appNoticeModalStyles.body,
                  appNoticeModalStyles.bodySpacingBeforeBtn,
                ]}
              >
                {postOutcome.message}
              </Text>
            </>
          ) : null}
        </AppNoticeModal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F8FC" },
  content: { padding: 20, paddingBottom: 40 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 2,
  },
  topRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  backIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 26, fontWeight: "900", color: "#0F172A" },
  subTitle: { marginTop: 6, color: "#475569", fontWeight: "700" },
  prefillSpinner: {
    paddingVertical: 28,
    alignItems: "center",
    gap: 12,
  },
  prefillSpinnerText: { color: "#64748B", fontWeight: "700" },

  label: {
    marginTop: 16,
    marginBottom: 8,
    color: "#0F172A",
    fontWeight: "900",
  },
  scheduleHint: {
    marginTop: -4,
    marginBottom: 10,
    color: "#64748B",
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: "#0F172A",
    fontWeight: "700",
  },
  textArea: {
    minHeight: 110,
    textAlignVertical: "top",
  },

  pickerRow: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  pickerLeft: { flexDirection: "row", gap: 12, alignItems: "center" },
  pickerLabel: { color: "#64748B", fontWeight: "900", fontSize: 12 },
  pickerValue: { color: "#0F172A", fontWeight: "900", marginTop: 2 },

  submit: {
    marginTop: 18,
    backgroundColor: BLUE,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  submitText: { color: "#FFFFFF", fontWeight: "900", fontSize: 16 },
});

const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 18,
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  headerTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  section: { paddingHorizontal: 16, paddingTop: 14 },
  sectionLabel: { color: "#64748B", fontWeight: "900", fontSize: 12 },
  selectedRow: {
    marginTop: 10,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  selectedText: { color: "#0F172A", fontWeight: "900" },

  calendarCard: {
    marginTop: 12,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
  },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  monthBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  monthLabel: { fontWeight: "900", color: "#0F172A" },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  weekLabel: {
    width: `${100 / 7}%` as any,
    textAlign: "center",
    color: "#94A3B8",
    fontWeight: "900",
  },

  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 8 },
  dayCell: {
    width: `${100 / 7}%` as any,
    padding: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  dayBtn: { borderRadius: 12 },
  daySelected: { backgroundColor: BLUE },
  dayDisabled: { opacity: 0.32 },
  dayText: { color: "#0F172A", fontWeight: "900" },
  dayTextSelected: { color: "#FFFFFF" },
  dayTextDisabled: { color: "#94A3B8" },

  timeRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    alignItems: "flex-end",
  },
  timeBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 12,
  },
  timeBoxLabel: { color: "#64748B", fontWeight: "900", fontSize: 12 },
  timeInput: {
    marginTop: 8,
    fontSize: 26,
    fontWeight: "900",
    color: "#0F172A",
    paddingVertical: 6,
  },
  ampmBox: {
    flex: 1.2,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 12,
  },
  ampmToggle: {
    marginTop: 8,
    flexDirection: "row",
    backgroundColor: "#E2E8F0",
    borderRadius: 14,
    padding: 3,
  },
  ampmBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
  },
  ampmBtnActive: { backgroundColor: "#FFFFFF" },
  ampmText: { fontWeight: "900", color: "#64748B" },
  ampmTextActive: { color: BLUE },
  preview: { marginTop: 10, fontWeight: "900", color: "#0F172A" },
  helper: { marginTop: 10, color: "#64748B", fontWeight: "700" },

  footer: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    paddingTop: 14,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cancelText: { fontWeight: "900", color: "#0F172A" },
  okBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    backgroundColor: BLUE,
  },
  okText: { fontWeight: "900", color: "#FFFFFF" },
});
