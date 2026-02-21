import { useState } from "react";
import {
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
import { useRouter } from "expo-router";
import { doc, setDoc } from "firebase/firestore";
import * as Location from "expo-location";
import type { UserProfile, UserRole } from "@shiftmarketplace/shared";
import { auth, db } from "../../lib/firebase";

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

export default function RoleSelectionScreen() {
  const router = useRouter();
  const [role, setRole] = useState<UserRole | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [businessDescription, setBusinessDescription] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [skills, setSkills] = useState("");
  const [experienceSummary, setExperienceSummary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const requestLocation = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert(
          "Location permission",
          "We could not access your location. You can continue without it.",
        );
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

  const handleContinue = async () => {
    const validationError = buildErrorMessage(role, {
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
      const payload: Partial<UserProfile> = {
        role,
      };

      if (role === "business") {
        payload.businessName = businessName.trim();
        payload.businessDescription = businessDescription.trim();
        payload.businessAddress = businessAddress.trim();
      }

      if (role === "worker") {
        payload.location = await requestLocation();
        payload.skills = skills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        payload.experienceSummary = experienceSummary.trim() || null;
      }

      await setDoc(doc(db, "users", user.uid), payload, { merge: true });
      router.replace("/(app)/home");
    } catch {
      setError("Unable to save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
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
            Choose how you want to use the marketplace.
          </Text>

          <Pressable
            style={[
              styles.optionCard,
              role === "worker" && styles.optionCardSelected,
            ]}
            onPress={() => setRole("worker")}
          >
            <Text style={styles.optionTitle}>I am a worker</Text>
            <Text style={styles.optionText}>
              Browse and apply for shifts. We will try to use your location.
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.optionCard,
              role === "business" && styles.optionCardSelected,
            ]}
            onPress={() => setRole("business")}
          >
            <Text style={styles.optionTitle}>I am a business owner</Text>
            <Text style={styles.optionText}>
              Post shifts and hire workers for your business.
            </Text>
          </Pressable>

          {role === "worker" && (
            <View style={styles.section}>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Experience summary (e.g. 2 years hospitality, barista)"
                value={experienceSummary}
                onChangeText={setExperienceSummary}
                multiline
                numberOfLines={3}
              />
              <TextInput
                style={styles.input}
                placeholder="Skills (comma-separated, e.g. Barista, Customer service)"
                value={skills}
                onChangeText={setSkills}
              />
            </View>
          )}

          {role === "business" && (
            <View style={styles.section}>
              <TextInput
                style={styles.input}
                placeholder="Business name"
                value={businessName}
                onChangeText={setBusinessName}
              />
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Business description"
                value={businessDescription}
                onChangeText={setBusinessDescription}
                multiline
                numberOfLines={3}
              />
              <TextInput
                style={styles.input}
                placeholder="Address or postcode"
                value={businessAddress}
                onChangeText={setBusinessAddress}
              />
            </View>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
              saving && styles.buttonDisabled,
            ]}
            onPress={handleContinue}
            disabled={saving}
          >
            <Text style={styles.buttonText}>
              {saving ? "Saving..." : "Continue"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f7f4f1",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
    color: "#1d1c1a",
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 16,
    color: "#5b554f",
  },
  optionCard: {
    borderWidth: 1,
    borderColor: "#e1dad3",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    backgroundColor: "#faf9f7",
  },
  optionCardSelected: {
    borderColor: "#0f766e",
    backgroundColor: "#eaf4f3",
  },
  optionTitle: {
    fontWeight: "600",
    color: "#1d1c1a",
  },
  optionText: {
    marginTop: 6,
    color: "#5b554f",
  },
  section: {
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: "#e1dad3",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    backgroundColor: "#faf9f7",
  },
  textArea: {
    height: 90,
    textAlignVertical: "top",
  },
  button: {
    backgroundColor: "#0f766e",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
  },
  error: {
    color: "#b91c1c",
    marginBottom: 8,
  },
});
