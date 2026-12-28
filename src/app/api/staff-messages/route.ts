import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { getCrmData, saveCrmData } from "@/lib/crm-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  checkHoneypot,
  isAllowedOrigin,
  isBlockedEmailDomain,
  isFakePhoneNumber,
  isSubmittedTooFast,
  isSuspiciousBotText,
} from "@/lib/anti-bot";
import type { StaffMessage } from "@/lib/crm-types";

const createStaffMessageSchema = z.object({
  workerId: z.string().trim().min(1, "Membre requis"),
  authorName: z.string().trim().min(1, "Votre nom est requis").max(80),
  authorContact: z.string().trim().max(120).optional().default(""),
  text: z.string().trim().min(2, "Message requis").max(1000),
});

const patchStaffMessageSchema = z.object({
  messageId: z.string().trim().min(1),
  readByAdmin: z.boolean().optional(),
  readByStaff: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const data = await getCrmData();
    const session = await getSession();
    const workerId = request.nextUrl.searchParams.get("workerId");

    const publicWorkers = data.workers
      .filter((w) => !w.archived && (Boolean(session) || (!w.blocked && !w.banned)))
      .map((w) => ({
        id: w.id,
        name: w.name,
        role: w.role,
        teamId: w.teamId,
        performanceScore: w.performanceScore,
        onTimeRate: w.onTimeRate,
        completedTasks: w.completedTasks,
        status: w.status,
        archivedStatsSnapshot: w.archivedStatsSnapshot ?? [],
      }));

    return NextResponse.json({
      workers: publicWorkers,
      teams: data.teams,
      reviews: session
        ? data.reviews
        : data.reviews.filter((r) => !r.blocked && !r.banned),
      // Les messages privés aux membres sont visibles aux sessions staff/admin authentifiées
      staffMessages: session
        ? workerId
          ? data.staffMessages.filter((m) => m.workerId === workerId)
          : data.staffMessages
        : [],
    });
  } catch {
    return NextResponse.json(
      { workers: [], teams: [], reviews: [], staffMessages: [] },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers)) {
    return NextResponse.json({ error: "Origine non autorisée" }, { status: 403 });
  }
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`staff_msg:${ip}`, 5, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Trop de messages envoyés. Réessayez dans quelques minutes." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  // Honeypot invisible + time-trap : rejet silencieux des bots
  if (checkHoneypot(body) || isSubmittedTooFast(body)) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const parsed = createStaffMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  const contact = parsed.data.authorContact;
  if (
    isSuspiciousBotText(parsed.data.authorName) ||
    isSuspiciousBotText(parsed.data.text) ||
    (contact.includes("@") && isBlockedEmailDomain(contact)) ||
    (!contact.includes("@") && contact.replace(/\D/g, "").length >= 7 && isFakePhoneNumber(contact))
  ) {
    return NextResponse.json(
      { error: "Coordonnées ou message non autorisés." },
      { status: 400 },
    );
  }

  try {
    const current = await getCrmData();
    const worker = current.workers.find((w) => w.id === parsed.data.workerId);
    if (!worker) {
      return NextResponse.json({ error: "Membre introuvable" }, { status: 404 });
    }

    const msg: StaffMessage = {
      id: `smsg-${crypto.randomUUID().slice(0, 8)}`,
      workerId: worker.id,
      authorName: parsed.data.authorName,
      authorContact: parsed.data.authorContact || undefined,
      text: parsed.data.text,
      createdAt: new Date().toISOString(),
      readByAdmin: false,
      readByStaff: false,
    };

    await saveCrmData({
      ...current,
      staffMessages: [msg, ...current.staffMessages],
    });

    return NextResponse.json({ message: msg }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Impossible d'envoyer le message" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  const parsed = patchStaffMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  }

  try {
    const current = await getCrmData();
    const nextMessages = current.staffMessages.map((m) =>
      m.id === parsed.data.messageId
        ? {
            ...m,
            readByAdmin: parsed.data.readByAdmin ?? m.readByAdmin,
            readByStaff: parsed.data.readByStaff ?? m.readByStaff,
          }
        : m,
    );
    const updated = await saveCrmData({
      ...current,
      staffMessages: nextMessages,
    });
    return NextResponse.json({ staffMessages: updated.staffMessages });
  } catch {
    return NextResponse.json({ error: "Mise à jour impossible" }, { status: 500 });
  }
}
