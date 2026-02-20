import { useState } from "react";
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
import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import type { RegisterInput, UserProfile } from "@shiftmarketplace/shared";
import { auth, db } from "../../lib/firebase";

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
  const [form, setForm] = useState<RegisterInput>({
    fullName: "",
    email: "",
    phone: "",
    password: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
      const phoneQuery = query(
        collection(db, "users"),
        where("phone", "==", phone),
      );
      const phoneSnapshot = await withTimeout(
        getDocs(phoneQuery),
        FIRESTORE_TIMEOUT_MS,
      );
      if (!phoneSnapshot.empty) {
        setError("That phone number is already in use.");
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
      router.replace("/(app)/home");
    } catch (err: any) {
      console.log("REGISTER ERROR raw:", err);
      console.log("REGISTER ERROR code:", err?.code);
      console.log("REGISTER ERROR message:", err?.message);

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
          value={form.fullName}
          onChangeText={(value) => updateField("fullName", value)}
        />
        <TextInput
          style={styles.input}
          placeholder="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          value={form.email}
          onChangeText={(value) => updateField("email", value)}
        />
        <TextInput
          style={styles.input}
          placeholder="Phone number"
          keyboardType="phone-pad"
          value={form.phone}
          onChangeText={(value) => updateField("phone", value)}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          secureTextEntry
          value={form.password}
          onChangeText={(value) => updateField("password", value)}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          style={({ pressed }) => [
            styles.button,
            pressed && styles.buttonPressed,
            loading && styles.buttonDisabled,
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
    backgroundColor: "#f7f4f1",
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
    marginBottom: 20,
    color: "#5b554f",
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
  footer: {
    marginTop: 16,
    alignItems: "center",
    gap: 6,
  },
  footerText: {
    color: "#5b554f",
  },
  link: {
    color: "#0f766e",
    fontWeight: "600",
  },
});
