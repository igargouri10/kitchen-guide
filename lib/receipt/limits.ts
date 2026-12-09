export const MAX_RECEIPTS_PER_USER_PER_DAY = 20;

/** Daily Gemini call ceiling (kill switch, design 7b). Set GEMINI_DAILY_CAP to change it. */
export function geminiDailyCap(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.GEMINI_DAILY_CAP);
  return Number.isInteger(n) && n > 0 && n <= 5000 ? n : 100;
}

/** Start of the current UTC day, matching how the database and dbt count "per day". */
export function startOfUtcDay(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}
