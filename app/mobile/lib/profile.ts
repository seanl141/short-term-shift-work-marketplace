import { doc, getDoc } from "firebase/firestore";
import type { UserProfile, UserRole } from "@shiftmarketplace/shared";
import { db } from "./firebase";

export const getUserRole = async (uid: string): Promise<UserRole | null> => {
  const snapshot = await getDoc(doc(db, "users", uid));
  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data() as Partial<UserProfile>;
  return data.role ?? null;
};
