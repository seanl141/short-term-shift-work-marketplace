const WORKER_SKILL_DEFINITIONS = [
  {
    label: "Barista",
    keywords: ["barista", "espresso", "coffee", "latte art", "milk steaming"],
  },
  {
    label: "Bartending",
    keywords: ["bartender", "bartending", "mixology", "cocktail", "cocktails"],
  },
  {
    label: "Waitstaff",
    keywords: ["waiter", "waitress", "waitstaff", "table service", "serving"],
  },
  {
    label: "Food Running",
    keywords: ["food runner", "food running", "runner"],
  },
  {
    label: "Host / Reception",
    keywords: [
      "host",
      "hosting",
      "front of house",
      "reception",
      "receptionist",
      "guest greeting",
    ],
  },
  {
    label: "Customer Service",
    keywords: ["customer service", "guest service", "customer care"],
  },
  {
    label: "Cashier",
    keywords: ["cashier", "checkout", "check out"],
  },
  {
    label: "Cash Handling",
    keywords: ["cash handling", "cash register", "till operations", "till"],
  },
  {
    label: "POS Systems",
    keywords: ["pos", "point of sale", "point-of-sale", "epos"],
  },
  {
    label: "Retail Sales",
    keywords: ["retail", "retail sales", "sales assistant", "shop floor"],
  },
  {
    label: "Merchandising",
    keywords: ["merchandising", "visual merchandising"],
  },
  {
    label: "Stock Replenishment",
    keywords: ["stock replenishment", "restocking", "shelf stocking"],
  },
  {
    label: "Inventory Counting",
    keywords: ["inventory", "stock take", "stock counting", "cycle count"],
  },
  {
    label: "Warehouse Operations",
    keywords: ["warehouse", "warehouse operative", "warehouse operations"],
  },
  {
    label: "Order Picking",
    keywords: ["order picking", "picker", "pick and pack", "pick packing"],
  },
  {
    label: "Packing",
    keywords: ["packing", "packer", "package handling"],
  },
  {
    label: "Forklift Operation",
    keywords: ["forklift", "counterbalance", "reach truck"],
  },
  {
    label: "Cleaning",
    keywords: ["cleaning", "cleaner", "sanitising", "sanitizing", "janitorial"],
  },
  {
    label: "Housekeeping",
    keywords: ["housekeeping", "room attendant"],
  },
  {
    label: "Food Prep",
    keywords: ["food prep", "food preparation", "prep cook", "sandwich prep"],
  },
  {
    label: "Kitchen Porter",
    keywords: ["kitchen porter", "dishwashing", "washing up", "kp"],
  },
  {
    label: "Event Setup",
    keywords: ["event setup", "setup crew", "set up"],
  },
  {
    label: "Event Stewarding",
    keywords: ["steward", "stewarding", "crowd management"],
  },
  {
    label: "Manual Handling",
    keywords: ["manual handling", "lifting", "load handling"],
  },
] as const;

export const WORKER_SKILL_CATALOG = WORKER_SKILL_DEFINITIONS.map(
  (item) => item.label,
);

export const WORKER_SKILL_KEYWORDS = Object.fromEntries(
  WORKER_SKILL_DEFINITIONS.map((item) => [item.label, [...item.keywords]]),
) as Record<(typeof WORKER_SKILL_CATALOG)[number], string[]>;

export const normalizeWorkerSkillValue = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const toTitleCase = (value: string) =>
  value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");

export const isKnownWorkerSkill = (value: string) => {
  const normalized = normalizeWorkerSkillValue(value);
  return WORKER_SKILL_CATALOG.some(
    (skill) => normalizeWorkerSkillValue(skill) === normalized,
  );
};

export const canonicalizeWorkerSkill = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  const normalized = normalizeWorkerSkillValue(trimmed);
  const knownSkill =
    WORKER_SKILL_CATALOG.find(
      (skill) => normalizeWorkerSkillValue(skill) === normalized,
    ) ?? null;

  return knownSkill ?? toTitleCase(trimmed);
};

export const dedupeWorkerSkills = (skills: readonly string[]) => {
  const deduped: string[] = [];
  const seen = new Set<string>();

  for (const skill of skills) {
    const canonical = canonicalizeWorkerSkill(skill);
    if (!canonical) {
      continue;
    }

    const normalized = normalizeWorkerSkillValue(canonical);
    if (seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    deduped.push(canonical);
  }

  return deduped;
};
