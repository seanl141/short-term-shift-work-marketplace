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
import type { UserProfile } from "@shiftmarketplace/shared";
import { SafeAreaView } from "react-native-safe-area-context";
import { auth } from "../../lib/firebase";
import { getUserProfile, updateWorkerProfile } from "../../lib/profile";

const BLUE = "#1D4ED8";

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
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [experienceSummary, setExperienceSummary] = useState("");
  const [skills, setSkills] = useState("");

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
      setSkills((profileData.skills ?? []).join(", "));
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

  const handleSave = async () => {
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedSummary = experienceSummary.trim();
    const parsedSkills = skills
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);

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
        skills: parsedSkills,
      });

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              fullName: trimmedName,
              phone: trimmedPhone,
              experienceSummary: trimmedSummary,
              skills: parsedSkills,
            }
          : prev,
      );

      Alert.alert("Profile updated", "Your worker profile has been saved.");
    } catch (saveError) {
      setError(errorMessageFor(saveError));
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
              Update the details businesses see when reviewing your profile.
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

            <Text style={styles.label}>Experience summary</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={experienceSummary}
              onChangeText={setExperienceSummary}
              placeholder="Tell businesses about your experience"
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={4}
              cursorColor={BLUE}
              selectionColor={BLUE}
            />

            <Text style={styles.label}>Skills</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={skills}
              onChangeText={setSkills}
              placeholder="Comma-separated, e.g. Barista, Customer service"
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={3}
              cursorColor={BLUE}
              selectionColor={BLUE}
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
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#0F172A",
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 18,
    color: "#475569",
    fontSize: 14,
    lineHeight: 20,
  },
  label: {
    marginBottom: 8,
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
    marginBottom: 14,
    backgroundColor: "#F8FAFC",
    color: "#0F172A",
  },
  textArea: {
    minHeight: 96,
    textAlignVertical: "top",
  },
  readOnlyField: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 14,
    backgroundColor: "#F8FAFC",
  },
  readOnlyText: {
    color: "#475569",
    fontWeight: "600",
  },
  error: {
    color: "#DC2626",
    fontWeight: "700",
    marginBottom: 12,
  },
  saveButton: {
    marginTop: 6,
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
