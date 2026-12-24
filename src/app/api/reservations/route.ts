import { NextRequest, NextResponse } from "next/server";
import { ReservationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { reservationInputSchema, reservationStatusValues } from "@/lib/validation";
import { toPrismaSpaceChoice, fromPrismaSpaceChoice, spaceLabels, statusLabels } from "@/lib/reservation-mapping";
import { sendEmail } from "@/lib/email";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegram";
import { isSlotAvailable } from "@/lib/availability";
import { buildNewReservationStaffEmail, buildReservationConfirmationClientEmail } from "@/lib/email-templates";
import { buildRestaurantWhatsAppLink, buildWhatsAppLink } from "@/lib/whatsapp";
import { isClosedDate } from "@/lib/opening-hours";
import { getSiteContent } from "@/lib/site-content";
import { SITE_URL } from "@/lib/site";
import {
  getReservationPolicies,
  saveReservationPolicyMeta,
  setReservationReminderOptIn,
} from "@/lib/reservation-reminders";
import {
  RESERVATION_POLICY_VERSION,
  computeEndTime,
  getSpaceDeposit,
} from "@/lib/reservation-policy";
import { generateReservationPolicyPdfBase64 } from "@/lib/reservation-policy-pdf";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const parsed = reservationInputSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Données invalides";
    return NextResponse.json(
      { error: firstIssue, issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;

  if (!data.conditionsAccepted) {
    return NextResponse.json(
      { error: "Veuillez accepter la charte de réservation et d'acompte pour valider." },
      { status: 400 },
    );
  }

  const pm = data.depositPaymentMethod ?? "À régler sur confirmation";
  if ((pm === "Orange Money" || pm === "MTN Mobile Money") && !data.depositProofUrl) {
    return NextResponse.json(
      {
        error: `La preuve de paiement (capture d'écran) est obligatoire pour l'acompte par ${pm}.`,
      },
      { status: 400 },
    );
  }
  if (pm === "IWOPAY" && !data.iwopayOrderNumber?.trim()) {
    return NextResponse.json(
      {
        error:
          "Veuillez d'abord initier et confirmer le paiement de l'acompte via le pop-up IWOPAY avant de soumettre la réservation.",
      },
      { status: 400 },
    );
  }

  const depositAmountFcfa = getSpaceDeposit(data.space);
  const endTime = computeEndTime(data.time);
  const conditionsAcceptedAt = new Date().toISOString();

  const site = await getSiteContent();
  if (isClosedDate(data.date, site.weekHours)) {
    return NextResponse.json({ error: "Le restaurant est fermé ce jour-là." }, { status: 409 });
  }

  // 1. Check availability (capacité de la zone sur ce créneau)
  const available = await isSlotAvailable(data.date, data.time, data.space, data.guests);
  if (!available) {
    return NextResponse.json(
      { error: "Ce créneau n'est plus disponible pour le nombre de convives demandé." },
      { status: 409 }
    );
  }

  // 2. Anti-doublon : même personne (téléphone ou email) sur la même date & même créneau
  const phoneDigits = data.phone.replace(/\D/g, "");
  const normalizedEmail = data.email?.trim().toLowerCase() ?? "";
  const sameSlotReservations = await prisma.reservation.findMany({
    where: {
      date: data.date,
      time: data.time,
      status: { not: "CANCELLED" },
    },
    select: { phone: true, email: true },
  });
  const isDuplicateForPerson = sameSlotReservations.some((row) => {
    const rowDigits = row.phone.replace(/\D/g, "");
    const rowEmail = row.email?.trim().toLowerCase() ?? "";
    return (
      (phoneDigits.length >= 8 && rowDigits === phoneDigits) ||
      (normalizedEmail !== "" && rowEmail === normalizedEmail)
    );
  });
  if (isDuplicateForPerson) {
    return NextResponse.json(
      {
        error:
          "Vous avez déjà une réservation enregistrée pour cette date et ce créneau.",
      },
      { status: 409 },
    );
  }

  const cooldownMs = 10 * 60 * 1000;
  const since = new Date(Date.now() - cooldownMs);
  const recent = await prisma.reservation.findMany({
    where: { createdAt: { gte: since } },
    select: { phone: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  const matchingRecent = recent.find((row) => row.phone.replace(/\D/g, "") === phoneDigits);
  if (matchingRecent) {
    const elapsedMs = Date.now() - new Date(matchingRecent.createdAt).getTime();
    const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
    const mins = Math.floor(retryAfterSeconds / 60);
    const secs = String(retryAfterSeconds % 60).padStart(2, "0");
    return NextResponse.json(
      {
        error: `Une demande vient déjà d'être envoyée avec ce numéro. Réessayez dans ${mins}:${secs}.`,
        retryAfterSeconds,
      },
      { status: 429 },
    );
  }

  const reservation = await prisma.reservation.create({
    data: {
      name: data.name,
      phone: data.phone,
      email: data.email,
      date: data.date,
      time: data.time,
      guests: data.guests,
      space: toPrismaSpaceChoice(data.space),
      message: data.message,
    },
  });

  if (typeof data.remindEmail2h === "boolean") {
    await setReservationReminderOptIn(reservation.id, data.remindEmail2h);
  }

  await saveReservationPolicyMeta(reservation.id, {
    depositAmountFcfa,
    depositPaymentMethod: data.depositPaymentMethod ?? "À régler sur confirmation",
    depositProofUrl: data.depositProofUrl || undefined,
    iwopayOrderNumber: data.iwopayOrderNumber || undefined,
    conditionsAcceptedAt,
    policyVersion: RESERVATION_POLICY_VERSION,
    endTime,
    rescheduleCount: 0,
  });

  const whatsappMsg = `Bonjour ${data.name}, votre réservation à La Cachette du ${data.date} à ${data.time} a bien été enregistrée. Notre équipe vous contactera très prochainement. À bientôt !`;
  const whatsappLink = buildWhatsAppLink(data.phone, whatsappMsg);
  const clientWhatsApp = buildRestaurantWhatsAppLink(
    `Bonjour La Cachette, je confirme ma demande de réservation : ${data.name}, ${data.date} à ${data.time}, ${data.guests} pers., ${spaceLabels[data.space] ?? data.space}.`,
  );

  const notifyTo = process.env.RESERVATION_NOTIFICATION_EMAIL;
  if (notifyTo) {
    const staffEmailHtml = buildNewReservationStaffEmail({
      name: data.name,
      phone: data.phone,
      email: data.email,
      date: data.date,
      time: data.time,
      guests: data.guests,
      space: spaceLabels[data.space] ?? data.space,
      message: data.message,
      whatsappLink,
      adminUrl: process.env.ADMIN_URL ?? "https://resto.chreolempire.com/admin",
    });

    await sendEmail({
      to: [{ email: notifyTo }],
      subject: `Nouvelle réservation — ${data.name} (${data.date} ${data.time})`,
      html: staffEmailHtml,
    }).catch((err) => console.error("[reservations] notification email échouée", err));
  }

  if (data.email) {
    const spaceLabel = spaceLabels[data.space] ?? data.space;
    const clientEmailHtml = buildReservationConfirmationClientEmail({
      name: data.name,
      date: data.date,
      time: data.time,
      guests: data.guests,
      space: spaceLabel,
      message: data.message,
      status: statusLabels['PENDING'],
      whatsappUrl: clientWhatsApp,
    });

    const policyPdfBase64 = generateReservationPolicyPdfBase64({
      reservationId: reservation.id,
      name: data.name,
      phone: data.phone,
      email: data.email,
      date: data.date,
      time: data.time,
      guests: data.guests,
      spaceLabel,
      depositAmountFcfa,
      depositPaymentMethod: data.depositPaymentMethod ?? "À régler sur confirmation",
      conditionsAcceptedAt,
    });

    await sendEmail({
      to: [{ email: data.email, name: data.name }],
      subject: `Confirmation de votre demande de réservation — La Cachette`,
      html: clientEmailHtml,
      attachments: [
        {
          name: `Charte-Reservation-La-Cachette-${reservation.id.slice(0, 8)}.pdf`,
          content: policyPdfBase64,
        },
      ],
    }).catch((err) => console.error("[reservations] email client échoué", err));
  }

  const safeName = escapeTelegramHtml(data.name);
  const safePhone = escapeTelegramHtml(data.phone);
  const safeEmail = data.email ? escapeTelegramHtml(data.email) : null;
  const safeMessage = data.message ? escapeTelegramHtml(data.message) : null;
  const telegramMsg = [
    `🍽️ <b>Nouvelle Réservation — La Cachette</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Client :</b> ${safeName}`,
    `📞 <b>Tél :</b> ${safePhone}`,
    `📲 <b>WhatsApp :</b> <a href="https://wa.me/${data.phone.replace(/[^\d]/g, '')}">+${data.phone.replace(/[^\d]/g, '')}</a>`,
    safeEmail ? `📧 <b>Email :</b> ${safeEmail}` : null,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📅 <b>Date :</b> ${data.date}`,
    `⏰ <b>Heure :</b> ${data.time}${endTime ? ` → ${endTime}` : ""} (4h)`,
    `👥 <b>Convives :</b> ${data.guests}`,
    `📍 <b>Espace :</b> ${spaceLabels[data.space] ?? data.space}`,
    `💳 <b>Acompte :</b> ${depositAmountFcfa.toLocaleString("fr-FR")} FCFA (${escapeTelegramHtml(data.depositPaymentMethod ?? "À régler sur confirmation")})`,
    `✅ <b>Charte acceptée</b> (${RESERVATION_POLICY_VERSION})`,
    `━━━━━━━━━━━━━━━━━━━━`,
    safeMessage ? `💬 <b>Message :</b> <i>${safeMessage}</i>` : null,
    data.message ? `━━━━━━━━━━━━━━━━━━━━` : null,
    `📲 <a href="${whatsappLink}">Contacter sur WhatsApp</a>`,
    `🔧 <a href="${process.env.ADMIN_URL ?? "https://resto.chreolempire.com/admin"}">Gérer dans l'Admin</a>`,
    `🌐 <a href="${SITE_URL}">${SITE_URL.replace(/^https?:\/\//, "")}</a>`,
  ].filter(Boolean).join('\n');

  await sendTelegramMessage(telegramMsg, 'HTML')
    .catch((err) => console.error("[reservations] notification telegram échouée", err));


  return NextResponse.json({ id: reservation.id, clientWhatsApp }, { status: 201 });
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const statusParam = request.nextUrl.searchParams.get("status");
  const status = reservationStatusValues.includes(statusParam as ReservationStatus)
    ? (statusParam as ReservationStatus)
    : undefined;

  const [reservations, policies] = await Promise.all([
    prisma.reservation.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
    }),
    getReservationPolicies(),
  ]);

  return NextResponse.json({
    reservations: reservations.map((r) => {
      const spaceKey = fromPrismaSpaceChoice(r.space);
      const policy = policies[r.id];
      return {
        ...r,
        space: spaceKey,
        policy: policy ?? {
          depositAmountFcfa: getSpaceDeposit(spaceKey),
          endTime: computeEndTime(r.time),
          rescheduleCount: 0,
        },
      };
    }),
  });
}
