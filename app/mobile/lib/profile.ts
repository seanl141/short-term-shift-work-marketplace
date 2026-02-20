import { doc, getDoc } from "firebase/firestore";
import type { UserProfile, UserRole } from "@shiftmarketplace/shared";
import { db } from "./firebase";

export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  const snapshot = await getDoc(doc(db, "users", uid));
  if (!snapshot.exists()) {
    return null;
  }

  return snapshot.data() as UserProfile;
};

export const getUserRole = async (uid: string): Promise<UserRole | null> => {
  const profile = await getUserProfile(uid);
  return profile?.role ?? null;
};
