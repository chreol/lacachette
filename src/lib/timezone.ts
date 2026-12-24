/**
 * Utilitaires de dates alignés sur le fuseau horaire métier du restaurant : Africa/Douala (UTC+1).
 */
export const BUSINESS_TIMEZONE = "Africa/Douala";

export function formatDoualaDate(input: Date | string | number): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: BUSINESS_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDoualaDateTime(input: Date | string | number): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: BUSINESS_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function todayYmdDouala(ref: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ref);
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

export function isBirthdayTodayDouala(birthDateYmd?: string | null): boolean {
  if (!birthDateYmd || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateYmd)) return false;
  const today = todayYmdDouala();
  return birthDateYmd.slice(5, 10) === today.slice(5, 10);
}
