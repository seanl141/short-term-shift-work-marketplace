import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { Ionicons } from "@expo/vector-icons";
import { auth } from "../lib/firebase";
import { setOnboardingIntentRole } from "../lib/onboardingIntent";

const BLUE = "#1D4ED8";

export default function Index() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        router.replace("/(app)/home");
      }
      setChecking(false);
    });
    return unsub;
  }, [router]);

  if (checking) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={BLUE} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.top}>
          <View style={styles.logoCircle}>
            <Ionicons name="people-outline" size={34} color="#ffffff" />
          </View>
          <Text style={styles.title}>ShiftNow</Text>
          <Text style={styles.tagline}>Find urgent work.</Text>
          <Text style={styles.tagline}>Fill urgent shifts.</Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [styles.primaryAction, pressed && { opacity: 0.95 }]}
            onPress={() =>
              void setOnboardingIntentRole("worker").then(() =>
                router.push({ pathname: "/(auth)/register", params: { intent: "worker" } }),
              )
            }
          >
            <View style={styles.actionRow}>
              <View style={styles.actionLeft}>
                <Ionicons name="briefcase-outline" size={18} color={BLUE} />
                <Text style={styles.primaryActionText}>I’m looking for Work</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={BLUE} />
            </View>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.primaryAction, pressed && { opacity: 0.95 }]}
            onPress={() =>
              void setOnboardingIntentRole("business").then(() =>
                router.push({ pathname: "/(auth)/register", params: { intent: "business" } }),
              )
            }
          >
            <View style={styles.actionRow}>
              <View style={styles.actionLeft}>
                <Ionicons name="storefront-outline" size={18} color={BLUE} />
                <Text style={styles.primaryActionText}>I’m Hiring Staff</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={BLUE} />
            </View>
          </Pressable>

          <Pressable onPress={() => router.push("/(auth)/login")}>
            <Text style={styles.login}>Log in</Text>
          </Pressable>

          <Pressable onPress={() => router.push("/(auth)/register")}>
            <Text style={styles.learn}>Learn how it works</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  safe: {
    flex: 1,
    backgroundColor: BLUE,
  },
  container: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
    justifyContent: "space-between",
  },
  top: {
    alignItems: "center",
    marginTop: 50,
  },
  logoCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  title: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 0.2,
    marginBottom: 10,
  },
  tagline: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 14,
    marginTop: 2,
  },
  actions: {
    gap: 12,
  },
  primaryAction: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  primaryActionText: {
    color: BLUE,
    fontSize: 14,
    fontWeight: "700",
  },
  login: {
    marginTop: 8,
    textAlign: "center",
    color: "rgba(255,255,255,0.92)",
    fontWeight: "700",
  },
  learn: {
    textAlign: "center",
    color: "rgba(255,255,255,0.75)",
    textDecorationLine: "underline",
  },
});