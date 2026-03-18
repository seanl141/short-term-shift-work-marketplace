import { useEffect } from "react";
import { Stack, useRouter } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { getUserRole } from "../../lib/profile";

export default function OnboardingLayout() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) {
        return;
      }

      if (!user) {
        router.replace("/(auth)/login");
        return;
      }

      try {
        const role = await getUserRole(user.uid);
        if (role) {
          router.replace("/(app)/home");
        }
      } catch {
        // If role lookup fails, stay on onboarding flow.
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  return <Stack screenOptions={{ headerShown: false }} />;
}
