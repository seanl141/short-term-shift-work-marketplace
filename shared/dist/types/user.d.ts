export type UserRole = "worker" | "business";
export type WorkerCvParsingStatus = "not_started" | "uploaded" | "processing" | "completed" | "failed" | "unsupported";
export interface UserLocation {
    latitude: number;
    longitude: number;
}
export interface GoogleCalendarConnection {
    connected?: boolean | null;
    connectedAt?: string | null;
    refreshToken?: string | null;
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
    googleCalendar?: GoogleCalendarConnection | null;
    /** Worker: skills for applications (e.g. ["Barista", "Customer service"]) */
    skills?: string[] | null;
    /** Worker: skills detected from the uploaded CV before user review */
    parsedSkills?: string[] | null;
    /** Worker: short experience summary for applications */
    experienceSummary?: string | null;
    /** Worker: uploaded CV metadata stored in Firebase Storage */
    cvFileName?: string | null;
    cvContentType?: string | null;
    cvSizeBytes?: number | null;
    cvPath?: string | null;
    cvUrl?: string | null;
    cvUploadedAt?: string | null;
    cvProcessedAt?: string | null;
    cvParsingStatus?: WorkerCvParsingStatus | null;
    cvParsingError?: string | null;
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