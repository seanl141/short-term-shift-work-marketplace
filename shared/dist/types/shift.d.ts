export type ShiftStatus = "posted" | "accepted" | "in_progress" | "completed" | "cancelled"
/** Auto-expired after start time passed while still open (never filled). */
 | "expired"
/** Business reported that the assigned worker did not attend; payment hold released */
 | "cancelled_no_show"
/**
 * Business accepted worker emergency exception: shift ends without pay;
 * does not count as employer no-show against the worker.
 */
 | "cancelled_by_worker_excused";
export interface Shift {
    id: string;
    businessId: string;
    businessName: string;
    title: string;
    description: string;
    location: string;
    hourlyRate: number;
    startTime: string;
    endTime: string;
    requiredSkills: string[];
    status: ShiftStatus;
    createdAt: string;
    acceptedAt?: string;
    assignedWorkerId?: string;
    assignedWorkerName?: string | null;
    /** Set when business accepts application: Stripe PaymentIntent (manual capture) */
    paymentIntentId?: string | null;
    /** Authorized amount in cents (duration * hourlyRate) for capture/payout */
    paymentAmountCents?: number | null;
    /** True when PI was created with transfer_data.destination (worker Connect); capture auto-transfers, no platform balance needed */
    payoutViaDestination?: boolean | null;
    /** Set when business reports worker no-show */
    workerNoShowReportedAt?: string;
    workerNoShowNote?: string | null;
    /** Set when status becomes completed via scheduled job (72h after end, no no-show). */
    autoCompletedAt?: string;
    /** Auto job closed shift but Stripe auth was gone (e.g. expired before capture). */
    autoCompleteWithoutCapture?: boolean;
    /** Stripe PaymentIntent status when auto-complete skipped capture. */
    autoCompletePaymentIntentStatus?: string;
}
export interface CreateShiftInput {
    title: string;
    description: string;
    location: string;
    hourlyRate: number;
    startTime: string;
    endTime: string;
    requiredSkills: string[];
}
/** Business may update a posted shift only while there are no pending/accepted applications. */
export interface UpdatePostedShiftInput extends CreateShiftInput {
    shiftId: string;
}
export type ShiftApplicationStatus = "pending" | "accepted" | "rejected"
/** Shift was cancelled by the business before start (worker’s booking ended). */
 | "cancelled_by_business"
/** Assigned worker cancelled before start (shift reopened); worker cannot apply again for this shift. */
 | "cancelled_by_worker"
/**
 * Business accepted emergency exception: no pay; not counted as no-show;
 * worker cannot reapply for this shift.
 */
 | "cancelled_by_worker_excused"
/** Worker withdrew a pending application before it was reviewed. */
 | "withdrawn";
export interface ShiftApplication {
    id: string;
    shiftId: string;
    businessId: string;
    workerId: string;
    workerName: string;
    skills: string[];
    experienceSummary: string;
    status: ShiftApplicationStatus;
    createdAt: string;
    reviewedAt?: string | null;
    /** When business loads applications: employer no-shows in the last 30 days */
    workerNoShowCount?: number;
}
export interface ShiftLocationCoords {
    latitude: number;
    longitude: number;
}
export interface ShiftDetails {
    shift: Shift;
    business: {
        name: string;
        description: string | null;
        address: string | null;
        location: ShiftLocationCoords | null;
    };
}
//# sourceMappingURL=shift.d.ts.map