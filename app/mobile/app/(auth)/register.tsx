import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Link, useRouter } from "expo-router";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { useLocalSearchParams } from "expo-router";
import type { RegisterInput, UserProfile, UserRole } from "@shiftmarketplace/shared";
import { auth, db } from "../../lib/firebase";
import { getOnboardingIntentRole } from "../../lib/onboardingIntent";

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
  const [form, setForm] = useState<RegisterInput>({
    fullName: "",
    email: "",
    phone: "",
    password: "",
  });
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

  const updateField = (field: keyof RegisterInput, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleRegister = async () => {
    setError(null);

    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim();
    const password = form.password;

    if (!fullName || !email || !phone || !password) {
      setError("Please complete all fields.");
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
        phone,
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
        <TextInput
          style={styles.input}
          placeholder="Phone number"
          placeholderTextColor="#94A3B8"
          cursorColor={BLUE}
          selectionColor={BLUE}
          keyboardType="phone-pad"
          value={form.phone}
          onChangeText={(value) => updateField("phone", value)}
        />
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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
    backgroundColor: "#F6F8FC",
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
});