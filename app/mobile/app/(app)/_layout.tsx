import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { getUserRole } from "../../lib/profile";

export default function AppLayout() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) {
        return;
      }

      if (!user) {
        router.replace("/(auth)/login");
        setChecking(false);
        return;
      }

      try {
        const role = await getUserRole(user.uid);
        if (!role) {
          router.replace("/(onboarding)/role");
        }
      } catch {
        router.replace("/(onboarding)/role");
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  if (checking) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#1D4ED8" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="home"
        options={{ headerBackVisible: false, gestureEnabled: false }}
      />
      <Stack.Screen name="worker-profile" />
      <Stack.Screen name="messages/index" />
      <Stack.Screen name="messages/[chatId]" />
      <Stack.Screen name="messages/new" />
    </Stack>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
