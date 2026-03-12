export interface ShiftRating {
    id: string;
    shiftId: string;
    businessId: string;
    workerId: string;
    /** 1–5 */
    rating: number;
    comment?: string | null;
    createdAt: string;
}
export interface RateWorkerForShiftInput {
    shiftId: string;
    /** 1–5 */
    rating: number;
    comment?: string | null;
}
export interface BusinessRating {
    id: string;
    shiftId: string;
    businessId: string;
    workerId: string;
    /** 1–5 */
    rating: number;
    comment?: string | null;
    createdAt: string;
}
export interface RateBusinessForShiftInput {
    shiftId: string;
    /** 1–5 */
    rating: number;
    comment?: string | null;
}
//# sourceMappingURL=rating.d.ts.map