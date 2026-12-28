import { NextRequest, NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { getCrmData, saveCrmData } from "@/lib/crm-store";
import { prisma } from "@/lib/prisma";
import { fromPrismaSpaceChoice } from "@/lib/reservation-mapping";
import { getReservationPolicies } from "@/lib/reservation-reminders";
import { computeEndTime, getSpaceDeposit } from "@/lib/reservation-policy";
import { escapeHtml, sendEmail } from "@/lib/email";
import { vipRegistrationEmail } from "@/lib/email-templates";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegram";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  checkHoneypot,
  isAllowedOrigin,
  isBlockedEmailDomain,
  isFakePhoneNumber,
  isSubmittedTooFast,
  isSuspiciousBotText,
} from "@/lib/anti-bot";
import {
  LOYALTY_TIERS,
  formatMemberNumber,
  type CustomerAccount,
  type CustomerReward,
  type LoyaltyOrder,
  type OrderStatus,
} from "@/lib/crm-types";

const CUSTOMER_COOKIE = "lc_customer";

function getSecret(): Uint8Array {
  const s = process.env.SESSION_SECRET ?? "la-cachette-dev-secret-change-me";
  return new TextEncoder().encode(s);
}

async function signCustomerToken(customerId: string): Promise<string> {
  return new SignJWT({ sub: customerId, type: "customer" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecret());
}

async function getCustomerIdFromCookie(): Promise<string | null> {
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

function sanitizeCustomer(c: CustomerAccount) {
  const { passwordHash: _p, resetOtpHash: _h, resetOtpExpiresAt: _e, ...rest } = c;
  void _p;
  void _h;
  void _e;
  return rest;
}

const registerSchema = z.object({
  action: z.literal("register"),
  name: z.string().trim().min(2, "Nom requis").max(80),
  email: z.string().trim().email("Email invalide"),
  phone: z.string().trim().min(6, "Téléphone requis").max(30),
  password: z.string().min(6, "Mot de passe : 6 caractères minimum").max(100),
  referralCode: z.string().trim().max(80).optional().default(""),
});

const loginSchema = z.object({
  action: z.literal("login"),
  email: z.string().trim().email("Email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});

const claimSchema = z.object({
  action: z.literal("claim_reward"),
  tierId: z.string().trim().min(1),
  optionLabel: z.string().trim().min(1),
});

const orderSchema = z.object({
  action: z.literal("create_order"),
  amountFcfa: z.number().int().min(500, "Montant minimum 500 FCFA"),
  itemsSummary: z.string().trim().min(2, "Détail de la commande requis").max(500),
  rewardCodeUsed: z.string().trim().optional().default(""),
  promoCode: z.string().trim().max(50).optional().default(""),
  customerFirstName: z.string().trim().max(80).optional().default(""),
  customerLastName: z.string().trim().max(80).optional().default(""),
  customerPhone: z.string().trim().max(40).optional().default(""),
  deliveryMode: z.enum(["Sur place", "À emporter", "Livraison"]).optional().default("Sur place"),
  deliveryAddress: z.string().trim().max(250).optional().default(""),
  deliveryLandmark: z.string().trim().max(250).optional().default(""),
  deliveryRecipientPhone: z.string().trim().max(40).optional().default(""),
  paymentMethod: z
    .enum(["Orange Money", "MTN Mobile Money", "Espèces en caisse", "IWOPAY"])
    .optional()
    .default("Espèces en caisse"),
  paymentProofUrl: z.string().max(1_500_000).optional().default(""),
  iwopayOrderNumber: z.string().trim().max(80).optional().default(""),
  extraNotes: z.string().trim().max(500).optional().default(""),
  items: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        price: z.number(),
        quantity: z.number().int().min(1),
      }),
    )
    .optional(),
});

const updateStatusSchema = z.object({
  action: z.literal("update_order_status"),
  orderId: z.string().trim().min(1),
  status: z.enum(["en_attente", "en_préparation", "prête", "livrée", "payée", "annulée"]),
});

const supportNoteSchema = z.object({
  action: z.literal("add_order_support_note"),
  orderId: z.string().trim().min(1),
  text: z.string().trim().min(1, "Message requis").max(600),
});

const markPaidSchema = z.object({
  action: z.literal("mark_order_paid"),
  orderId: z.string().trim().min(1),
});

function extractQrLookupToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as { token?: string; phone?: string };
      if (typeof obj.token === "string" && obj.token.trim()) return obj.token.trim();
      if (typeof obj.phone === "string" && obj.phone.trim()) return obj.phone.trim();
    } catch {
      // keep raw
    }
  }
  return trimmed;
}

function findCustomerByQrOrPhone(customers: CustomerAccount[], rawInput: string): CustomerAccount | undefined {
  const q = extractQrLookupToken(rawInput);
  if (!q) return undefined;
  const qLower = q.toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  return customers.find(
    (c) =>
      c.qrCodeToken.toLowerCase() === qLower ||
      c.email.toLowerCase() === qLower ||
      (c.uuid && c.uuid.toLowerCase() === qLower) ||
      (qDigits.length >= 8 && c.phone.replace(/\D/g, "").endsWith(qDigits.slice(-9))),
  );
}

const ATTACH_DEADLINE_HOURS = 48;
const REFERRAL_BONUS_POINTS = 10;

function applyCustomerPointsAndReferralBonus(
  customers: CustomerAccount[],
  customerId: string,
  pointsToAdd: number,
  amountFcfa: number,
  rewardCodeUsed: string | undefined,
  now: string,
): CustomerAccount[] {
  const buyer = customers.find((c) => c.id === customerId);
  const referrerId =
    buyer && buyer.referredByCustomerId && !buyer.referralRewarded
      ? buyer.referredByCustomerId
      : null;

  return customers.map((c) => {
    if (c.id === customerId) {
      const nextRewards = rewardCodeUsed
        ? c.rewardsClaimed.map((r) =>
            r.code === rewardCodeUsed && r.status === "disponible"
              ? { ...r, status: "utilisé" as const, usedAt: now }
              : r,
          )
        : c.rewardsClaimed;
      return {
        ...c,
        points: c.points + pointsToAdd,
        totalPointsEarned: (c.totalPointsEarned ?? c.points) + pointsToAdd,
        totalSpentFcfa: c.totalSpentFcfa + amountFcfa,
        rewardsClaimed: nextRewards,
        referralRewarded: referrerId ? true : c.referralRewarded,
      };
    }
    if (referrerId && c.id === referrerId) {
      return {
        ...c,
        points: c.points + REFERRAL_BONUS_POINTS,
        totalPointsEarned: (c.totalPointsEarned ?? c.points) + REFERRAL_BONUS_POINTS,
        referralPointsEarned: (c.referralPointsEarned ?? 0) + REFERRAL_BONUS_POINTS,
      };
    }
    return c;
  });
}

export async function GET(request: NextRequest) {
  try {
    const scope = request.nextUrl.searchParams.get("scope");
    const data = await getCrmData();

    if (scope === "admin") {
      const staffSession = await getSession();
      if (!staffSession) {
        return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
      }
      return NextResponse.json({
        orders: data.loyaltyOrders,
        customers: data.customers.map(sanitizeCustomer),
      });
    }

    if (scope === "lookup") {
      const staffSession = await getSession();
      if (!staffSession) {
        return NextResponse.json({ error: "Accès staff requis" }, { status: 403 });
      }
      const q = request.nextUrl.searchParams.get("q") ?? "";
      const found = findCustomerByQrOrPhone(data.customers, q);
      if (!found) {
        return NextResponse.json(
          { error: "Aucun client trouvé pour ce QR Code, email ou numéro." },
          { status: 404 },
        );
      }
      const customerOrders = data.loyaltyOrders.filter((o) => o.customerId === found.id);
      return NextResponse.json({
        customer: sanitizeCustomer(found),
        ordersCount: customerOrders.length,
        recentOrders: customerOrders.slice(0, 5),
      });
    }

    const customerId = await getCustomerIdFromCookie();
    if (!customerId) {
      return NextResponse.json({ customer: null, orders: [], tiers: LOYALTY_TIERS });
    }
    const found = data.customers.find((c) => c.id === customerId);
    if (!found) {
      return NextResponse.json({ customer: null, orders: [], tiers: LOYALTY_TIERS });
    }
    if (found.banned) {
      const bannedRes = NextResponse.json(
        { error: "Votre compte a été banni par l'administration.", customer: null, orders: [], tiers: LOYALTY_TIERS },
        { status: 403 },
      );
      bannedRes.cookies.delete(CUSTOMER_COOKIE);
      return bannedRes;
    }
    const orders = data.loyaltyOrders.filter((o) => o.customerId === found.id);
    // Historique des réservations du client (par email ou téléphone)
    const phoneDigits = found.phone.replace(/\D/g, "").slice(-9);
    const emailLower = found.email.toLowerCase();
    const [allRes, policies] = await Promise.all([
      prisma.reservation.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      getReservationPolicies(),
    ]);
    const reservations = allRes
      .filter((r) => {
        const rEmail = r.email?.trim().toLowerCase() ?? "";
        const rPhone = r.phone.replace(/\D/g, "").slice(-9);
        return (
          (emailLower !== "" && rEmail === emailLower) ||
          (phoneDigits.length >= 8 && rPhone === phoneDigits)
        );
      })
      .map((r) => {
        const spaceKey = fromPrismaSpaceChoice(r.space);
        const policy = policies[r.id];
        return {
          id: r.id,
          date: r.date,
          time: r.time,
          endTime: policy?.endTime ?? computeEndTime(r.time),
          guests: r.guests,
          space: spaceKey,
          status: r.status,
          statusNote: r.statusNote,
          depositAmountFcfa: policy?.depositAmountFcfa ?? getSpaceDeposit(spaceKey),
          createdAt: r.createdAt,
        };
      });
    return NextResponse.json({
      customer: sanitizeCustomer(found),
      orders,
      reservations,
      tiers: LOYALTY_TIERS,
    });
  } catch {
    return NextResponse.json({ customer: null, orders: [], tiers: LOYALTY_TIERS }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  const action = (body as { action?: string })?.action;

  if (action === "logout") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(CUSTOMER_COOKIE);
    return res;
  }

  const crm = await getCrmData();

  if (action === "register") {
    if (!isAllowedOrigin(request.headers)) {
      return NextResponse.json({ error: "Origine non autorisée" }, { status: 403 });
    }
    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`loyalty_reg:${ip}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Trop de tentatives d'inscription. Réessayez dans 15 minutes." },
        { status: 429 },
      );
    }
    if (checkHoneypot(body) || isSubmittedTooFast(body)) {
      return NextResponse.json({ ok: true }, { status: 200 });
    }
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }
    if (
      isBlockedEmailDomain(parsed.data.email) ||
      isFakePhoneNumber(parsed.data.phone) ||
      isSuspiciousBotText(parsed.data.name)
    ) {
      return NextResponse.json(
        { error: "Veuillez renseigner un vrai nom, email et numéro de téléphone valide." },
        { status: 400 },
      );
    }
    const emailLower = parsed.data.email.toLowerCase();
    if (crm.customers.some((c) => c.email.toLowerCase() === emailLower)) {
      return NextResponse.json({ error: "Un compte existe déjà avec cet email." }, { status: 409 });
    }
    const passwordHash = await hashPassword(parsed.data.password);
    const uuid = crypto.randomUUID();
    const id = `cust-${uuid.slice(0, 8)}`;
    const maxNum = crm.customers.reduce(
      (max, c, idx) => Math.max(max, c.memberNumber ?? idx + 1),
      0,
    );
    const memberNumber = maxNum + 1;
    const formattedNum = formatMemberNumber(memberNumber).slice(1); // 011020260001, 011020260002...

    // Parrainage optionnel
    const rawRef = (parsed.data.referralCode || "").trim();
    const referrer = rawRef ? findCustomerByQrOrPhone(crm.customers, rawRef) : undefined;

    const newCustomer: CustomerAccount = {
      id,
      uuid,
      memberNumber,
      name: parsed.data.name,
      email: emailLower,
      phone: parsed.data.phone,
      passwordHash,
      qrCodeToken: `LC-VIP-${formattedNum}-${uuid.slice(0, 6).toUpperCase()}`,
      points: 0,
      totalPointsEarned: 0,
      totalSpentFcfa: 0,
      createdAt: new Date().toISOString(),
      rewardsClaimed: [],
      referredByCode: referrer ? referrer.qrCodeToken : undefined,
      referredByCustomerId: referrer ? referrer.id : undefined,
      referralRewarded: false,
      referralPointsEarned: 0,
      referralsCount: 0,
    };

    const nextCustomers = referrer
      ? [
          newCustomer,
          ...crm.customers.map((c) =>
            c.id === referrer.id ? { ...c, referralsCount: (c.referralsCount ?? 0) + 1 } : c,
          ),
        ]
      : [newCustomer, ...crm.customers];

    await saveCrmData({
      ...crm,
      customers: nextCustomers,
    });

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://resto.chreolempire.com";
    const qrPayload = JSON.stringify({
      token: newCustomer.qrCodeToken,
      uuid: newCustomer.uuid ?? newCustomer.id,
      memberNumber: newCustomer.memberNumber,
      name: newCustomer.name,
      phone: newCustomer.phone,
      email: newCustomer.email,
      points: newCustomer.points,
    });
    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&bgcolor=FFFFFF&color=171310&margin=8&data=${encodeURIComponent(qrPayload)}`;

    await sendEmail({
      to: [{ email: newCustomer.email, name: newCustomer.name }],
      subject: "Bienvenue chez LA CACHETTE – Votre carte VIP est prête !",
      html: vipRegistrationEmail({
        clientName: newCustomer.name,
        registrationNumber: formattedNum,
        qrCodeUrl,
        qrToken: newCustomer.qrCodeToken,
        siteUrl,
      }),
    }).catch(() => {});

    // Rapport d'inscription au gérant (Email + Telegram)
    const managerEmail = process.env.RESERVATION_NOTIFICATION_EMAIL;
    if (managerEmail) {
      await sendEmail({
        to: [{ email: managerEmail, name: "Gérant La Cachette" }],
        subject: `🆕 Nouvel inscrit Fidélité #${formattedNum} — ${newCustomer.name}`,
        html: `
          <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:24px;border-radius:12px;">
            <h2 style="color:#C59A4A;margin-top:0;">Rapport d'inscription client #${formattedNum}</h2>
            <p><strong>Nom :</strong> ${escapeHtml(newCustomer.name)}</p>
            <p><strong>Email :</strong> ${escapeHtml(newCustomer.email)}</p>
            <p><strong>Téléphone :</strong> ${escapeHtml(newCustomer.phone)}</p>
            <p><strong>Numéro inscrit :</strong> #${formattedNum}</p>
            <p><strong>UUID :</strong> <code>${escapeHtml(uuid)}</code></p>
            <p><strong>Token QR :</strong> <code>${escapeHtml(newCustomer.qrCodeToken)}</code></p>
          </div>
        `,
      }).catch(() => {});
    }

    await sendTelegramMessage(
      `🆕 <b>Nouvel inscrit Fidélité #${formattedNum}</b>\n\n` +
        `👤 <b>Nom :</b> ${escapeTelegramHtml(newCustomer.name)}\n` +
        `📱 <b>Tél :</b> ${escapeTelegramHtml(newCustomer.phone)}\n` +
        `📧 <b>Email :</b> ${escapeTelegramHtml(newCustomer.email)}\n` +
        `🆔 <b>UUID :</b> <code>${escapeTelegramHtml(uuid)}</code>` +
        (referrer ? `\n🎁 <b>Parrain :</b> ${escapeTelegramHtml(referrer.name)} (${escapeTelegramHtml(referrer.qrCodeToken)})` : ""),
      "HTML",
    ).catch(() => {});

    const token = await signCustomerToken(newCustomer.id);
    const res = NextResponse.json(
      { customer: sanitizeCustomer(newCustomer), orders: [], tiers: LOYALTY_TIERS },
      { status: 201 },
    );
    res.cookies.set(CUSTOMER_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  }

  if (action === "login") {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Identifiants invalides" }, { status: 400 });
    }
    const emailLower = parsed.data.email.toLowerCase();
    const found = crm.customers.find((c) => c.email.toLowerCase() === emailLower);
    if (!found || !(await verifyPassword(parsed.data.password, found.passwordHash))) {
      return NextResponse.json({ error: "Email ou mot de passe incorrect" }, { status: 401 });
    }
    if (found.banned) {
      return NextResponse.json(
        { error: "Ce compte a été banni. Contactez l'administration." },
        { status: 403 },
      );
    }
    const token = await signCustomerToken(found.id);
    const orders = crm.loyaltyOrders.filter((o) => o.customerId === found.id);
    const res = NextResponse.json({
      customer: sanitizeCustomer(found),
      orders,
      tiers: LOYALTY_TIERS,
    });
    res.cookies.set(CUSTOMER_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  }

  if (action === "claim_reward") {
    const customerId = await getCustomerIdFromCookie();
    if (!customerId) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
    const parsed = claimSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });

    const tier = LOYALTY_TIERS.find((t) => t.id === parsed.data.tierId);
    if (!tier) return NextResponse.json({ error: "Palier introuvable" }, { status: 404 });

    const customer = crm.customers.find((c) => c.id === customerId);
    if (!customer) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
    if (customer.banned || customer.blocked || customer.locked) {
      return NextResponse.json(
        { error: "Action impossible : votre compte est actuellement restreint (bloqué, verrouillé ou banni)." },
        { status: 403 },
      );
    }
    if (customer.points < tier.pointsRequired) {
      return NextResponse.json({ error: "Points insuffisants pour ce palier" }, { status: 400 });
    }

    const reward: CustomerReward = {
      id: `rew-${crypto.randomUUID().slice(0, 6)}`,
      tierId: tier.id,
      label: parsed.data.optionLabel,
      code: `LC-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      status: "disponible",
      claimedAt: new Date().toISOString(),
    };

    const updatedCustomers = crm.customers.map((c) =>
      c.id === customer.id
        ? {
            ...c,
            points: c.points - tier.pointsRequired,
            rewardsClaimed: [reward, ...c.rewardsClaimed],
          }
        : c,
    );
    const updated = await saveCrmData({ ...crm, customers: updatedCustomers });
    const updatedCust = updated.customers.find((c) => c.id === customer.id)!;
    return NextResponse.json({ customer: sanitizeCustomer(updatedCust), reward });
  }

  if (action === "create_order") {
    const customerId = await getCustomerIdFromCookie();
    if (!customerId) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Commande invalide" },
        { status: 400 },
      );
    }

    const customer = crm.customers.find((c) => c.id === customerId);
    if (!customer) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
    if (customer.banned || customer.blocked || customer.locked) {
      return NextResponse.json(
        { error: "Commande impossible : votre compte est actuellement restreint (bloqué, verrouillé ou banni)." },
        { status: 403 },
      );
    }

    const itemsPoints =
      Array.isArray(parsed.data.items) && parsed.data.items.length > 0
        ? parsed.data.items.reduce(
            (sum, item) => sum + Math.max(1, Math.floor((item.price * item.quantity) / 1000)),
            0,
          )
        : Math.max(1, Math.floor(parsed.data.amountFcfa / 1000));
    const pointsEarned = itemsPoints;
    const fullName =
      [parsed.data.customerFirstName, parsed.data.customerLastName].filter(Boolean).join(" ") ||
      customer.name;
    const order: LoyaltyOrder = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      customerId: customer.id,
      customerName: fullName,
      customerFirstName: parsed.data.customerFirstName || undefined,
      customerLastName: parsed.data.customerLastName || undefined,
      customerPhone: parsed.data.customerPhone || customer.phone,
      deliveryMode: parsed.data.deliveryMode,
      deliveryAddress: parsed.data.deliveryAddress || undefined,
      deliveryLandmark: parsed.data.deliveryLandmark || undefined,
      deliveryRecipientPhone: parsed.data.deliveryRecipientPhone || undefined,
      paymentMethod: parsed.data.paymentMethod,
      paymentProofUrl: parsed.data.paymentProofUrl || undefined,
      iwopayOrderNumber: parsed.data.iwopayOrderNumber || undefined,
      extraNotes: parsed.data.extraNotes || undefined,
      items: parsed.data.items,
      amountFcfa: parsed.data.amountFcfa,
      itemsSummary: parsed.data.itemsSummary,
      rewardCodeUsed: parsed.data.rewardCodeUsed || undefined,
      promoCode: parsed.data.promoCode || undefined,
      pointsEarned,
      status: "en_attente",
      createdAt: new Date().toISOString(),
      supportNotes: [],
    };

    const updated = await saveCrmData({
      ...crm,
      loyaltyOrders: [order, ...crm.loyaltyOrders],
    });

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://resto.chreolempire.com";
    const managerEmail = process.env.RESERVATION_NOTIFICATION_EMAIL;
    if (managerEmail) {
      await sendEmail({
        to: [{ email: managerEmail, name: "Gérant La Cachette" }],
        subject: `🛍️ Nouvelle commande ${order.amountFcfa.toLocaleString("fr-FR")} FCFA — ${order.customerName}`,
        html: `
          <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:24px;border-radius:12px;">
            <h2 style="color:#C59A4A;margin-top:0;">Nouvelle commande client</h2>
            <p><strong>Client :</strong> ${escapeHtml(order.customerName)} (${escapeHtml(order.customerPhone ?? "")})</p>
            <p><strong>Livraison :</strong> ${escapeHtml(order.deliveryMode ?? "Sur place")} ${order.deliveryAddress ? `— ${escapeHtml(order.deliveryAddress)}` : ""}</p>
            <p><strong>Paiement :</strong> ${escapeHtml(order.paymentMethod ?? "")} ${order.iwopayOrderNumber ? `(N° IWOPAY: ${escapeHtml(order.iwopayOrderNumber)})` : order.paymentProofUrl ? "(Capture jointe)" : ""}</p>
            <p><strong>Panier :</strong> ${escapeHtml(order.itemsSummary)}</p>
            <p><strong>Montant :</strong> ${order.amountFcfa.toLocaleString("fr-FR")} FCFA (+${order.pointsEarned} pts)</p>
            ${order.promoCode ? `<p><strong>Code promo :</strong> ${escapeHtml(order.promoCode)}</p>` : ""}
            <p><a href="${siteUrl}/admin/commandes" style="color:#C59A4A;">Traiter la commande dans /admin/commandes</a></p>
          </div>
        `,
      }).catch(() => {});
    }

    await sendEmail({
      to: [{ email: customer.email, name: order.customerName }],
      subject: `✅ Confirmation de votre commande La Cachette (${order.amountFcfa.toLocaleString("fr-FR")} FCFA)`,
      html: `
        <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:24px;border-radius:12px;">
          <h2 style="color:#C59A4A;margin-top:0;">Merci pour votre commande, ${escapeHtml(order.customerName)} !</h2>
          <p><strong>Articles :</strong> ${escapeHtml(order.itemsSummary)}</p>
          <p><strong>Montant :</strong> ${order.amountFcfa.toLocaleString("fr-FR")} FCFA</p>
          <p><strong>Mode :</strong> ${escapeHtml(order.deliveryMode ?? "Sur place")} · <strong>Paiement :</strong> ${escapeHtml(order.paymentMethod ?? "")}</p>
          <p>Dès que votre paiement sera validé par notre équipe, vous recevrez <strong>+${order.pointsEarned} points de fidélité</strong>.</p>
          <p><a href="${siteUrl}/fidelite" style="color:#C59A4A;">Suivre ma commande &amp; mes points</a></p>
        </div>
      `,
    }).catch(() => {});

    await sendTelegramMessage(
      `🛍️ <b>Nouvelle commande client</b>\n\n` +
        `👤 <b>Client :</b> ${escapeTelegramHtml(order.customerName)}\n` +
        `📱 <b>Tél :</b> ${escapeTelegramHtml(order.customerPhone ?? "")}\n` +
        `🚚 <b>Livraison :</b> ${escapeTelegramHtml(order.deliveryMode ?? "Sur place")}\n` +
        `💳 <b>Paiement :</b> ${escapeTelegramHtml(order.paymentMethod ?? "")}\n` +
        `🍽️ <b>Panier :</b> ${escapeTelegramHtml(order.itemsSummary)}\n` +
        `💰 <b>Montant :</b> ${order.amountFcfa.toLocaleString("fr-FR")} FCFA (+${order.pointsEarned} pts)`,
      "HTML",
    ).catch(() => {});
    return NextResponse.json(
      {
        order,
        orders: updated.loyaltyOrders.filter((o) => o.customerId === customer.id),
      },
      { status: 201 },
    );
  }

  if (action === "update_order_status") {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Accès staff requis" }, { status: 403 });
    const parsed = updateStatusSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });

    const order = crm.loyaltyOrders.find((o) => o.id === parsed.data.orderId);
    if (!order) return NextResponse.json({ error: "Commande introuvable" }, { status: 404 });
    if (order.locked || order.blocked || order.banned) {
      return NextResponse.json(
        { error: "Cette commande est verrouillée ou bloquée : déverrouillez-la avant de changer son statut." },
        { status: 403 },
      );
    }

    const nextStatus: OrderStatus = parsed.data.status;
    const now = new Date().toISOString();
    const isCreditStatus = nextStatus === "payée" || nextStatus === "livrée";
    // Double-check anti-doublon de points : crédit immédiat sur payée ou livrée, jamais deux fois
    const shouldCreditPoints = isCreditStatus && !order.pointsCreditedAt;

    const nextOrders = crm.loyaltyOrders.map((o) =>
      o.id === order.id
        ? {
            ...o,
            status: nextStatus,
            paidAt: shouldCreditPoints ? now : o.paidAt,
            verifiedBy: shouldCreditPoints ? session.name : o.verifiedBy,
            verifiedAt: shouldCreditPoints ? now : o.verifiedAt,
            pointsCreditedAt: shouldCreditPoints ? now : o.pointsCreditedAt,
          }
        : o,
    );

    const nextCustomers = shouldCreditPoints
      ? applyCustomerPointsAndReferralBonus(
          crm.customers,
          order.customerId,
          order.pointsEarned,
          order.amountFcfa,
          order.rewardCodeUsed,
          now,
        )
      : crm.customers;

    const updated = await saveCrmData({
      ...crm,
      loyaltyOrders: nextOrders,
      customers: nextCustomers,
    });
    return NextResponse.json({
      data: updated,
      orders: updated.loyaltyOrders,
      customers: updated.customers.map(sanitizeCustomer),
    });
  }

  if (action === "add_order_support_note") {
    const staffSession = await getSession();
    const customerId = await getCustomerIdFromCookie();
    if (!staffSession && !customerId) {
      return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
    }
    const parsed = supportNoteSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Message invalide" }, { status: 400 });

    const order = crm.loyaltyOrders.find((o) => o.id === parsed.data.orderId);
    if (!order) return NextResponse.json({ error: "Commande introuvable" }, { status: 404 });
    if (order.locked || order.blocked || order.banned) {
      return NextResponse.json(
        { error: "Cette commande est verrouillée ou bloquée : déverrouillez-la avant de changer son statut." },
        { status: 403 },
      );
    }
    if (!staffSession && order.customerId !== customerId) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }

    const cust = crm.customers.find((c) => c.id === customerId);
    const note = {
      id: `note-${crypto.randomUUID().slice(0, 6)}`,
      author: staffSession ? staffSession.name : cust?.name ?? "Client",
      role: staffSession ? staffSession.role : "CLIENT",
      text: parsed.data.text,
      createdAt: new Date().toISOString(),
    };

    const nextOrders = crm.loyaltyOrders.map((o) =>
      o.id === order.id ? { ...o, supportNotes: [...(o.supportNotes ?? []), note] } : o,
    );
    const updated = await saveCrmData({ ...crm, loyaltyOrders: nextOrders });
    return NextResponse.json({
      orders: staffSession
        ? updated.loyaltyOrders
        : updated.loyaltyOrders.filter((o) => o.customerId === customerId),
    });
  }

  if (action === "mark_order_paid") {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Accès staff requis" }, { status: 403 });
    const parsed = markPaidSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });

    const order = crm.loyaltyOrders.find((o) => o.id === parsed.data.orderId);
    if (!order) return NextResponse.json({ error: "Commande introuvable" }, { status: 404 });
    if (order.locked || order.blocked || order.banned) {
      return NextResponse.json(
        { error: "Cette commande est verrouillée ou bloquée : déverrouillez-la avant de changer son statut." },
        { status: 403 },
      );
    }
    if (order.status === "payée" || order.pointsCreditedAt) {
      return NextResponse.json(
        { error: "Double check : cette commande est déjà payée et ses points ont déjà été crédités." },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const nextOrders = crm.loyaltyOrders.map((o) =>
      o.id === order.id
        ? {
            ...o,
            status: "payée" as const,
            paidAt: now,
            verifiedBy: session.name,
            verifiedAt: now,
            pointsCreditedAt: now,
          }
        : o,
    );

    const nextCustomers = applyCustomerPointsAndReferralBonus(
      crm.customers,
      order.customerId,
      order.pointsEarned,
      order.amountFcfa,
      order.rewardCodeUsed,
      now,
    );

    const updated = await saveCrmData({
      ...crm,
      loyaltyOrders: nextOrders,
      customers: nextCustomers,
    });
    return NextResponse.json({ data: updated });
  }

  if (action === "manual_qr_order") {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Accès staff requis" }, { status: 403 });

    const manualSchema = z.object({
      qrInput: z.string().trim().min(3, "Token QR requis"),
      amountFcfa: z.number().int().min(500, "Montant minimum 500 FCFA"),
      itemsSummary: z.string().trim().min(2, "Description requise").max(300),
      receiptRef: z.string().trim().max(80).optional().default(""),
    });
    const parsed = manualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }

    // Extraire le token si le staff colle le JSON brut du QR code
    let tokenToFind = parsed.data.qrInput.trim();
    if (tokenToFind.startsWith("{")) {
      try {
        const obj = JSON.parse(tokenToFind) as { token?: string };
        if (typeof obj.token === "string") tokenToFind = obj.token.trim();
      } catch {
        // garde la valeur brute
      }
    }

    const customer = crm.customers.find(
      (c) =>
        c.qrCodeToken.toLowerCase() === tokenToFind.toLowerCase() ||
        c.phone.replace(/\D/g, "") === tokenToFind.replace(/\D/g, ""),
    );
    if (!customer) {
      return NextResponse.json(
        { error: "Client introuvable pour ce QR Code / téléphone." },
        { status: 404 },
      );
    }

    const cleanRef = parsed.data.receiptRef.trim().toUpperCase();
    if (
      cleanRef &&
      crm.loyaltyOrders.some((o) => (o.receiptRef ?? "").toUpperCase() === cleanRef)
    ) {
      return NextResponse.json(
        { error: `Double check : le ticket ${cleanRef} a déjà été rattaché.` },
        { status: 409 },
      );
    }

    const now = new Date().toISOString();
    const pointsEarned = Math.max(1, Math.floor(parsed.data.amountFcfa / 1000));
    const newOrder: LoyaltyOrder = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      deliveryMode: "Sur place",
      paymentMethod: "Espèces en caisse",
      amountFcfa: parsed.data.amountFcfa,
      itemsSummary: parsed.data.itemsSummary,
      pointsEarned,
      status: "payée",
      createdAt: now,
      paidAt: now,
      verifiedBy: session.name,
      verifiedAt: now,
      pointsCreditedAt: now,
      receiptRef: cleanRef || undefined,
      attachedManually: true,
      supportNotes: [],
    };

    const nextCustomers = applyCustomerPointsAndReferralBonus(
      crm.customers,
      customer.id,
      pointsEarned,
      parsed.data.amountFcfa,
      undefined,
      now,
    );

    const updated = await saveCrmData({
      ...crm,
      loyaltyOrders: [newOrder, ...crm.loyaltyOrders],
      customers: nextCustomers,
    });
    return NextResponse.json({ order: newOrder, orders: updated.loyaltyOrders }, { status: 201 });
  }

  if (action === "attach_card_to_order") {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Accès staff requis" }, { status: 403 });

    const attachSchema = z.object({
      orderId: z.string().trim().min(1, "ID commande requis"),
      qrInput: z.string().trim().min(3, "QR Code ou téléphone requis"),
    });
    const parsed = attachSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }

    const order = crm.loyaltyOrders.find((o) => o.id === parsed.data.orderId);
    if (!order) {
      return NextResponse.json({ error: "Commande introuvable." }, { status: 404 });
    }
    if (order.locked || order.blocked || order.banned) {
      return NextResponse.json(
        { error: "Impossible de rattacher une carte QR : cette commande est verrouillée ou bloquée." },
        { status: 403 },
      );
    }
    if (order.status === "annulée") {
      return NextResponse.json(
        { error: "Impossible de rattacher une carte de fidélité à une commande annulée." },
        { status: 400 },
      );
    }

    // Anti-doublon : si les points ont déjà été crédités ou si une carte est déjà rattachée
    if (order.pointsCreditedAt || order.attachedManually) {
      return NextResponse.json(
        {
          error:
            "Cette commande possède déjà une carte de fidélité rattachée — les points ne peuvent pas être doublés.",
        },
        { status: 409 },
      );
    }

    // Vérification du délai maximum de rattachement (48h)
    const refTimeMs = Date.parse(order.paidAt ?? order.createdAt);
    if (!Number.isNaN(refTimeMs)) {
      const hoursElapsed = (Date.now() - refTimeMs) / (1000 * 60 * 60);
      if (hoursElapsed > ATTACH_DEADLINE_HOURS) {
        return NextResponse.json(
          {
            error: `Hors délai : cette commande date de plus de ${ATTACH_DEADLINE_HOURS}h. Elle ne peut plus recevoir de points de fidélité.`,
          },
          { status: 400 },
        );
      }
    }

    const customer = findCustomerByQrOrPhone(crm.customers, parsed.data.qrInput);
    if (!customer) {
      return NextResponse.json(
        { error: "Client introuvable pour ce QR Code ou téléphone." },
        { status: 404 },
      );
    }

    const now = new Date().toISOString();
    const shouldCreditNow = order.status === "payée" && !order.pointsCreditedAt;
    const pointsToCredit =
      order.pointsEarned > 0 ? order.pointsEarned : Math.max(1, Math.floor(order.amountFcfa / 1000));

    const nextOrders = crm.loyaltyOrders.map((o) =>
      o.id === order.id
        ? {
            ...o,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: o.customerPhone ?? customer.phone,
            pointsEarned: pointsToCredit,
            attachedManually: true,
            verifiedBy: session.name,
            verifiedAt: now,
            pointsCreditedAt: shouldCreditNow ? now : o.pointsCreditedAt,
          }
        : o,
    );

    const nextCustomers = shouldCreditNow
      ? applyCustomerPointsAndReferralBonus(
          crm.customers,
          customer.id,
          pointsToCredit,
          order.amountFcfa,
          order.rewardCodeUsed,
          now,
        )
      : crm.customers;

    const updated = await saveCrmData({
      ...crm,
      loyaltyOrders: nextOrders,
      customers: nextCustomers,
    });

    const updatedCustomer = updated.customers.find((c) => c.id === customer.id);
    return NextResponse.json({
      orders: updated.loyaltyOrders,
      customers: updated.customers.map(sanitizeCustomer),
      customer: updatedCustomer ? sanitizeCustomer(updatedCustomer) : undefined,
      creditedNow: shouldCreditNow,
      pointsCredited: shouldCreditNow ? pointsToCredit : 0,
      message: shouldCreditNow
        ? `Carte de ${customer.name} rattachée ! +${pointsToCredit} pts crédités (solde : ${updatedCustomer?.points ?? 0} pts).`
        : `Carte de ${customer.name} rattachée ! Les +${pointsToCredit} pts seront crédités dès validation du paiement.`,
    });
  }

  if (action === "forgot_request") {
    const schema = z.object({
      email: z.string().trim().email("Email invalide"),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Adresse email invalide" }, { status: 400 });
    }
    const emailLower = parsed.data.email.toLowerCase();
    const customer = crm.customers.find((c) => c.email.toLowerCase() === emailLower);
    if (customer?.banned) {
      return NextResponse.json(
        { error: "Ce compte a été banni. Réinitialisation impossible." },
        { status: 403 },
      );
    }
    if (!customer) {
      return NextResponse.json({
        ok: true,
        message: "Si ce compte existe, un code à 6 chiffres a été envoyé par email.",
      });
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const resetOtpHash = await hashPassword(code);
    const resetOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await saveCrmData({
      ...crm,
      customers: crm.customers.map((c) =>
        c.id === customer.id ? { ...c, resetOtpHash, resetOtpExpiresAt } : c,
      ),
    });

    await sendEmail({
      to: [{ email: customer.email, name: customer.name }],
      subject: `🔑 Code de réinitialisation La Cachette : ${code}`,
      html: `
        <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:32px;border-radius:12px;">
          <h2 style="color:#C59A4A;margin-top:0;">Réinitialisation de votre mot de passe</h2>
          <p>Bonjour <strong>${escapeHtml(customer.name)}</strong>,</p>
          <p>Voici votre code de vérification (valable 10 minutes) :</p>
          <p style="font-family:monospace;font-size:32px;letter-spacing:8px;color:#C59A4A;font-weight:bold;">${code}</p>
        </div>
      `,
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      message: "Un code de réinitialisation a été envoyé à votre adresse email.",
    });
  }

  if (action === "forgot_reset") {
    const schema = z.object({
      email: z.string().trim().email("Email invalide"),
      code: z.string().trim().length(6, "Code à 6 chiffres requis"),
      newPassword: z.string().min(6, "6 caractères minimum").max(100),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }
    const emailLower = parsed.data.email.toLowerCase();
    const customer = crm.customers.find((c) => c.email.toLowerCase() === emailLower);
    if (!customer || !customer.resetOtpHash || !customer.resetOtpExpiresAt) {
      return NextResponse.json({ error: "Code expiré ou invalide." }, { status: 401 });
    }
    if (new Date() > new Date(customer.resetOtpExpiresAt)) {
      return NextResponse.json({ error: "Code expiré. Recommencez la demande." }, { status: 401 });
    }
    const valid = await verifyPassword(parsed.data.code, customer.resetOtpHash);
    if (!valid) {
      return NextResponse.json({ error: "Code incorrect." }, { status: 401 });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await saveCrmData({
      ...crm,
      customers: crm.customers.map((c) =>
        c.id === customer.id
          ? { ...c, passwordHash, resetOtpHash: undefined, resetOtpExpiresAt: undefined }
          : c,
      ),
    });

    return NextResponse.json({
      ok: true,
      message: "Mot de passe réinitialisé ! Vous pouvez maintenant vous connecter.",
    });
  }

  if (action === "rotate_qr_token") {
    const customerId = await getCustomerIdFromCookie();
    if (!customerId) {
      return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
    }
    const customer = crm.customers.find((c) => c.id === customerId);
    if (!customer) {
      return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
    }
    if (customer.banned || customer.locked) {
      return NextResponse.json(
        { error: "Impossible de régénérer votre QR Code : ce compte est verrouillé ou banni." },
        { status: 403 },
      );
    }
    const newToken = `LC-VIP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const updatedCustomers = crm.customers.map((c) =>
      c.id === customer.id ? { ...c, qrCodeToken: newToken } : c,
    );
    const updated = await saveCrmData({ ...crm, customers: updatedCustomers });
    const fresh = updated.customers.find((c) => c.id === customer.id)!;
    return NextResponse.json({
      customer: sanitizeCustomer(fresh),
      message: "Votre QR Code VIP a été révoqué et régénéré en toute sécurité.",
    });
  }

  if (action === "update_profile") {
    const customerId = await getCustomerIdFromCookie();
    if (!customerId) {
      return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
    }
    const schema = z.object({
      name: z.string().trim().min(2, "Nom et prénom requis").max(120).optional(),
      email: z.string().trim().email("Email invalide").optional(),
      phone: z.string().trim().min(6, "Téléphone invalide").max(30).optional(),
      currentPassword: z.string().optional(),
      newPassword: z.string().min(6, "6 caractères minimum").max(100).optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }
    const customer = crm.customers.find((c) => c.id === customerId);
    if (!customer) {
      return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
    }
    if (customer.banned || customer.locked) {
      return NextResponse.json(
        { error: "Modification impossible : votre compte est verrouillé ou banni." },
        { status: 403 },
      );
    }

    let nextEmail = customer.email;
    if (parsed.data.email && parsed.data.email.toLowerCase() !== customer.email.toLowerCase()) {
      const candidate = parsed.data.email.toLowerCase();
      if (crm.customers.some((c) => c.id !== customer.id && c.email.toLowerCase() === candidate)) {
        return NextResponse.json(
          { error: "Cette adresse email est déjà utilisée par un autre compte." },
          { status: 409 },
        );
      }
      nextEmail = candidate;
    }

    let nextPasswordHash = customer.passwordHash;
    if (parsed.data.newPassword) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          { error: "Saisissez votre mot de passe actuel pour en définir un nouveau." },
          { status: 400 },
        );
      }
      const ok = await verifyPassword(parsed.data.currentPassword, customer.passwordHash);
      if (!ok) {
        return NextResponse.json({ error: "Mot de passe actuel incorrect." }, { status: 401 });
      }
      nextPasswordHash = await hashPassword(parsed.data.newPassword);
    }

    const updatedCustomers = crm.customers.map((c) =>
      c.id === customer.id
        ? {
            ...c,
            name: parsed.data.name ?? c.name,
            email: nextEmail,
            phone: parsed.data.phone ?? c.phone,
            passwordHash: nextPasswordHash,
          }
        : c,
    );
    const updated = await saveCrmData({ ...crm, customers: updatedCustomers });
    const fresh = updated.customers.find((c) => c.id === customer.id)!;
    return NextResponse.json({
      customer: sanitizeCustomer(fresh),
      message: "Profil mis à jour avec succès !",
    });
  }

  if (action === "admin_bulk_moderate") {
    const staffSession = await getSession();
    if (!staffSession || staffSession.role !== "ADMIN") {
      return NextResponse.json({ error: "Accès administrateur requis" }, { status: 403 });
    }
    const schema = z.object({
      target: z.enum(["customers", "orders"]),
      ids: z.array(z.string().trim().min(1)).min(1),
      op: z.enum([
        "block",
        "unblock",
        "lock",
        "unlock",
        "ban",
        "unban",
        "restore",
        "delete",
        "edit",
      ]),
      patch: z
        .object({
          name: z.string().trim().min(1).max(120).optional(),
          phone: z.string().trim().min(6).max(40).optional(),
          email: z.string().trim().email().optional(),
          itemsSummary: z.string().trim().min(1).max(500).optional(),
        })
        .optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }

    const { target, ids, op, patch } = parsed.data;
    const idSet = new Set(ids);

    const applyFlag = <T extends { id: string; blocked?: boolean; locked?: boolean; banned?: boolean }>(
      item: T,
    ): T => {
      if (!idSet.has(item.id)) return item;
      switch (op) {
        case "block":
          return { ...item, blocked: true };
        case "unblock":
          return { ...item, blocked: false };
        case "lock":
          return { ...item, locked: true };
        case "unlock":
          return { ...item, locked: false };
        case "ban":
          return { ...item, banned: true };
        case "unban":
          return { ...item, banned: false };
        case "restore":
          return { ...item, blocked: false, locked: false, banned: false };
        default:
          return item;
      }
    };

    let nextCustomers = crm.customers;
    let nextOrders = crm.loyaltyOrders;

    if (target === "customers") {
      if (op === "delete") {
        nextCustomers = crm.customers.filter((c) => !idSet.has(c.id));
      } else if (op === "edit" && patch) {
        nextCustomers = crm.customers.map((c) =>
          idSet.has(c.id)
            ? {
                ...c,
                ...(patch.name ? { name: patch.name } : {}),
                ...(patch.phone ? { phone: patch.phone } : {}),
                ...(patch.email ? { email: patch.email.toLowerCase() } : {}),
              }
            : c,
        );
      } else {
        nextCustomers = crm.customers.map(applyFlag);
      }
    } else {
      if (op === "delete") {
        nextOrders = crm.loyaltyOrders.filter((o) => !idSet.has(o.id));
      } else if (op === "edit" && patch?.itemsSummary) {
        nextOrders = crm.loyaltyOrders.map((o) =>
          idSet.has(o.id) ? { ...o, itemsSummary: patch.itemsSummary! } : o,
        );
      } else {
        nextOrders = crm.loyaltyOrders.map(applyFlag);
      }
    }

    const updated = await saveCrmData({
      ...crm,
      customers: nextCustomers,
      loyaltyOrders: nextOrders,
    });

    return NextResponse.json({
      ok: true,
      orders: updated.loyaltyOrders,
      customers: updated.customers.map(sanitizeCustomer),
    });
  }

  if (action === "admin_send_password_reset") {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Accès staff requis" }, { status: 403 });

    const schema = z.object({
      customerId: z.string().trim().min(1, "Client requis"),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Client invalide" }, { status: 400 });
    }

    const customer = crm.customers.find((c) => c.id === parsed.data.customerId);
    if (!customer) {
      return NextResponse.json({ error: "Client introuvable" }, { status: 404 });
    }

    const tempPassword = `LC${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const passwordHash = await hashPassword(tempPassword);

    await saveCrmData({
      ...crm,
      customers: crm.customers.map((c) =>
        c.id === customer.id
          ? { ...c, passwordHash, resetOtpHash: undefined, resetOtpExpiresAt: undefined }
          : c,
      ),
    });

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://resto.chreolempire.com";
    await sendEmail({
      to: [{ email: customer.email, name: customer.name }],
      subject: "🔑 Votre nouveau mot de passe temporaire — La Cachette",
      html: `
        <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:32px;border-radius:12px;">
          <h2 style="color:#C59A4A;margin-top:0;">Accès à votre espace client La Cachette</h2>
          <p>Bonjour <strong>${escapeHtml(customer.name)}</strong>,</p>
          <p>Notre équipe vous a généré un nouveau mot de passe temporaire pour accéder à votre carte fidélité :</p>
          <p style="font-family:monospace;font-size:26px;letter-spacing:4px;color:#C59A4A;font-weight:bold;">${escapeHtml(tempPassword)}</p>
          <p style="font-size:13px;color:#b0a090;">Vous pourrez le modifier dès votre connexion dans l'onglet <strong>Profil</strong>.</p>
          <p style="margin-top:20px;">
            <a href="${siteUrl}/client" style="background:#C59A4A;color:#171310;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">
              Me connecter
            </a>
          </p>
        </div>
      `,
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      tempPassword,
      email: customer.email,
      phone: customer.phone,
      name: customer.name,
      message: `Nouveau mot de passe temporaire envoyé par email à ${customer.email}.`,
    });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
