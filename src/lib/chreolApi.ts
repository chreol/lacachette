export const CHREOL_API_URL = (
  process.env.NEXT_PUBLIC_CHREOL_API_URL || "https://api.chreolempire.com"
).replace(/\/$/, "");

export function chreolApiUrl(path: string): string {
  return `${CHREOL_API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
