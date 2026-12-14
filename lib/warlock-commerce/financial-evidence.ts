export type FinancialRow = Record<string, unknown>;
const reportingTimezone = "America/New_York";

export function financialId(value: unknown): string | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
  return typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value) ? value : null;
}

export function pagePosition(offset: number, limit: number, received: number, value: unknown) {
  const count = typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
  const end = offset + received;
  const inconsistent = received > limit || (count !== null && received > 0 && end > count);
  const more = count === null ? received === limit : end < count;
  return {
    count,
    nextOffset: more && received > 0 && !inconsistent ? end : null,
    pagination: inconsistent || (more && received === 0) ? "INCONSISTENT" as const : count === null ? "UNATTESTED" as const : "COUNTED" as const,
  };
}

function dateUtc(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("finance_invalid_date_range");
  const time = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) throw Error("finance_invalid_date_range");
  return time;
}

function localMidnight(utc: number) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: reportingTimezone, timeZoneName: "longOffset" });
  const offset = format.formatToParts(utc + 12 * 3600000).find(part => part.type === "timeZoneName")?.value;
  // New York changes offset after midnight. Resolve the offset at the estimated midnight.
  const readOffset = (value: string | undefined) => {
    const match = /^GMT-(0[45]):00$/.exec(value ?? "");
    if (!match) throw Error("finance_invalid_timezone_offset");
    return Number(match[1]) * 3600000;
  };
  const estimate = utc + readOffset(offset);
  return (utc + readOffset(format.formatToParts(estimate).find(part => part.type === "timeZoneName")?.value)) / 1000;
}

export function financialPeriod(startDate: string, endDate: string, now = Date.now()) {
  const start = dateUtc(startDate);
  const end = dateUtc(endDate);
  const minCreated = localMidnight(start);
  const requestedMaxCreated = localMidnight(end + 86400000) - 1;
  if (start > end || minCreated < 946684800 || minCreated > Math.floor(now / 1000)) throw Error("finance_invalid_date_range");
  const maxCreated = Math.min(requestedMaxCreated, Math.floor(now / 1000));
  return { startDate, endDate, timezone: reportingTimezone, minCreated, maxCreated, periodInProgress: maxCreated < requestedMaxCreated };
}

export function etsyUsd(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const { amount, divisor, currency_code } = value as FinancialRow;
  if (currency_code !== "USD" || typeof amount !== "number" || !Number.isSafeInteger(amount) ||
      typeof divisor !== "number" || !Number.isSafeInteger(divisor) || divisor <= 0) return null;
  const scaled = BigInt(amount) * BigInt(100);
  if (scaled % BigInt(divisor) !== BigInt(0)) return null;
  const cents = Number(scaled / BigInt(divisor));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function printfulUsd(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export function checkedCents(...values: number[]) {
  const total = values.reduce((sum, value) => sum + BigInt(value), BigInt(0));
  const cents = Number(total);
  if (!Number.isSafeInteger(cents)) throw Error("finance_amount_overflow");
  return cents;
}

export function uniqueFinancialRows<T extends FinancialRow>(rows: T[], key: string) {
  const unique = new Map<string, T>();
  const conflicts = new Set<string>();
  const issues = new Set<string>();
  for (const record of rows) {
    const id = financialId(record[key]);
    if (!id) {
      issues.add("invalid_record_identifier");
      continue;
    }
    const previous = unique.get(id);
    if (previous) {
      issues.add("duplicate_record");
      if (JSON.stringify(previous) !== JSON.stringify(record)) {
        conflicts.add(id);
        issues.add("conflicting_record_omitted");
      }
    } else {
      unique.set(id, record);
    }
  }
  return { records: Array.from(unique).filter(([id]) => !conflicts.has(id)).map(([, record]) => record), issues: [...issues] };
}

export type FinancialPeriod = ReturnType<typeof financialPeriod>;

export function inFinancialPeriod(timestamp: unknown, period: FinancialPeriod) {
  return typeof timestamp === "number" && Number.isSafeInteger(timestamp) &&
    timestamp >= period.minCreated && timestamp <= period.maxCreated;
}
