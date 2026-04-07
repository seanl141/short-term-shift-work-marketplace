import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  dedupeWorkerSkills,
  type UserProfile,
} from "@/lib/shared";
import { SafeAreaView } from "react-native-safe-area-context";
import WorkerProfileFields from "../../components/worker/WorkerProfileFields";
import { auth } from "../../lib/firebase";
<<<<<<< HEAD
import { getUserProfile, updateWorkerProfile } from "../../lib/profile";
import { getMyNoShowCount30d } from "../../api/shifts";
import { AppTextNoticeModal } from "../../components/AppTextNoticeModal";

const BLUE = "#1D4ED8";

/** Warning colors only — layout matches other profile fields */
const NO_SHOW_THEME = {
  label: "#92400E",
  value: "#B45309",
  icon: "#B45309",
  fieldBg: "#FFF7ED",
  fieldBorder: "#FDBA74",
} as const;

const NO_SHOW_HELP_TITLE = "No-Show Records (Last 30 days)";
const NO_SHOW_HELP_BODY =
  "This number is how many times, in the last 30 days, an employer reported that you did not attend a shift you had already been accepted for.";
const NO_SHOW_HELP_BUSINESS =
  "The same rolling 30-day count is shown to businesses when you apply, so they can make informed hiring decisions.";

const errorMessageFor = (error: unknown) => {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return "Unable to save your profile. Please try again.";
};

export default function WorkerProfileScreen() {
=======
import {
  getUserProfile,
  updateWorkerProfile,
} from "../../lib/profile";
import {
  emptyWorkerCvState,
  errorMessageFor,
  type WorkerCvFormState,
  workerCvStateFromProfile,
} from "../../lib/workerProfileForm";
import { uploadAndProcessWorkerCv } from "../../lib/workerCvFlow";

const BLUE = "#1D4ED8";

function WorkerProfileScreen() {
>>>>>>> feature/read-cv
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cvBusy, setCvBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [experienceSummary, setExperienceSummary] = useState("");
<<<<<<< HEAD
  const [skills, setSkills] = useState("");
  const [noShowCount30d, setNoShowCount30d] = useState(0);
  const [noShowHelpVisible, setNoShowHelpVisible] = useState(false);
  const [saveSuccessOpen, setSaveSuccessOpen] = useState(false);
=======
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [parsedSkills, setParsedSkills] = useState<string[]>([]);
  const [cvState, setCvState] = useState<WorkerCvFormState>(emptyWorkerCvState);
>>>>>>> feature/read-cv

  const loadProfile = useCallback(async () => {
    if (!uid) {
      router.replace("/(auth)/login");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [profileData, recentNoShows] = await Promise.all([
        getUserProfile(uid),
        getMyNoShowCount30d().catch(() => 0),
      ]);

      if (!profileData || profileData.role !== "worker") {
        router.replace("/(app)/home");
        return;
      }

      setNoShowCount30d(typeof recentNoShows === "number" ? recentNoShows : 0);
      setProfile(profileData);
      setFullName(profileData.fullName ?? auth.currentUser?.displayName ?? "");
      setPhone(profileData.phone ?? "");
      setExperienceSummary(profileData.experienceSummary ?? "");
      setSelectedSkills(dedupeWorkerSkills(profileData.skills ?? []));
      setParsedSkills(dedupeWorkerSkills(profileData.parsedSkills ?? []));
      setCvState(workerCvStateFromProfile(profileData));
    } catch {
      setError("Unable to load your profile right now.");
    } finally {
      setLoading(false);
    }
  }, [router, uid]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile]),
  );

  const handleSelectCv = useCallback(async () => {
    if (!uid) {
      router.replace("/(auth)/login");
      return;
    }

    setError(null);
    setCvBusy(true);

    try {
      const processedCv = await uploadAndProcessWorkerCv(uid, (partialState) => {
        setCvState((prev) => ({
          ...prev,
          ...partialState,
        }));
      });

      if (!processedCv) {
        return;
      }

      setParsedSkills(processedCv.parsedSkills);
      setSelectedSkills((prev) =>
        dedupeWorkerSkills([...prev, ...processedCv.parsedSkills]),
      );
      setCvState(processedCv.cvState);
    } catch (cvError) {
      const message = errorMessageFor(
        cvError,
        "Unable to upload your CV right now. Please try again.",
      );
      setCvState((prev) => ({
        ...prev,
        cvParsingStatus:
          prev.cvParsingStatus === "processing" || prev.cvParsingStatus === "uploaded"
            ? "failed"
            : prev.cvParsingStatus,
        cvParsingError: message,
        cvStatusMessage: message,
      }));
      setError(message);
    } finally {
      setCvBusy(false);
    }
  }, [router, uid]);

  const handleSave = async () => {
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedSummary = experienceSummary.trim();

    if (!trimmedName || !trimmedPhone) {
      setError("Please complete your full name and phone number.");
      return;
    }

    if (!trimmedSummary) {
      setError("Please add a short summary of your experience.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await updateWorkerProfile(uid, {
        fullName: trimmedName,
        phone: trimmedPhone,
        experienceSummary: trimmedSummary,
        skills: selectedSkills,
        parsedSkills,
        cvFileName: cvState.cvFileName,
        cvContentType: cvState.cvContentType,
        cvSizeBytes: cvState.cvSizeBytes,
        cvPath: cvState.cvPath,
        cvUrl: cvState.cvUrl,
        cvUploadedAt: cvState.cvUploadedAt,
        cvProcessedAt: cvState.cvProcessedAt,
        cvParsingStatus: cvState.cvParsingStatus,
        cvParsingError: cvState.cvParsingError,
      });

      const nextProfile: UserProfile | null = profile
        ? {
            ...profile,
            fullName: trimmedName,
            phone: trimmedPhone,
            experienceSummary: trimmedSummary,
            skills: selectedSkills,
            parsedSkills,
            cvFileName: cvState.cvFileName,
            cvContentType: cvState.cvContentType,
            cvSizeBytes: cvState.cvSizeBytes,
            cvPath: cvState.cvPath,
            cvUrl: cvState.cvUrl,
            cvUploadedAt: cvState.cvUploadedAt,
            cvProcessedAt: cvState.cvProcessedAt,
            cvParsingStatus: cvState.cvParsingStatus,
            cvParsingError: cvState.cvParsingError,
          }
        : profile;

      setProfile(nextProfile);
      setCvState((prev) => ({
        ...prev,
        cvStatusMessage:
          prev.cvStatusMessage ?? "Your worker profile has been saved.",
      }));

      setSaveSuccessOpen(true);
    } catch (saveError) {
      setError(errorMessageFor(saveError, "Unable to save your profile."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={BLUE} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.headerRow}>
            <Pressable
              style={({ pressed }) => [
                styles.backButton,
                pressed && { opacity: 0.8 },
              ]}
              onPress={() => router.back()}
            >
              <Ionicons name="chevron-back" size={20} color="#0F172A" />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Worker Profile</Text>
            <Text style={styles.subtitle}>
              Keep your details current so businesses can review your profile,
              skills, and CV before shortlisting you.
            </Text>

            <Text style={styles.label}>Full name</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Full name"
              placeholderTextColor="#94A3B8"
              cursorColor={BLUE}
              selectionColor={BLUE}
            />

            <Text style={styles.label}>Email</Text>
            <View style={styles.readOnlyField}>
              <Text style={styles.readOnlyText}>
                {profile?.email ?? auth.currentUser?.email ?? "No email"}
              </Text>
            </View>

            <Text style={styles.label}>Phone number</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="Phone number"
              placeholderTextColor="#94A3B8"
              keyboardType="phone-pad"
              cursorColor={BLUE}
              selectionColor={BLUE}
            />

            <WorkerProfileFields
              experienceSummary={experienceSummary}
              onExperienceSummaryChange={setExperienceSummary}
              selectedSkills={selectedSkills}
              onSelectedSkillsChange={setSelectedSkills}
              parsedSkills={parsedSkills}
              cvFileName={cvState.cvFileName}
              cvContentType={cvState.cvContentType}
              cvSizeBytes={cvState.cvSizeBytes}
              cvParsingStatus={cvState.cvParsingStatus}
              cvParsingError={cvState.cvParsingError}
              cvStatusMessage={cvState.cvStatusMessage}
              cvBusy={cvBusy}
              onSelectCv={handleSelectCv}
            />

            <View style={styles.labelWithHelpRow}>
              <Text style={styles.noShowLabelInline}>
                No-Show Records (Last 30 days)
              </Text>
              <Pressable
                style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
                onPress={() => setNoShowHelpVisible(true)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="What are no-show records?"
              >
                <Ionicons
                  name="help-circle-outline"
                  size={18}
                  color={NO_SHOW_THEME.icon}
                />
              </Pressable>
            </View>
            <View
              style={[styles.readOnlyField, styles.noShowReadOnlyField]}
              accessibilityRole="text"
              accessibilityLabel={`No-show records in the last 30 days: ${noShowCount30d}`}
            >
              <Text style={[styles.readOnlyText, styles.noShowReadOnlyText]}>
                {noShowCount30d}
              </Text>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              style={({ pressed }) => [
                styles.saveButton,
                pressed && { opacity: 0.95 },
                saving && { opacity: 0.6 },
              ]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveButtonText}>
                {saving ? "Saving..." : "Save profile"}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={noShowHelpVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNoShowHelpVisible(false)}
      >
        <Pressable
          style={styles.helpModalOverlay}
          onPress={() => setNoShowHelpVisible(false)}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        >
          <Pressable
            style={styles.helpModalCard}
            onPress={(e) => e.stopPropagation()}
            accessibilityViewIsModal
          >
            <View style={styles.helpModalTopRow}>
              <View style={styles.helpModalIconBadge}>
                <Ionicons
                  name="help-circle-outline"
                  size={26}
                  color={BLUE}
                />
              </View>
              <Pressable
                style={({ pressed }) => [
                  styles.helpModalCloseBtn,
                  pressed && { opacity: 0.75 },
                ]}
                onPress={() => setNoShowHelpVisible(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={22} color="#64748B" />
              </Pressable>
            </View>

            <Text style={styles.helpModalTitle}>{NO_SHOW_HELP_TITLE}</Text>

            <ScrollView
              style={styles.helpModalScroll}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <Text style={styles.helpModalBody}>{NO_SHOW_HELP_BODY}</Text>
              <View style={styles.helpModalCallout}>
                <Ionicons
                  name="briefcase-outline"
                  size={20}
                  color={BLUE}
                  style={styles.helpModalCalloutIcon}
                />
                <Text style={styles.helpModalCalloutText}>
                  {NO_SHOW_HELP_BUSINESS}
                </Text>
              </View>
            </ScrollView>

            <Pressable
              style={({ pressed }) => [
                styles.helpModalPrimaryBtn,
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => setNoShowHelpVisible(false)}
            >
              <Text style={styles.helpModalPrimaryBtnText}>Got it</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <AppTextNoticeModal
        visible={saveSuccessOpen}
        title="Profile updated"
        message="Your worker profile has been saved."
        tone="success"
        onDismiss={() => setSaveSuccessOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F6F8FC",
  },
  container: {
    flex: 1,
    backgroundColor: "#F6F8FC",
  },
  content: {
    padding: 20,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F6F8FC",
  },
  headerRow: {
    marginBottom: 12,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  backText: {
    color: "#0F172A",
    fontWeight: "800",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
    gap: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#0F172A",
  },
  subtitle: {
<<<<<<< HEAD
    marginTop: 6,
    marginBottom: 14,
=======
    marginTop: -8,
>>>>>>> feature/read-cv
    color: "#475569",
    fontSize: 14,
    lineHeight: 20,
  },
  labelWithHelpRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginBottom: 8,
    maxWidth: "100%",
  },
  noShowLabelInline: {
    color: NO_SHOW_THEME.label,
    fontWeight: "800",
    fontSize: 13,
  },
  noShowReadOnlyField: {
    borderColor: NO_SHOW_THEME.fieldBorder,
    backgroundColor: NO_SHOW_THEME.fieldBg,
  },
  noShowReadOnlyText: {
    color: NO_SHOW_THEME.value,
  },
  label: {
    color: "#334155",
    fontWeight: "800",
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
    color: "#0F172A",
  },
  readOnlyField: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: "#F8FAFC",
  },
  readOnlyText: {
    color: "#475569",
    fontWeight: "600",
  },
  error: {
    color: "#DC2626",
    fontWeight: "700",
  },
  saveButton: {
    marginTop: 2,
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },

  helpModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  helpModalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
  helpModalTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  helpModalIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  helpModalCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  helpModalTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: -0.3,
    marginTop: 4,
    marginBottom: 16,
  },
  helpModalScroll: {
    maxHeight: 220,
    marginBottom: 18,
  },
  helpModalBody: {
    fontSize: 15,
    lineHeight: 23,
    color: "#475569",
    fontWeight: "600",
  },
  helpModalCallout: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  helpModalCalloutIcon: {
    marginTop: 1,
  },
  helpModalCalloutText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 21,
    color: "#1E3A8A",
    fontWeight: "700",
  },
  helpModalPrimaryBtn: {
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  helpModalPrimaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },
});

export default WorkerProfileScreen;
