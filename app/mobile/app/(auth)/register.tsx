import { useEffect, useState } from "react";
import {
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
import { Link, useRouter , useLocalSearchParams } from "expo-router";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
<<<<<<< HEAD

import type { RegisterInput, UserProfile, UserRole } from "@shiftmarketplace/shared";
=======
import { useLocalSearchParams } from "expo-router";
import type { RegisterInput, UserProfile, UserRole } from "@/lib/shared";
>>>>>>> feature/read-cv
import { auth, db } from "../../lib/firebase";
import { getOnboardingIntentRole } from "../../lib/onboardingIntent";
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_COUNTRY_OPTIONS,
  isValidPhoneNumber,
  toStoredPhoneNumber,
  type PhoneCountryOption,
} from "../../lib/phone";

const BLUE = "#1D4ED8";
const FIRESTORE_TIMEOUT_MS = 10000;

const withTimeout = async <T,>(promise: Promise<T>, ms: number) => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("timeout")), ms);
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

const errorMessageFor = (error: unknown) => {
  if (!error || typeof error !== "object") {
    return "Unable to create account. Please try again.";
  }

  const code = "code" in error ? String(error.code) : "";
  const message = "message" in error ? String(error.message) : "";
  switch (code) {
    case "auth/email-already-in-use":
      return "That email address is already in use.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "unavailable":
    case "deadline-exceeded":
      return "Unable to reach Firestore. Is the emulator running?";
    default:
      if (message === "timeout") {
        return "Unable to reach Firestore. Is the emulator running?";
      }
      return "Unable to create account. Please try again.";
  }
};

export default function RegisterScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ intent?: string }>();
  const roleFromParams: UserRole | null =
    params.intent === "worker" ? "worker" : params.intent === "business" ? "business" : null;
  const [intentRole, setIntentRole] = useState<UserRole | null>(roleFromParams);
  const [form, setForm] = useState<RegisterInput & { confirmPassword: string }>({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountryOption>(DEFAULT_PHONE_COUNTRY);
  const [phonePickerVisible, setPhonePickerVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (roleFromParams) {
      setIntentRole(roleFromParams);
      return;
    }

    void getOnboardingIntentRole().then((stored) => {
      if (!active) return;
      if (stored) {
        setIntentRole(stored);
      } else {
        // Enforce initial selection on the landing screen.
        router.replace("/");
      }
    });

    return () => {
      active = false;
    };
  }, [roleFromParams, router]);

  const updateField = (
    field: keyof (RegisterInput & { confirmPassword: string }),
    value: string,
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleRegister = async () => {
    setError(null);

    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim();
    const password = form.password;
    const confirmPassword = form.confirmPassword;

    if (!fullName || !email || !phone || !password || !confirmPassword) {
      setError("Please complete all fields.");
      return;
    }

    if (!isValidPhoneNumber(phoneCountry, phone)) {
      setError(phoneCountry.validationMessage);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      if (!intentRole) {
        setError("Please choose how you want to use ShiftNow first.");
        return;
      }

      const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );

      await updateProfile(credential.user, { displayName: fullName });

      const profile: UserProfile = {
        uid: credential.user.uid,
        fullName,
        email,
        phone: toStoredPhoneNumber(phoneCountry, phone),
        createdAt: new Date().toISOString(),
        role: null,
      };

      await withTimeout(
        setDoc(doc(db, "users", credential.user.uid), profile),
        FIRESTORE_TIMEOUT_MS,
      );

      router.replace({
        pathname: "/(onboarding)/role",
        params: { intent: intentRole },
      });
    } catch (err: any) {
      setError(errorMessageFor(err));
    } finally {
      setLoading(false);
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
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>
            Use your details to set up your profile
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Full name"
            placeholderTextColor="#94A3B8"
            cursorColor={BLUE}
            selectionColor={BLUE}
            value={form.fullName}
            onChangeText={(value) => updateField("fullName", value)}
          />
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#94A3B8"
            cursorColor={BLUE}
            selectionColor={BLUE}
            autoCapitalize="none"
            keyboardType="email-address"
            value={form.email}
            onChangeText={(value) => updateField("email", value)}
          />

          <View style={styles.phoneRow}>
            <Pressable
              style={({ pressed }) => [
                styles.phonePrefixButton,
                pressed && styles.pressed,
              ]}
              onPress={() => setPhonePickerVisible(true)}
            >
              <Text style={styles.phonePrefixText}>
                {phoneCountry.flag} {phoneCountry.dialCode}
              </Text>
            </Pressable>
            <TextInput
              style={[styles.input, styles.phoneInput]}
              placeholder={phoneCountry.placeholder}
              placeholderTextColor="#94A3B8"
              cursorColor={BLUE}
              selectionColor={BLUE}
              keyboardType="phone-pad"
              value={form.phone}
              onChangeText={(value) => updateField("phone", value)}
            />
          </View>

          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#94A3B8"
            cursorColor={BLUE}
            selectionColor={BLUE}
            secureTextEntry
            value={form.password}
            onChangeText={(value) => updateField("password", value)}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm password"
            placeholderTextColor="#94A3B8"
            cursorColor={BLUE}
            selectionColor={BLUE}
            secureTextEntry
            value={form.confirmPassword}
            onChangeText={(value) => updateField("confirmPassword", value)}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={({ pressed }) => [
              styles.button,
              pressed && { opacity: 0.95 },
              loading && { opacity: 0.6 },
            ]}
            onPress={handleRegister}
            disabled={loading}
          >
            <Text style={styles.buttonText}>
              {loading ? "Creating account..." : "Create account"}
            </Text>
          </Pressable>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/(auth)/login" style={styles.link}>
              Sign in
            </Link>
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={phonePickerVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setPhonePickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPhonePickerVisible(false)}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Choose a country code</Text>
            {PHONE_COUNTRY_OPTIONS.map((option) => (
              <Pressable
                key={option.code}
                style={({ pressed }) => [
                  styles.optionRow,
                  phoneCountry.code === option.code && styles.optionRowActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => {
                  setPhoneCountry(option);
                  setPhonePickerVisible(false);
                }}
              >
                <Text style={styles.optionTitle}>
                  {option.flag} {option.name} ({option.dialCode})
                </Text>
                <Text style={styles.optionSubtext}>{option.placeholder}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F6F8FC",
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    justifyContent: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0F172A",
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 18,
    color: "#475569",
    fontSize: 14,
  },
  label: {
    marginBottom: 8,
    color: "#334155",
    fontSize: 13,
    fontWeight: "700",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    backgroundColor: "#F8FAFC",
    color: "#0F172A",
  },
  phoneRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 12,
  },
  phonePrefixButton: {
    minWidth: 84,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
  },
  phonePrefixText: {
    color: "#0F172A",
    fontWeight: "600",
    fontSize: 16,
  },
  phoneInput: {
    flex: 1,
    marginBottom: 0,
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
  error: {
    color: "#DC2626",
    marginBottom: 8,
    fontWeight: "600",
  },
  footer: {
    marginTop: 16,
    alignItems: "center",
    gap: 6,
  },
  footerText: {
    color: "#475569",
  },
  link: {
    color: BLUE,
    fontWeight: "800",
  },
<<<<<<< HEAD
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  optionRow: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
  },
  optionRowActive: {
    borderColor: BLUE,
    backgroundColor: "#EFF6FF",
  },
  optionTitle: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "700",
  },
  optionSubtext: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 4,
  },
  pressed: {
    opacity: 0.92,
  },
=======
>>>>>>> feature/read-cv
});
