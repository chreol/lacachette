import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { escapeHtml, sendEmail } from "@/lib/email";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegram";
import { getCrmData, saveCrmData } from "@/lib/crm-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { notifyLoginAudit } from "@/lib/login-audit";
import type { OtpChannel } from "@/lib/crm-types";

function generateOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const ipRl = checkRateLimit(`auth_login_ip:${ip}`, 8, 15 * 60 * 1000);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: `Trop de tentatives de connexion depuis cette IP. Réessayez dans ${Math.ceil(ipRl.retryAfterSeconds / 60)} min.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const raw = (body ?? {}) as Record<string, unknown>;
  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  const requestedChannel: OtpChannel | undefined =
    raw.otpChannel === "telegram" || raw.otpChannel === "email" ? raw.otpChannel : undefined;
  const requestedChatId =
    typeof raw.telegramChatId === "string" ? raw.telegramChatId.trim() : undefined;

  if (!email || !password || email.length > 150 || password.length > 200) {
    return NextResponse.json({ error: "Email et mot de passe requis" }, { status: 400 });
  }

  // Blocage anti-bruteforce ciblé par compte (même si l'attaquant change d'IP)
  const accountRl = checkRateLimit(`auth_login_email:${email}`, 5, 15 * 60 * 1000);
  if (!accountRl.allowed) {
    await sendTelegramMessage(
      `🚨 <b>Alerte sécurité — Brute-force détecté</b>\n` +
        `Compte ciblé : <code>${escapeTelegramHtml(email)}</code>\n` +
        `IP : <code>${escapeTelegramHtml(ip)}</code>\n` +
        `Blocage temporaire : 15 minutes.`,
      "HTML",
    ).catch(() => {});
    return NextResponse.json(
      { error: "Compte temporairement bloqué suite à trop de tentatives. Réessayez dans 15 minutes." },
      { status: 429 },
    );
  }

  const user = await prisma.staffUser.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    await notifyLoginAudit({
      event: "login_failed",
      headers: request.headers,
      email,
      reason: !user ? "Compte inexistant" : "Mot de passe incorrect",
    });
    return NextResponse.json({ error: "Identifiants incorrects" }, { status: 401 });
  }

  const crm = await getCrmData();
  const existingPref = crm.staffAuthPrefs[user.email];
  const isAdmin = user.role === "ADMIN";
  const channel: OtpChannel = isAdmin
    ? "email"
    : (requestedChannel ?? existingPref?.channel ?? "email");
  const telegramChatId = requestedChatId || existingPref?.telegramChatId || "";

  if (!isAdmin && (requestedChannel || requestedChatId)) {
    await saveCrmData({
      ...crm,
      staffAuthPrefs: {
        ...crm.staffAuthPrefs,
        [user.email]: { channel, telegramChatId: telegramChatId || undefined },
      },
    }).catch(() => {});
  }

  const otp = generateOtp();
  const otpHash = await hashPassword(otp);
  const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await prisma.staffUser.update({
    where: { id: user.id },
    data: { otpCode: otpHash, otpExpiresAt },
  });

  const emailHtml = `
    <!DOCTYPE html><html lang="fr"><body style="margin:0;padding:40px 20px;background:#171310;font-family:sans-serif;color:#E8D8B8;">
    <div style="max-width:480px;margin:0 auto;background:#1a1614;border-top:4px solid #C59A4A;border-radius:8px;overflow:hidden;">
      <div style="padding:32px 30px;text-align:center;background:#130f0d;">
        <h1 style="margin:0;font-family:Georgia,serif;color:#C59A4A;font-size:24px;letter-spacing:3px;">LA CACHETTE</h1>
        <p style="margin:6px 0 0;color:#E8D8B8;font-size:13px;font-style:italic;">${isAdmin ? "Accès Administrateur" : "Accès Staff"}</p>
      </div>
      <div style="padding:36px 30px;text-align:center;">
        <p style="margin:0 0 8px;color:#E8D8B8;font-size:16px;">Bonjour <strong>${escapeHtml(user.name)}</strong>,</p>
        <p style="margin:0 0 28px;color:#b0a090;font-size:14px;">Voici votre code de connexion à usage unique :</p>
        <div style="display:inline-block;background:#4A2C20;border:2px solid #C59A4A;border-radius:12px;padding:18px 36px;margin:0 auto;">
          <span style="font-family:monospace;font-size:36px;font-weight:bold;color:#C59A4A;letter-spacing:10px;">${otp}</span>
        </div>
        <p style="margin:24px 0 0;color:#b0a090;font-size:13px;">Ce code expire dans <strong style="color:#E8D8B8;">5 minutes</strong>.</p>
      </div>
      <div style="padding:16px 30px;background:#130f0d;text-align:center;border-top:1px solid #4A2C20;">
        <p style="margin:0;color:#E8D8B8;font-size:11px;opacity:0.4;">La Cachette Resto · Ékié, Yaoundé</p>
      </div>
    </div>
    </body></html>
  `;

  const telegramText =
    `🔐 <b>Code de connexion ${isAdmin ? "ADMIN" : "STAFF"}</b>\n\n` +
    `Bonjour <b>${escapeTelegramHtml(user.name)}</b>,\n\n` +
    `Votre code OTP : <code>${escapeTelegramHtml(otp)}</code>\n\n` +
    `Expire dans 5 minutes.`;

  if (isAdmin) {
    // ADMIN : envoi simultané sur Email ET Telegram directement
    const [mailRes, tgRes] = await Promise.allSettled([
      sendEmail({
        to: [{ email: user.email, name: user.name }],
        subject: `🔐 Code de connexion Admin : ${otp}`,
        html: emailHtml,
      }),
      sendTelegramMessage(telegramText, "HTML"),
    ]);

    const sentEmail = mailRes.status === "fulfilled" && mailRes.value.ok;
    const sentTelegram = tgRes.status === "fulfilled" && tgRes.value.ok;

    if (!sentEmail && !sentTelegram) {
      const emailErr = mailRes.status === "fulfilled" ? mailRes.value.error : "Erreur email";
      const tgErr = tgRes.status === "fulfilled" ? tgRes.value.error : "Erreur Telegram";
      return NextResponse.json(
        {
          error: `Impossible d'envoyer le code OTP (${[emailErr, tgErr].filter(Boolean).join(" / ")}).`,
        },
        { status: 502 },
      );
    }

    await notifyLoginAudit({
      event: "login_otp_sent",
      headers: request.headers,
      email: user.email,
      name: user.name,
      role: "ADMIN",
      channel: [sentEmail ? "email" : null, sentTelegram ? "telegram" : null].filter(Boolean).join(" + "),
    });

    return NextResponse.json({
      step: "otp",
      email: user.email,
      role: "ADMIN",
      channel: sentEmail && sentTelegram ? "both" : sentEmail ? "email" : "telegram",
      sentEmail,
      sentTelegram,
    });
  }

  // STAFF : envoi uniquement sur le canal choisi (Email OU Telegram)
  const delivery =
    channel === "email"
      ? await sendEmail({
          to: [{ email: user.email, name: user.name }],
          subject: `🔐 Code de connexion Staff : ${otp}`,
          html: emailHtml,
        }).catch((err) => ({ ok: false, error: err instanceof Error ? err.message : "Erreur email" }))
      : await sendTelegramMessage(telegramText, "HTML", telegramChatId || undefined).catch((err) => ({
          ok: false,
          error: err instanceof Error ? err.message : "Erreur Telegram",
        }));

  if (!delivery.ok) {
    return NextResponse.json(
      { error: `Impossible d'envoyer le code OTP par ${channel} (${delivery.error ?? "erreur inconnue"}).` },
      { status: 502 },
    );
  }

  await notifyLoginAudit({
    event: "login_otp_sent",
    headers: request.headers,
    email: user.email,
    name: user.name,
    role: "STAFF",
    channel,
  });

  return NextResponse.json({
    step: "otp",
    email: user.email,
    role: "STAFF",
    channel,
  });
}
