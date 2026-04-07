import { updateProfile as updateAuthProfile } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { UserProfile, UserRole } from "@shiftmarketplace/shared";
import { auth, db } from "./firebase";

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

export const dismissConnectOnboardingBanner = async (
  uid: string,
): Promise<void> => {
  if (!uid) return;

  await updateDoc(doc(db, "users", uid), {
    connectOnboardingDismissed: true,
  });
};

export interface UpdateWorkerProfileInput {
  fullName: string;
  phone: string;
  experienceSummary: string;
  skills: string[];
}

export interface UpdateBusinessProfileInput {
  fullName: string;
  phone: string;
  businessName: string;
  businessAddress: string;
  businessDescription?: string;
}

const isPhoneTakenByAnotherUser = async (
  uid: string,
  phone: string,
): Promise<boolean> => {
  const snapshot = await getDocs(
    query(collection(db, "users"), where("phone", "==", phone)),
  );

  return snapshot.docs.some((item) => item.id !== uid);
};

export const updateWorkerProfile = async (
  uid: string,
  input: UpdateWorkerProfileInput,
): Promise<void> => {
  if (!uid) {
    throw new Error("Missing user id.");
  }

  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  const experienceSummary = input.experienceSummary.trim();
  const skills = input.skills
    .map((skill) => skill.trim())
    .filter(Boolean);

  if (!fullName || !phone) {
    throw new Error("Please complete your full name and phone number.");
  }

  if (await isPhoneTakenByAnotherUser(uid, phone)) {
    throw new Error("That phone number is already in use.");
  }

  await setDoc(
    doc(db, "users", uid),
    {
      fullName,
      phone,
      experienceSummary: experienceSummary || null,
      skills,
    } satisfies Partial<UserProfile>,
    { merge: true },
  );

  if (auth.currentUser?.uid === uid) {
    await updateAuthProfile(auth.currentUser, { displayName: fullName });
  }
};

export const updateBusinessProfile = async (
  uid: string,
  input: UpdateBusinessProfileInput,
): Promise<void> => {
  if (!uid) {
    throw new Error("Missing user id.");
  }

  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  const businessName = input.businessName.trim();
  const businessAddress = input.businessAddress.trim();
  const businessDescription = (input.businessDescription ?? "").trim();

  if (!fullName || !phone) {
    throw new Error("Please complete your full name and phone number.");
  }

  if (!businessName || !businessAddress) {
    throw new Error("Please add your business name and address.");
  }

  // Only enforce uniqueness when the phone number actually changes.
  const existingProfile = await getUserProfile(uid);
  const existingPhone = (existingProfile?.phone ?? "").trim();
  if (existingPhone !== phone) {
    if (await isPhoneTakenByAnotherUser(uid, phone)) {
      throw new Error("That phone number is already in use.");
    }
  }

  await setDoc(
    doc(db, "users", uid),
    {
      fullName,
      phone,
      businessName,
      businessAddress,
      businessDescription: businessDescription || null,
    } satisfies Partial<UserProfile>,
    { merge: true },
  );

  if (auth.currentUser?.uid === uid) {
    await updateAuthProfile(auth.currentUser, { displayName: fullName });
  }
};
