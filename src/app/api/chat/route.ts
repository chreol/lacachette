import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { getCrmData, saveCrmData } from "@/lib/crm-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  checkHoneypot,
  isAllowedOrigin,
  isSubmittedTooFast,
  isSuspiciousBotText,
} from "@/lib/anti-bot";
import type { ChatMessage } from "@/lib/crm-types";

const createMessageSchema = z.object({
  senderName: z.string().trim().min(1, "Nom requis").max(80),
  senderRole: z.string().trim().max(80).optional().default("Équipier"),
  workerId: z.string().trim().max(80).optional().default(""),
  text: z.string().trim().min(1, "Message requis").max(1000),
  pinned: z.boolean().optional().default(false),
});

const patchMessageSchema = z.object({
  messageId: z.string().trim().min(1),
  pinned: z.boolean(),
});

export async function GET() {
  try {
    const [data, session] = await Promise.all([getCrmData(), getSession()]);
    const visibleMessages = session
      ? data.chatMessages
      : data.chatMessages.filter((m) => !m.blocked && !m.banned);
    return NextResponse.json({
      chatMessages: visibleMessages,
      workers: data.workers
        .filter((w) => session || (!w.blocked && !w.banned))
        .map((w) => ({
          id: w.id,
          name: w.name,
          role: w.role,
          teamId: w.teamId,
          status: w.status,
        })),
      teams: data.teams,
    });
  } catch {
    return NextResponse.json(
      { chatMessages: [], workers: [], teams: [] },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers)) {
    return NextResponse.json({ error: "Origine non autorisée" }, { status: 403 });
  }
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`staff_chat:${ip}`, 10, 5 * 60 * 1000);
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

  const parsed = createMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  if (
    isSuspiciousBotText(parsed.data.senderName) ||
    isSuspiciousBotText(parsed.data.text)
  ) {
    return NextResponse.json({ error: "Contenu non autorisé." }, { status: 400 });
  }

  try {
    const current = await getCrmData();
    const matchedWorker = parsed.data.workerId
      ? current.workers.find((w) => w.id === parsed.data.workerId)
      : undefined;

    const newMessage: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      senderName: matchedWorker ? matchedWorker.name : parsed.data.senderName,
      senderRole: matchedWorker ? matchedWorker.role : parsed.data.senderRole || "Équipier",
      workerId: matchedWorker ? matchedWorker.id : parsed.data.workerId,
      text: parsed.data.text,
      createdAt: new Date().toISOString(),
      pinned: parsed.data.pinned,
    };

    const updated = await saveCrmData({
      ...current,
      chatMessages: [...current.chatMessages, newMessage],
    });

    return NextResponse.json({ message: newMessage, chatMessages: updated.chatMessages }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Impossible d'envoyer le message" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Connexion staff requise" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  const parsed = patchMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  }

  try {
    const current = await getCrmData();
    const nextMessages = current.chatMessages.map((msg) =>
      msg.id === parsed.data.messageId ? { ...msg, pinned: parsed.data.pinned } : msg,
    );
    const updated = await saveCrmData({
      ...current,
      chatMessages: nextMessages,
    });
    return NextResponse.json({ chatMessages: updated.chatMessages });
  } catch {
    return NextResponse.json({ error: "Impossible de mettre à jour le message" }, { status: 500 });
  }
}
