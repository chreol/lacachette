import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { updateReservationSchema } from "@/lib/validation";
import { fromPrismaSpaceChoice, statusLabels, spaceLabels } from "@/lib/reservation-mapping";
import { sendEmail } from "@/lib/email";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { buildStatusUpdateClientEmail } from "@/lib/email-templates";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegram";
import { getReservationPolicies, saveReservationPolicyMeta } from "@/lib/reservation-reminders";
import {
  RESERVATION_FREE_MODIFICATION_HOURS,
  RESERVATION_MAX_RESCHEDULES,
  computeEndTime,
  getSpaceDeposit,
  parseYaoundeDateTimeMs,
} from "@/lib/reservation-policy";
import { generateReservationPolicyPdfBase64 } from "@/lib/reservation-policy-pdf";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const parsed = updateReservationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Données invalides", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await prisma.reservation.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  const { status, statusNote, date, time } = parsed.data;
  if (status === "RESCHEDULED" && (!date || !time)) {
    return NextResponse.json(
      {
        error:
          "Pour une réservation décalée, la nouvelle date et la nouvelle heure sont obligatoires.",
      },
      { status: 400 },
    );
  }
  const policies = await getReservationPolicies();
  const currentPolicy = policies[id];
  const spaceKey = fromPrismaSpaceChoice(existing.space);
  const depositAmountFcfa = currentPolicy?.depositAmountFcfa ?? getSpaceDeposit(spaceKey);
  const isReschedule = (date && date !== existing.date) || (time && time !== existing.time);
  const currentRescheduleCount = currentPolicy?.rescheduleCount ?? 0;

  if (isReschedule) {
    const existingMs = parseYaoundeDateTimeMs(existing.date, existing.time);
    const hoursBefore = existingMs ? (existingMs - Date.now()) / (1000 * 60 * 60) : 999;
    if (currentRescheduleCount >= RESERVATION_MAX_RESCHEDULES) {
      return NextResponse.json(
        {
          error: `Limite atteinte : cette réservation a déjà été reportée ${RESERVATION_MAX_RESCHEDULES} fois.`,
        },
        { status: 400 },
      );
    }
    if (hoursBefore < RESERVATION_FREE_MODIFICATION_HOURS) {
      return NextResponse.json(
        {
          error: `Modification impossible à moins de ${RESERVATION_FREE_MODIFICATION_HOURS}h de l'échéance selon la charte.`,
        },
        { status: 400 },
      );
    }
  }

  const updated = await prisma.reservation.update({
    where: { id },
    data: {
      status,
      statusNote,
      ...(date ? { date } : {}),
      ...(time ? { time } : {}),
    },
  });

  if (isReschedule) {
    await saveReservationPolicyMeta(id, {
      depositAmountFcfa,
      endTime: computeEndTime(updated.time),
      rescheduleCount: currentRescheduleCount + 1,
    });
  }

  const statusLabel = statusLabels[status] ?? status;
  let whatsappLink: string | null = null;

  if (existing.phone) {
    const message = `Bonjour ${existing.name}, votre réservation à La Cachette du ${updated.date} à ${updated.time} est maintenant : ${statusLabel}.${statusNote ? ` (${statusNote})` : ""}`;
    whatsappLink = buildWhatsAppLink(existing.phone, message);
  }

  if (existing.email) {
    const emailHtml = buildStatusUpdateClientEmail({
      name: existing.name,
      date: updated.date,
      time: updated.time,
      guests: existing.guests,
      space: spaceLabels[fromPrismaSpaceChoice(existing.space)] ?? fromPrismaSpaceChoice(existing.space),
      status: statusLabel,
      statusKey: status,
      statusNote,
    });

    await sendEmail({
      to: [{ email: existing.email, name: existing.name }],
      subject: `Votre réservation La Cachette — ${statusLabel}`,
      html: emailHtml,
    }).catch((err) => console.error("[reservations] email statut échoué", err));
  }

  const previousStatusLabel = statusLabels[existing.status] ?? existing.status;

  const statusEmoji: Record<string, string> = {
    CONFIRMED: '✅',
    CANCELLED: '❌',
    RESCHEDULED: '📅',
    OTHER: '💳',
    PENDING: '⏳',
  };
  const emoji = statusEmoji[status] ?? '🔔';

  const safeName = escapeTelegramHtml(existing.name);
  const safePhone = escapeTelegramHtml(existing.phone);
  const safeNote = statusNote ? escapeTelegramHtml(statusNote) : null;
  const statusTelegramMsg = [
    `${emoji} <b>Statut mis à jour — La Cachette</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Client :</b> ${safeName}`,
    `📞 <b>Tél :</b> ${safePhone}`,
    `📲 <b>WhatsApp :</b> <a href="https://wa.me/${existing.phone.replace(/[^\d]/g, '')}">+${existing.phone.replace(/[^\d]/g, '')}</a>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📋 <b>Statut :</b> ${previousStatusLabel} → <b>${statusLabel}</b>`,
    `📅 <b>Date :</b> ${escapeTelegramHtml(updated.date)} à ${escapeTelegramHtml(updated.time)}`,
    `👥 <b>Convives :</b> ${existing.guests}`,
    safeNote ? `📝 <b>Note :</b> <i>${safeNote}</i>` : null,
    `━━━━━━━━━━━━━━━━━━━━`,
    whatsappLink ? `📲 <a href="${whatsappLink}">Contacter le client sur WhatsApp</a>` : null,
    `🔧 <a href="${process.env.ADMIN_URL ?? "https://resto.chreolempire.com/admin"}">Gérer dans l'Admin</a>`,
  ].filter(Boolean).join('\n');

  await sendTelegramMessage(statusTelegramMsg, 'HTML')
    .catch((err) => console.error("[reservations] notification telegram échouée", err));

  return NextResponse.json({
    reservation: { ...updated, space: fromPrismaSpaceChoice(updated.space) },
    whatsappLink,
  });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const { id } = await params;

  try {
    await prisma.reservation.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const { id } = await params;
  const existing = await prisma.reservation.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }
  if (!existing.email) {
    return NextResponse.json(
      { error: "Aucun email renseigné pour cette réservation — utilisez WhatsApp." },
      { status: 400 },
    );
  }

  const policies = await getReservationPolicies();
  const policy = policies[id];
  const spaceKey = fromPrismaSpaceChoice(existing.space);
  const spaceLabel = spaceLabels[spaceKey] ?? spaceKey;
  const depositAmountFcfa = policy?.depositAmountFcfa ?? getSpaceDeposit(spaceKey);
  const endTime = computeEndTime(existing.time);

  const pdfBase64 = generateReservationPolicyPdfBase64({
    reservationId: existing.id,
    name: existing.name,
    phone: existing.phone,
    email: existing.email,
    date: existing.date,
    time: existing.time,
    guests: existing.guests,
    spaceLabel,
    depositAmountFcfa,
    depositPaymentMethod: policy?.depositPaymentMethod,
    conditionsAcceptedAt: policy?.conditionsAcceptedAt,
  });

  await sendEmail({
    to: [{ email: existing.email, name: existing.name }],
    subject: `Rappel des conditions de réservation — La Cachette (${existing.date} ${existing.time})`,
    html: `
      <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:28px;border-radius:12px;max-width:560px;margin:0 auto;">
        <h2 style="color:#C59A4A;margin-top:0;">Rappel des conditions VIP — LA CACHETTE</h2>
        <p>Bonjour <strong>${escapeTelegramHtml(existing.name)}</strong>,</p>
        <p>Pour que votre expérience soit parfaite le <strong>${existing.date}</strong> de <strong>${existing.time} à ${endTime}</strong> (${spaceLabel}), voici l'essentiel :</p>
        <ul style="line-height:1.8;">
          <li><strong>Acompte :</strong> ${depositAmountFcfa.toLocaleString("fr-FR")} FCFA (non remboursable).</li>
          <li><strong>Tolérance d'arrivée :</strong> +30 min max (100 % conservé). Entre +31 et +60 min : 50 % consommable sur place. Au-delà de +60 min : réinitialisé.</li>
          <li><strong>Durée incluse :</strong> 4 heures (extensible sous condition de consommation).</li>
          <li><strong>Report :</strong> 1 modification possible en nous contactant au moins 4h avant (selon disponibilité).</li>
        </ul>
        <p style="font-size:12px;color:#C59A4A;">La charte complète PDF est jointe à cet email.</p>
      </div>
    `,
    attachments: [
      {
        name: `Charte-Reservation-La-Cachette-${existing.id.slice(0, 8)}.pdf`,
        content: pdfBase64,
      },
    ],
  });

  await saveReservationPolicyMeta(id, {
    depositAmountFcfa,
    endTime,
    lastRemindedAt: new Date().toISOString(),
  });

  return NextResponse.json({
    ok: true,
    message: `Charte PDF envoyée à ${existing.email}.`,
  });
}
