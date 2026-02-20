export type ShiftStatus = "posted" | "accepted" | "in_progress" | "completed" | "cancelled";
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
//# sourceMappingURL=shift.d.ts.map