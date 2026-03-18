import AsyncStorage from "@react-native-async-storage/async-storage";
import type { UserRole } from "@shiftmarketplace/shared";

const KEY = "onboarding:intentRole";

export type OnboardingIntentRole = Extract<UserRole, "worker" | "business">;

const isIntentRole = (value: unknown): value is OnboardingIntentRole =>
  value === "worker" || value === "business";

export async function setOnboardingIntentRole(role: OnboardingIntentRole) {
  await AsyncStorage.setItem(KEY, role);
}

export async function getOnboardingIntentRole(): Promise<OnboardingIntentRole | null> {
  const value = await AsyncStorage.getItem(KEY);
  return isIntentRole(value) ? value : null;
}

export async function clearOnboardingIntentRole() {
  await AsyncStorage.removeItem(KEY);
}

