import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCrmData, saveCrmData } from "@/lib/crm-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  checkHoneypot,
  isAllowedOrigin,
  isSubmittedTooFast,
  isSuspiciousBotText,
} from "@/lib/anti-bot";
import type { Review, VisitorChatMessage } from "@/lib/crm-types";

const createVisitorMessageSchema = z.object({
  author: z.string().trim().min(1, "Votre nom est requis").max(80),
  rating: z.number().int().min(1).max(5).default(5),
  comment: z.string().trim().min(2, "Votre message/avis est requis").max(1000),
  space: z.string().trim().max(80).optional().default(""),
  workerId: z.string().trim().max(80).optional().default(""),
});

export async function GET() {
  try {
    const data = await getCrmData();
    // Masquer automatiquement tout élément bloqué ou banni côté public
    return NextResponse.json({
      messages: data.visitorChatMessages,
      reviews: data.reviews.filter((r) => !r.blocked && !r.banned),
      workers: data.workers
        .filter((w) => !w.blocked && !w.banned)
        .map((w) => ({
          id: w.id,
          name: w.name,
          role: w.role,
          teamId: w.teamId,
        })),
      teams: data.teams,
    });
  } catch {
    return NextResponse.json(
      { messages: [], reviews: [], workers: [], teams: [] },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers)) {
    return NextResponse.json({ error: "Origine non autorisée" }, { status: 403 });
  }
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`visitor_chat:${ip}`, 5, 10 * 60 * 1000);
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

  if (checkHoneypot(body) || isSubmittedTooFast(body)) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const parsed = createVisitorMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  if (isSuspiciousBotText(parsed.data.author) || isSuspiciousBotText(parsed.data.comment)) {
    return NextResponse.json({ error: "Contenu non autorisé." }, { status: 400 });
  }

  try {
    const current = await getCrmData();
    const matchedWorker = parsed.data.workerId
      ? current.workers.find((w) => w.id === parsed.data.workerId)
      : undefined;

    const now = new Date().toISOString();
    const reviewId = `rev-${crypto.randomUUID().slice(0, 8)}`;
    const msgId = `vmsg-${crypto.randomUUID().slice(0, 8)}`;

    const commentWithSpace = parsed.data.space
      ? `[${parsed.data.space}] ${parsed.data.comment}`
      : parsed.data.comment;

    const newReview: Review = {
      id: reviewId,
      author: parsed.data.author,
      rating: parsed.data.rating,
      comment: commentWithSpace,
      workerId: matchedWorker?.id ?? "",
      teamId: matchedWorker?.teamId ?? "",
      createdAt: now,
    };

    const newVisitorMsg: VisitorChatMessage = {
      id: msgId,
      author: parsed.data.author,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      space: parsed.data.space || undefined,
      workerId: matchedWorker?.id ?? "",
      teamId: matchedWorker?.teamId ?? "",
      createdAt: now,
      reviewId,
    };

    const updated = await saveCrmData({
      ...current,
      reviews: [newReview, ...current.reviews],
      visitorChatMessages: [...current.visitorChatMessages, newVisitorMsg],
    });

    return NextResponse.json(
      {
        message: newVisitorMsg,
        review: newReview,
        messages: updated.visitorChatMessages,
        reviews: updated.reviews,
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ error: "Impossible d'enregistrer votre avis" }, { status: 500 });
  }
}
