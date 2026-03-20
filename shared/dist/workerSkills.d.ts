export declare const WORKER_SKILL_CATALOG: ("Barista" | "Bartending" | "Waitstaff" | "Food Running" | "Host / Reception" | "Customer Service" | "Cashier" | "Cash Handling" | "POS Systems" | "Retail Sales" | "Merchandising" | "Stock Replenishment" | "Inventory Counting" | "Warehouse Operations" | "Order Picking" | "Packing" | "Forklift Operation" | "Cleaning" | "Housekeeping" | "Food Prep" | "Kitchen Porter" | "Event Setup" | "Event Stewarding" | "Manual Handling")[];
export declare const WORKER_SKILL_KEYWORDS: Record<(typeof WORKER_SKILL_CATALOG)[number], string[]>;
export declare const normalizeWorkerSkillValue: (value: string) => string;
export declare const isKnownWorkerSkill: (value: string) => boolean;
export declare const canonicalizeWorkerSkill: (value: string) => string;
export declare const dedupeWorkerSkills: (skills: readonly string[]) => string[];
//# sourceMappingURL=workerSkills.d.ts.map