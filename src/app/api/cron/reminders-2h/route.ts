import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { escapeHtml, sendEmail } from "@/lib/email";
import { fromPrismaSpaceChoice, spaceLabels } from "@/lib/reservation-mapping";
import {
  getReminderPrefs,
  getReservationPolicies,
  markReservationReminderSent,
} from "@/lib/reservation-reminders";
import { computeEndTime, getSpaceDeposit } from "@/lib/reservation-policy";
import { SITE_URL } from "@/lib/site";

function parseYaoundeDateTimeMs(dateYmd: string, timeHm: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) return null;
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(timeHm)) return null;
  const [hh, mm] = timeHm.split(":").map((v) => v.padStart(2, "0"));
  // Yaoundé = Africa/Douala (UTC+1, sans heure d'été)
  const iso = `${dateYmd}T${hh}:${mm}:00+01:00`;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? null : ts;
}

export async function GET(request: NextRequest) {
  const auth = request.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const nowMs = Date.now();
  const todayUtc = new Date(nowMs);
  const tomorrowUtc = new Date(nowMs + 24 * 60 * 60 * 1000);
  const dateCandidates = [
    todayUtc.toISOString().slice(0, 10),
    tomorrowUtc.toISOString().slice(0, 10),
  ];

  const [reservations, prefs, policies] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        date: { in: dateCandidates },
        status: { in: ["PENDING", "CONFIRMED"] },
        email: { not: null },
      },
    }),
    getReminderPrefs(),
    getReservationPolicies(),
  ]);

  let sent = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const r of reservations) {
    if (!r.email) {
      skipped++;
      continue;
    }

    const pref = prefs[r.id];
    // Respecte le choix client : si optIn === false explicitement ou déjà envoyé, on ignore
    if (pref?.optIn === false || pref?.sentAt) {
      skipped++;
      continue;
    }

    const resMs = parseYaoundeDateTimeMs(r.date, r.time);
    if (!resMs) {
      skipped++;
      continue;
    }

    const diffMinutes = (resMs - nowMs) / 60_000;
    // Fenêtre d'envoi : entre 90 et 150 minutes avant le rendez-vous (≈ 2h avant)
    if (diffMinutes < 90 || diffMinutes > 150) {
      skipped++;
      continue;
    }

    const spaceKey = fromPrismaSpaceChoice(r.space);
    const spaceLabel = spaceLabels[spaceKey] ?? spaceKey;
    const depositAmount = policies[r.id]?.depositAmountFcfa ?? getSpaceDeposit(spaceKey);
    const endTime = computeEndTime(r.time);
    const trackingUrl = `${SITE_URL}/reservation/${r.id}`;

    const html = `
      <!DOCTYPE html><html lang="fr"><body style="margin:0;padding:32px 16px;background:#171310;font-family:sans-serif;color:#E8D8B8;">
      <div style="max-width:520px;margin:0 auto;background:#1a1614;border-top:4px solid #C59A4A;border-radius:12px;overflow:hidden;">
        <div style="padding:24px;text-align:center;background:#130f0d;">
          <h1 style="margin:0;font-family:Georgia,serif;color:#C59A4A;font-size:24px;letter-spacing:2px;">LA CACHETTE</h1>
          <p style="margin:6px 0 0;color:#E8D8B8;font-size:13px;">Rappel de votre réservation dans ~2 heures</p>
        </div>
        <div style="padding:28px 24px;">
          <p style="margin:0 0 12px;">Bonjour <strong>${escapeHtml(r.name)}</strong>,</p>
          <p style="margin:0 0 16px;color:#d6c8ad;">Nous sommes ravis de vous accueillir très bientôt à <strong>La Cachette (Ékié, Yaoundé)</strong> :</p>
          <div style="background:#0F0D0A;border:1px solid #4A2C20;border-radius:10px;padding:16px;font-size:14px;line-height:1.7;">
            <div>📅 <strong>Date :</strong> ${escapeHtml(r.date)}</div>
            <div>⏰ <strong>Horaire :</strong> ${escapeHtml(r.time)}${endTime ? ` → ${escapeHtml(endTime)}` : ""} (durée 4h)</div>
            <div>👥 <strong>Convives :</strong> ${r.guests} personne(s)</div>
            <div>📍 <strong>Espace :</strong> ${escapeHtml(spaceLabel)}</div>
            <div>💳 <strong>Acompte :</strong> ${depositAmount.toLocaleString("fr-FR")} FCFA (non remboursable)</div>
          </div>
          <div style="margin:14px 0 0;background:#241c14;border:1px solid #C59A4A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.6;color:#E8D8B8;">
            <strong style="color:#C59A4A;">Rappel express des règles :</strong><br/>
            • Tolérance d'arrivée : <strong>+30 min max</strong> (100 % conservé).<br/>
            • Retard +31 à +60 min : <strong>50 % sur place uniquement</strong>. Au-delà de +60 min : acompte réinitialisé.<br/>
            • Durée incluse : <strong>4h</strong> (extensible sous condition de consommation).
          </div>
          <p style="margin:20px 0 0;text-align:center;">
            <a href="${trackingUrl}" style="display:inline-block;background:#C59A4A;color:#171310;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;">
              Voir ma réservation
            </a>
          </p>
        </div>
        <div style="padding:14px;background:#130f0d;text-align:center;font-size:11px;color:#E8D8B8;opacity:0.5;">
          La Cachette · L'ambiance se cache ici.
        </div>
      </div>
      </body></html>
    `;

    try {
      await sendEmail({
        to: [{ email: r.email, name: r.name }],
        subject: `⏰ Rappel : votre réservation à La Cachette dans 2h (${r.time})`,
        html,
      });
      await markReservationReminderSent(r.id);
      sent++;
    } catch (err) {
      errors.push(`${r.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return NextResponse.json({
    checked: reservations.length,
    sent,
    skipped,
    errors: errors.length ? errors : undefined,
  });
}
