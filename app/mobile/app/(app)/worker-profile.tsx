import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [parsedSkills, setParsedSkills] = useState<string[]>([]);
  const [cvState, setCvState] = useState<WorkerCvFormState>(emptyWorkerCvState);

  const loadProfile = useCallback(async () => {
    if (!uid) {
      router.replace("/(auth)/login");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const profileData = await getUserProfile(uid);

      if (!profileData || profileData.role !== "worker") {
        router.replace("/(app)/home");
        return;
      }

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

      Alert.alert("Profile updated", "Your worker profile has been saved.");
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
    marginTop: -8,
    color: "#475569",
    fontSize: 14,
    lineHeight: 20,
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
});

export default WorkerProfileScreen;
