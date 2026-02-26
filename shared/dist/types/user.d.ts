export type UserRole = "worker" | "business";
export interface UserLocation {
    latitude: number;
    longitude: number;
}
export interface UserProfile {
    uid: string;
    fullName: string;
    email: string;
    phone: string;
    createdAt: string;
    role?: UserRole | null;
    location?: UserLocation | null;
    businessName?: string | null;
    businessDescription?: string | null;
    businessAddress?: string | null;
    /** Worker: skills for applications (e.g. ["Barista", "Customer service"]) */
    skills?: string[] | null;
    /** Worker: short experience summary for applications */
    experienceSummary?: string | null;
    /** Worker: Stripe Connect account id for receiving payouts */
    stripeAccountId?: string | null;
    /** Worker: whether the "payment account connected" banner was dismissed */
    connectOnboardingDismissed?: boolean | null;
}
export interface RegisterInput {
    fullName: string;
    email: string;
    phone: string;
    password: string;
}
export interface LoginInput {
    email: string;
    password: string;
}
//# sourceMappingURL=user.d.ts.map