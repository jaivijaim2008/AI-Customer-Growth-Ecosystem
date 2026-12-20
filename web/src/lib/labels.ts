/**
 * Centralized business-friendly label mappings.
 * Converts raw dataset/model terms into everyday English WITHOUT modifying
 * any underlying data or inventing unsupported definitions.
 */

export const SOURCE_LABELS: Record<string, string> = {
  Search: "Search engines",
  Organic: "Unpaid search and discovery",
  Facebook: "Facebook",
  Email: "Email campaigns",
  Display: "Online banner ads",
};

export function labelSource(raw: string): string {
  return SOURCE_LABELS[raw] ?? raw;
}

export const COUNTRY_LABELS: Record<string, string> = {
  Brasil: "Brazil",
  Deutschland: "Germany",
  "España": "Spain",
};

export function labelCountry(raw: string): string {
  return COUNTRY_LABELS[raw] ?? raw;
}

/**
 * Exclude tiny 2-row duplicate language spellings from dropdown clutter
 * while keeping their records intact inside "All countries" totals.
 */
export function visibleCountryOptions(countries: string[]): { value: string; label: string }[] {
  return countries
    .filter((c) => c !== "Deutschland" && c !== "España")
    .map((c) => ({ value: c, label: labelCountry(c) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export const GROUP_LABELS: Record<string, string> = {
  "0": "Customer Group A",
  "1": "Customer Group B",
};

export const GROUP_DESC: Record<string, string> = {
  "0": "Occasional buyers (lower spend)",
  "1": "Active buyers (higher spend)",
};

export function labelGroup(cluster: number | string): string {
  return GROUP_LABELS[String(cluster)] ?? `Group ${cluster}`;
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  Complete: "Delivered & complete",
  Shipped: "On the way (shipped)",
  Processing: "In progress",
  Cancelled: "Cancelled",
  Returned: "Returned",
};

export function labelOrderStatus(raw: string): string {
  return ORDER_STATUS_LABELS[raw] ?? raw;
}

export const FEATURE_LABELS: Record<string, string> = {
  "customer tenure days": "How long they have been a customer",
  "days since last order": "Time since last purchase",
  "snapshot year": "Observation year",
  "lifetime gross ordered value": "Total previous spending",
  "lifetime average ordered value": "Average order size",
  "lifetime order count": "Total number of past orders",
  "prior 12m gross ordered value": "Spending in prior 12 months",
  "prior 12m average ordered value": "Avg. order size (prior 12 months)",
  "prior 12m order count": "Orders in prior 12 months",
  "gender F": "Recorded profile: Female",
  "gender M": "Recorded profile: Male",
};

export function labelFeature(raw: string): string {
  if (FEATURE_LABELS[raw]) return FEATURE_LABELS[raw];
  if (raw.startsWith("country ")) {
    return `Country: ${labelCountry(raw.replace("country ", ""))}`;
  }
  if (raw.startsWith("traffic source ")) {
    return `Discovery channel: ${labelSource(raw.replace("traffic source ", ""))}`;
  }
  return raw;
}
