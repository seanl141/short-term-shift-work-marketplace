import { Fragment, useEffect, useState } from "react";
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
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, setDoc } from "firebase/firestore";
import * as Location from "expo-location";
import {
  dedupeWorkerSkills,
  type UserProfile,
  type UserRole,
} from "@/lib/shared";
import WorkerProfileFields from "../../components/worker/WorkerProfileFields";
import { auth, db } from "../../lib/firebase";
import {
  buildWorkerProfileDetailsPatch,
  getUserProfile,
} from "../../lib/profile";
import {
  clearOnboardingIntentRole,
  getOnboardingIntentRole,
} from "../../lib/onboardingIntent";
import { AppTextNoticeModal } from "../../components/AppTextNoticeModal";
import {
  emptyWorkerCvState,
  errorMessageFor,
  type WorkerCvFormState,
  workerCvStateFromProfile,
} from "../../lib/workerProfileForm";
import { uploadAndProcessWorkerCv } from "../../lib/workerCvFlow";

const BLUE = "#1D4ED8";

const buildErrorMessage = (
  role: UserRole | null,
  fields: Record<string, string> & { experienceSummary?: string },
) => {
  if (!role) {
    return "Please choose whether you are a worker or a business owner.";
  }

  if (role === "business") {
    if (!fields.businessName) {
      return "Please enter your business name.";
    }
    if (!fields.businessDescription) {
      return "Please add a short business description.";
    }
    if (!fields.businessAddress) {
      return "Please provide a business address or postcode.";
    }
  }

  if (role === "worker") {
    if (!(fields.experienceSummary ?? "").trim()) {
      return "Please add a short summary of your experience.";
    }
  }

  return null;
};

function RoleSelectionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ intent?: string }>();
  const roleFromParams: UserRole | null =
    params.intent === "worker"
      ? "worker"
      : params.intent === "business"
        ? "business"
        : null;

  const [initializing, setInitializing] = useState(true);
  const [fixedRole, setFixedRole] = useState<UserRole | null>(roleFromParams);
  const [businessName, setBusinessName] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [experienceSummary, setExperienceSummary] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [parsedSkills, setParsedSkills] = useState<string[]>([]);
  const [cvState, setCvState] = useState<WorkerCvFormState>(emptyWorkerCvState);
  const [cvBusy, setCvBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locationNoticeOpen, setLocationNoticeOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (roleFromParams) {
      setFixedRole(roleFromParams);
      return;
    }

    void getOnboardingIntentRole().then((stored) => {
      if (!active) {
        return;
      }

      if (stored) {
        setFixedRole(stored);
      } else {
        router.replace("/");
      }
    });

    return () => {
      active = false;
    };
  }, [roleFromParams, router]);

  useEffect(() => {
    let active = true;
    const user = auth.currentUser;

    if (!user) {
      router.replace("/(auth)/login");
      return;
    }

    void getUserProfile(user.uid)
      .then((profile) => {
        if (!active || !profile) {
          return;
        }

        setBusinessName(profile.businessName ?? "");
        setBusinessDescription(profile.businessDescription ?? "");
        setBusinessAddress(profile.businessAddress ?? "");
        setExperienceSummary(profile.experienceSummary ?? "");
        setSelectedSkills(dedupeWorkerSkills(profile.skills ?? []));
        setParsedSkills(dedupeWorkerSkills(profile.parsedSkills ?? []));
        setCvState(workerCvStateFromProfile(profile));
      })
      .catch(() => {
        if (active) {
          setError("Unable to load your saved onboarding details right now.");
        }
      })
      .finally(() => {
        if (active) {
          setInitializing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  const requestLocation = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationNoticeOpen(true);
        return null;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
    } catch {
      return null;
    }
  };

  const handleSelectCv = async () => {
    const uid = auth.currentUser?.uid ?? "";
    if (!uid) {
      router.replace("/(auth)/login");
      return;
    }

    setError(null);
    setCvBusy(true);

    try {
      const processedCv = await uploadAndProcessWorkerCv(
        uid,
        (partialState) => {
          setCvState((prev) => ({
            ...prev,
            ...partialState,
          }));
        },
      );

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
          prev.cvParsingStatus === "processing" ||
          prev.cvParsingStatus === "uploaded"
            ? "failed"
            : prev.cvParsingStatus,
        cvParsingError: message,
        cvStatusMessage: message,
      }));
      setError(message);
    } finally {
      setCvBusy(false);
    }
  };

  const handleContinue = async () => {
    const validationError = buildErrorMessage(fixedRole, {
      businessName: businessName.trim(),
      businessDescription: businessDescription.trim(),
      businessAddress: businessAddress.trim(),
      experienceSummary: experienceSummary.trim(),
    });

    if (validationError) {
      setError(validationError);
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      router.replace("/(auth)/login");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      if (!fixedRole) {
        setError("Please choose how you want to use ShiftNow first.");
        return;
      }

      const payload: Partial<UserProfile> = { role: fixedRole };

      if (fixedRole === "business") {
        payload.businessName = businessName.trim();
        payload.businessDescription = businessDescription.trim();
        payload.businessAddress = businessAddress.trim();
      }

      if (fixedRole === "worker") {
        payload.location = await requestLocation();
        Object.assign(
          payload,
          buildWorkerProfileDetailsPatch({
            experienceSummary,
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
          }),
        );
      }

      await setDoc(doc(db, "users", user.uid), payload, { merge: true });
      await clearOnboardingIntentRole();
      router.replace("/(app)/home");
    } catch (saveError) {
      setError(
        errorMessageFor(
          saveError,
          "Unable to save your profile. Please try again.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Fragment>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.title}>Tell us about you</Text>
            <Text style={styles.subtitle}>
              Tell us a little more so we can set up your profile.
            </Text>

            {initializing ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="large" color={BLUE} />
              </View>
            ) : null}

            {!initializing && fixedRole === "worker" ? (
              <View style={styles.section}>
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
                  isOnboarding
                  onSelectCv={handleSelectCv}
                />
                {!cvState.cvPath ? (
                  <Text style={styles.cvPrompt}>
                    You can continue without a CV, but uploading one now helps
                    us prefill your skills and gives employers more context when
                    they review your profile.
                  </Text>
                ) : null}
              </View>
            ) : null}

            {!initializing && fixedRole === "business" ? (
              <View style={styles.section}>
                <TextInput
                  style={styles.input}
                  placeholder="Business name"
                  placeholderTextColor="#94A3B8"
                  value={businessName}
                  onChangeText={setBusinessName}
                  cursorColor={BLUE}
                  selectionColor={BLUE}
                />
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Business description"
                  placeholderTextColor="#94A3B8"
                  value={businessDescription}
                  onChangeText={setBusinessDescription}
                  multiline
                  numberOfLines={3}
                  cursorColor={BLUE}
                  selectionColor={BLUE}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Address or postcode"
                  placeholderTextColor="#94A3B8"
                  value={businessAddress}
                  onChangeText={setBusinessAddress}
                  cursorColor={BLUE}
                  selectionColor={BLUE}
                />
              </View>
            ) : null}

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              style={({ pressed }) => [
                styles.button,
                pressed && { opacity: 0.95 },
                (saving || initializing) && { opacity: 0.6 },
              ]}
              onPress={handleContinue}
              disabled={saving || initializing}
            >
              <Text style={styles.buttonText}>
                {saving ? "Saving..." : "Continue"}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppTextNoticeModal
        visible={locationNoticeOpen}
        title="Location permission"
        message="We could not access your location. You can continue without it."
        tone="info"
        onDismiss={() => setLocationNoticeOpen(false)}
      />
    </Fragment>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F6F8FC",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
    gap: 14,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0F172A",
  },
  subtitle: {
    marginTop: -8,
    color: "#475569",
    fontSize: 14,
    lineHeight: 20,
  },
  loadingState: {
    paddingVertical: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  section: {
    marginTop: 2,
    gap: 12,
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
  textArea: {
    minHeight: 92,
    textAlignVertical: "top",
  },
  cvPrompt: {
    color: "#475569",
    fontSize: 13,
    lineHeight: 18,
  },
  error: {
    color: "#DC2626",
    fontWeight: "700",
  },
  button: {
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 6,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
  },
});

export default RoleSelectionScreen;
