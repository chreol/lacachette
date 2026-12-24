import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { z } from "zod";
import { getCrmData, saveCrmData } from "@/lib/crm-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  checkIwopayStatus,
  initiateIwopayPayment,
  isIwopayConfigured,
  type IwopayOperator,
} from "@/lib/iwopay";

const CUSTOMER_COOKIE = "lc_customer";

function getSecret(): Uint8Array {
  const s = process.env.SESSION_SECRET ?? "la-cachette-dev-secret-change-me";
  return new TextEncoder().encode(s);
}

async function getCustomerId(): Promise<string | null> {
  try {
    const store = await cookies();
    const token = store.get(CUSTOMER_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.type !== "customer" || typeof payload.sub !== "string") return null;
    return payload.sub;
  } catch {
    return null;
  }
}

const initiateSchema = z.object({
  operator: z.enum(["om", "momo"]),
  phone9Digits: z.string().regex(/^\d{9}$/, "Numéro à 9 chiffres requis"),
  amount: z.number().int().min(500).max(5_000_000),
  purpose: z.enum(["order", "deposit"]).optional().default("order"),
  motif: z.string().trim().max(120).optional(),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`iwopay_init:${ip}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Trop de requêtes IWOPAY. Réessayez dans ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  const parsed = initiateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  // Pour les commandes client, connexion requise ; autorisé pour les acomptes de réservation
  if (parsed.data.purpose !== "deposit") {
    const customerId = await getCustomerId();
    if (!customerId) {
      return NextResponse.json({ error: "Connexion client requise" }, { status: 401 });
    }
  }

  const operator: IwopayOperator = parsed.data.operator;
  const externalId = `${operator}${parsed.data.phone9Digits}${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  if (!isIwopayConfigured(operator)) {
    return NextResponse.json(
      {
        error:
          "Clés IWOPAY non configurées sur le serveur (IWOMIPAY_USERNAME, IWOMIPAY_PASSWORD, IWOMIPAY_*_API_KEY/SECRET).",
      },
      { status: 503 },
    );
  }

  try {
    const result = await initiateIwopayPayment({
      amount: parsed.data.amount,
      phone9Digits: parsed.data.phone9Digits,
      operator,
      externalId,
      motif:
        parsed.data.motif ??
        (parsed.data.purpose === "deposit" ? "Acompte Réservation La Cachette" : "Commande La Cachette"),
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message ?? "Le paiement IWOPAY n'a pas pu démarrer" },
        { status: 502 },
      );
    }

    return NextResponse.json({
      externalId: result.externalId,
      internalId: result.internalId,
      status: result.status,
      message: result.message ?? "Validez le paiement sur votre téléphone.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur passerelle IWOPAY" },
      { status: 502 },
    );
  }
}

export async function GET(request: NextRequest) {
  const externalId = request.nextUrl.searchParams.get("externalId")?.trim();
  if (!externalId) {
    return NextResponse.json({ error: "externalId requis" }, { status: 400 });
  }

  try {
    const res = await checkIwopayStatus(externalId);
    if (res.paid) {
      const crm = await getCrmData();
      const order = crm.loyaltyOrders.find((o) => o.iwopayOrderNumber === externalId);
      // Idempotence stricte : ne créditer qu'une seule fois
      if (order && !order.pointsCreditedAt) {
        const now = new Date().toISOString();
        const nextOrders = crm.loyaltyOrders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: "payée" as const,
                paidAt: o.paidAt ?? now,
                verifiedBy: o.verifiedBy ?? "IWOPAY",
                verifiedAt: o.verifiedAt ?? now,
                pointsCreditedAt: now,
              }
            : o,
        );
        const nextCustomers = crm.customers.map((c) => {
          if (c.id !== order.customerId) return c;
          return {
            ...c,
            points: c.points + order.pointsEarned,
            totalPointsEarned: (c.totalPointsEarned ?? c.points) + order.pointsEarned,
            totalSpentFcfa: c.totalSpentFcfa + order.amountFcfa,
          };
        });
        await saveCrmData({ ...crm, loyaltyOrders: nextOrders, customers: nextCustomers });
      }
    }
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur vérification IWOPAY" },
      { status: 502 },
    );
  }
}
