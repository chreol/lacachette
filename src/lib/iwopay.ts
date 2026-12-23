const DEFAULT_IWOMIPAY_URL =
  "https://www.pay.iwomitechnologies.com/api/iwomipay_prodv1";

export type IwopayOperator = "om" | "momo";

export interface IwopayInitiateInput {
  amount: number;
  phone9Digits: string;
  operator: IwopayOperator;
  externalId: string;
  motif?: string;
}

export interface IwopayInitiateResponse {
  ok: boolean;
  externalId: string;
  internalId?: string;
  status?: string;
  message?: string;
}

export function isIwopayConfigured(operator: IwopayOperator): boolean {
  const user = process.env.IWOMIPAY_USERNAME;
  const pass = process.env.IWOMIPAY_PASSWORD;
  const key =
    operator === "om"
      ? process.env.IWOMIPAY_OM_API_KEY
      : process.env.IWOMIPAY_MOMO_API_KEY;
  const secret =
    operator === "om"
      ? process.env.IWOMIPAY_OM_API_SECRET
      : process.env.IWOMIPAY_MOMO_API_SECRET;
  return Boolean(user && pass && key && secret);
}

function getBaseUrl(): string {
  return (process.env.IWOMIPAY_BASE_URL ?? DEFAULT_IWOMIPAY_URL).replace(/\/$/, "");
}

function getAccountKey(operator: IwopayOperator): string {
  const key =
    operator === "om"
      ? process.env.IWOMIPAY_OM_API_KEY ?? ""
      : process.env.IWOMIPAY_MOMO_API_KEY ?? "";
  const secret =
    operator === "om"
      ? process.env.IWOMIPAY_OM_API_SECRET ?? ""
      : process.env.IWOMIPAY_MOMO_API_SECRET ?? "";
  if (!key || !secret) {
    throw new Error(`Clés IWOPAY manquantes pour ${operator.toUpperCase()}`);
  }
  return Buffer.from(`${key}:${secret}`).toString("base64");
}

let tokenCache: { token: string; expiresAt: number } | null = null;

export async function getIwopayAccessToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now()) {
    return tokenCache.token;
  }
  const username = process.env.IWOMIPAY_USERNAME ?? "";
  const password = process.env.IWOMIPAY_PASSWORD ?? "";
  if (!username || !password) {
    throw new Error("Identifiants IWOMIPAY_USERNAME / IWOMIPAY_PASSWORD manquants");
  }

  const baseUrl = getBaseUrl();
  const body = JSON.stringify({ username, password });

  for (const path of ["/authenticate", "/auth/login"]) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const token =
      typeof json.token === "string"
        ? json.token
        : typeof json.accessToken === "string"
          ? json.accessToken
          : "";
    if (res.ok && token) {
      tokenCache = { token, expiresAt: Date.now() + 50 * 60 * 1000 };
      return token;
    }
  }
  throw new Error("Authentification IWOPAY refusée");
}

export async function initiateIwopayPayment(
  input: IwopayInitiateInput,
): Promise<IwopayInitiateResponse> {
  const baseUrl = getBaseUrl();
  const token = await getIwopayAccessToken();
  const accountKey = getAccountKey(input.operator);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lacachette-nu.vercel.app";
  const cbToken = process.env.IWOPAY_CALLBACK_TOKEN ?? "";
  const callbackUrl = cbToken
    ? `${siteUrl}/api/payments/iwopay/callback?token=${encodeURIComponent(cbToken)}`
    : `${siteUrl}/api/payments/iwopay/callback`;

  const digits = input.phone9Digits.replace(/\D/g, "").slice(-9);
  const endpointBody = {
    op_type: "credit",
    type: input.operator,
    amount: String(input.amount),
    external_id: input.externalId,
    motif: input.motif ?? "Commande La Cachette",
    tel: `237${digits}`,
    country: "cm",
    currency: "xaf",
    callback_url: callbackUrl,
  };

  const res = await fetch(`${baseUrl}/iwomipay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      AccountKey: accountKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(endpointBody),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    status?: string;
    internal_id?: string;
    message?: string;
  };

  return {
    ok: res.ok && (payload.status === "1000" || payload.status === "01" || payload.status === "1"),
    externalId: input.externalId,
    internalId: payload.internal_id,
    status: payload.status,
    message: payload.message,
  };
}

export async function checkIwopayStatus(externalId: string): Promise<{
  status: string;
  paid: boolean;
}> {
  const baseUrl = getBaseUrl();
  const token = await getIwopayAccessToken();
  const res = await fetch(
    `${baseUrl}/iwomipayStatus/${encodeURIComponent(externalId)}`,
    {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
  );
  const json = (await res.json().catch(() => ({}))) as { status?: string };
  const status = String(json.status ?? "");
  return {
    status,
    paid: status === "01" || status === "1",
  };
}
