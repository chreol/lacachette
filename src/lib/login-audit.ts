import { escapeHtml, sendEmail } from "@/lib/email";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegram";
import { getClientIp } from "@/lib/rate-limit";
import { formatDoualaDateTime } from "@/lib/timezone";

export type LoginAuditEvent =
  | "login_failed"
  | "login_otp_sent"
  | "login_success"
  | "otp_failed";

interface LoginAuditInput {
  event: LoginAuditEvent;
  headers: Headers;
  email: string;
  name?: string;
  role?: string;
  channel?: string;
  reason?: string;
}

const EVENT_LABELS: Record<LoginAuditEvent, { emoji: string; title: string; color: string }> = {
  login_success: { emoji: "✅", title: "Connexion réussie (Admin/Staff)", color: "#2e7d32" },
  login_otp_sent: { emoji: "🔐", title: "Tentative validée — OTP envoyé", color: "#a77b43" },
  login_failed: { emoji: "⚠️", title: "Échec de connexion (mot de passe)", color: "#c53030" },
  otp_failed: { emoji: "🚨", title: "Échec de vérification OTP", color: "#c53030" },
};

/**
 * Collecte l'adresse IP, le User-Agent et l'horodatage Africa/Douala
 * puis notifie l'administrateur par Email ET Telegram simultanément.
 */
export async function notifyLoginAudit(input: LoginAuditInput): Promise<void> {
  const ip = getClientIp(input.headers);
  const ua = (input.headers.get("user-agent") ?? "Inconnu").slice(0, 180);
  const country = input.headers.get("x-vercel-ip-country") ?? "";
  const city = input.headers.get("x-vercel-ip-city") ?? "";
  const location = [city ? decodeURIComponent(city) : "", country].filter(Boolean).join(", ");
  const when = formatDoualaDateTime(new Date());
  const meta = EVENT_LABELS[input.event];

  const telegramLines = [
    `${meta.emoji} <b>${meta.title}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Compte :</b> <code>${escapeTelegramHtml(input.email)}</code>${input.name ? ` (${escapeTelegramHtml(input.name)})` : ""}`,
    input.role ? `🛡️ <b>Rôle :</b> ${escapeTelegramHtml(input.role)}` : null,
    input.channel ? `📨 <b>Canal OTP :</b> ${escapeTelegramHtml(input.channel)}` : null,
    input.reason ? `ℹ️ <b>Détail :</b> ${escapeTelegramHtml(input.reason)}` : null,
    `🌐 <b>IP :</b> <code>${escapeTelegramHtml(ip)}</code>`,
    location ? `📍 <b>Lieu (approx.) :</b> ${escapeTelegramHtml(location)}` : null,
    `🕒 <b>Heure (Douala) :</b> ${escapeTelegramHtml(when)}`,
    `📱 <b>Appareil :</b> <code>${escapeTelegramHtml(ua)}</code>`,
  ].filter(Boolean);

  const adminEmail =
    process.env.RESERVATION_NOTIFICATION_EMAIL?.trim() ||
    process.env.ADMIN_EMAIL?.trim() ||
    "";

  const emailHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#171310;color:#E8D8B8;padding:24px;border-radius:12px;max-width:560px;margin:0 auto;">
      <div style="display:inline-block;background:${meta.color};color:#fff;font-size:11px;font-weight:bold;padding:4px 10px;border-radius:999px;margin-bottom:12px;">
        ${escapeHtml(meta.title)}
      </div>
      <table width="100%" cellspacing="0" cellpadding="6" style="font-size:13px;border-collapse:collapse;">
        <tr><td style="color:#C59A4A;width:36%;"><strong>Compte</strong></td><td>${escapeHtml(input.email)}${input.name ? ` (${escapeHtml(input.name)})` : ""}</td></tr>
        ${input.role ? `<tr><td style="color:#C59A4A;"><strong>Rôle</strong></td><td>${escapeHtml(input.role)}</td></tr>` : ""}
        ${input.channel ? `<tr><td style="color:#C59A4A;"><strong>Canal OTP</strong></td><td>${escapeHtml(input.channel)}</td></tr>` : ""}
        ${input.reason ? `<tr><td style="color:#C59A4A;"><strong>Détail</strong></td><td>${escapeHtml(input.reason)}</td></tr>` : ""}
        <tr><td style="color:#C59A4A;"><strong>Adresse IP</strong></td><td><code>${escapeHtml(ip)}</code></td></tr>
        ${location ? `<tr><td style="color:#C59A4A;"><strong>Localisation</strong></td><td>${escapeHtml(location)}</td></tr>` : ""}
        <tr><td style="color:#C59A4A;"><strong>Heure (Douala)</strong></td><td>${escapeHtml(when)}</td></tr>
        <tr><td style="color:#C59A4A;"><strong>Appareil / UA</strong></td><td style="font-size:11px;word-break:break-word;">${escapeHtml(ua)}</td></tr>
      </table>
    </div>
  `;

  const tasks: Promise<unknown>[] = [sendTelegramMessage(telegramLines.join("\n"), "HTML")];
  if (adminEmail) {
    tasks.push(
      sendEmail({
        to: [{ email: adminEmail, name: "Sécurité La Cachette" }],
        subject: `${meta.emoji} ${meta.title} — ${input.email} (${ip})`,
        html: emailHtml,
      }),
    );
  }

  await Promise.allSettled(tasks);
}
