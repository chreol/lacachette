const BLOCKED_EMAIL_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "mailinator.com",
  "tempmail.com",
  "guerrillamail.com",
  "yopmail.com",
  "10minutemail.com",
  "trashmail.com",
  "sharklasers.com",
]);

const FAKE_PHONE_PATTERNS = [
  /^(\d)\1{6,}$/,
  /111222$/,
  /123456$/,
  /000000$/,
  /999999$/,
  /699111222$/,
  /600000000$/,
];

export function isBlockedEmailDomain(email: string): boolean {
  const clean = email.trim().toLowerCase();
  const domain = clean.split("@")[1] ?? "";
  if (!domain) return true;
  if (BLOCKED_EMAIL_DOMAINS.has(domain)) return true;
  if (domain.endsWith(".example") || domain.endsWith(".test") || domain.endsWith(".invalid")) {
    return true;
  }
  return false;
}

export function isFakePhoneNumber(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return true;
  return FAKE_PHONE_PATTERNS.some((re) => re.test(digits));
}

export function isSuspiciousBotText(value: string): boolean {
  const s = value.trim().toLowerCase();
  if (!s) return false;
  // Bloque les signatures de scanners/bots de test évidents
  return /\bartex\b/.test(s) || /^qa[\s_-]/.test(s);
}

export function checkHoneypot(rawBody: unknown): boolean {
  if (!rawBody || typeof rawBody !== "object") return false;
  const obj = rawBody as Record<string, unknown>;
  const trap = obj.website ?? obj.hp ?? obj._gotcha ?? obj.company_url;
  return typeof trap === "string" && trap.trim().length > 0;
}

/**
 * Time-trap anti-bot : si le formulaire renvoie `_loadedAt` et qu'il est soumis trop vite (< minMs), rejet.
 */
export function isSubmittedTooFast(rawBody: unknown, minMs = 1500): boolean {
  if (!rawBody || typeof rawBody !== "object") return false;
  const loadedAt = Number((rawBody as Record<string, unknown>)._loadedAt);
  if (!Number.isFinite(loadedAt) || loadedAt <= 0) return false;
  const elapsed = Date.now() - loadedAt;
  return elapsed >= 0 && elapsed < minMs;
}

/**
 * Vérifie que la requête POST provient bien du domaine autorisé du site (bloque curl/scripts externes).
 */
export function isAllowedOrigin(headers: Headers): boolean {
  const origin = headers.get("origin") ?? "";
  const referer = headers.get("referer") ?? "";
  const source = origin || referer;
  if (!source) {
    // En production, refuser les POST publics sans Origin ni Referer (scripts directs)
    return process.env.NODE_ENV !== "production";
  }
  try {
    const host = new URL(source).hostname.toLowerCase();
    const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const configuredHost = configuredUrl ? new URL(configuredUrl).hostname.toLowerCase() : "";
    return (
      host === "resto.chreolempire.com" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".vercel.app") ||
      (Boolean(configuredHost) && host === configuredHost)
    );
  } catch {
    return false;
  }
}
