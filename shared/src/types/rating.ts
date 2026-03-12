// Rating from business to worker for a completed shift (1–5 stars, optional comment).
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

// Rating from worker to business for a completed shift (1–5 stars, optional comment).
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
