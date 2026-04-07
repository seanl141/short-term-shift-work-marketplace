import { useCallback, useState } from "react";
import {
  ActivityIndicator,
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
import { getUserProfile, updateBusinessProfile } from "../../lib/profile";
import { AppTextNoticeModal } from "../../components/AppTextNoticeModal";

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

export default function BusinessProfileScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid ?? "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [saveSuccessOpen, setSaveSuccessOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!uid) {
      router.replace("/(auth)/login");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const profileData = await getUserProfile(uid);
      if (!profileData || profileData.role !== "business") {
        router.replace("/(app)/home");
        return;
      }

      setProfile(profileData);
      setFullName(profileData.fullName ?? auth.currentUser?.displayName ?? "");
      setPhone(profileData.phone ?? "");
      setBusinessName(profileData.businessName ?? "");
      setBusinessAddress(profileData.businessAddress ?? "");
      setBusinessDescription(profileData.businessDescription ?? "");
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
    const trimmedBusinessName = businessName.trim();
    const trimmedAddress = businessAddress.trim();
    const trimmedDescription = businessDescription.trim();

    if (!trimmedName || !trimmedPhone) {
      setError("Please complete your full name and phone number.");
      return;
    }

    if (!trimmedBusinessName || !trimmedAddress) {
      setError("Please add your business name and address.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await updateBusinessProfile(uid, {
        fullName: trimmedName,
        phone: trimmedPhone,
        businessName: trimmedBusinessName,
        businessAddress: trimmedAddress,
        businessDescription: trimmedDescription,
      });

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              fullName: trimmedName,
              phone: trimmedPhone,
              businessName: trimmedBusinessName,
              businessAddress: trimmedAddress,
              businessDescription: trimmedDescription || null,
            }
          : prev,
      );

      setSaveSuccessOpen(true);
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
            <Text style={styles.title}>Business Profile</Text>
            <Text style={styles.subtitle}>
              Update the details workers see when deciding to accept shifts.
            </Text>

            <Text style={styles.label}>Contact name</Text>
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

            <Text style={styles.label}>Business name</Text>
            <TextInput
              style={styles.input}
              value={businessName}
              onChangeText={setBusinessName}
              placeholder="Business name"
              placeholderTextColor="#94A3B8"
              cursorColor={BLUE}
              selectionColor={BLUE}
            />

            <Text style={styles.label}>Business address</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={businessAddress}
              onChangeText={setBusinessAddress}
              placeholder="Street, city, postcode"
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={3}
              cursorColor={BLUE}
              selectionColor={BLUE}
            />

            <Text style={styles.label}>Business description (optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={businessDescription}
              onChangeText={setBusinessDescription}
              placeholder="What should workers know about your business?"
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={4}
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

      <AppTextNoticeModal
        visible={saveSuccessOpen}
        title="Profile updated"
        message="Your business profile has been saved."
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
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#0F172A",
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 14,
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

