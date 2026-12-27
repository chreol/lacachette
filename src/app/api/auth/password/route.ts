import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { escapeHtml, sendEmail } from "@/lib/email";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegram";
import { getCrmData } from "@/lib/crm-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

function generateOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

const forgotRequestSchema = z.object({
  action: z.literal("forgot_request"),
  email: z.string().trim().email("Email invalide"),
  otpChannel: z.enum(["email", "telegram"]).optional(),
  telegramChatId: z.string().trim().optional(),
});

const forgotResetSchema = z.object({
  action: z.literal("forgot_reset"),
  email: z.string().trim().email("Email invalide"),
  code: z.string().trim().length(6, "Code à 6 chiffres requis"),
  newPassword: z.string().min(8, "8 caractères minimum"),
});

const changePasswordSchema = z.object({
  action: z.literal("change"),
  email: z.string().trim().email("Email invalide"),
  currentPassword: z.string().min(1, "Mot de passe actuel requis"),
  newPassword: z.string().min(8, "8 caractères minimum"),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const ipRl = checkRateLimit(`auth_pw_ip:${ip}`, 8, 15 * 60 * 1000);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: "Trop de tentatives. Veuillez patienter 15 minutes." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const action = (body as { action?: string })?.action;

  if (action === "forgot_request") {
    const parsed = forgotRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Email invalide" },
        { status: 400 },
      );
    }

    const userEmail = parsed.data.email.toLowerCase();
    const resetRl = checkRateLimit(`auth_pw_reset:${userEmail}`, 5, 15 * 60 * 1000);
    if (!resetRl.allowed) {
      await prisma.staffUser
        .updateMany({
          where: { email: userEmail },
          data: { otpCode: null, otpExpiresAt: null },
        })
        .catch(() => {});
      return NextResponse.json(
        { error: "Trop de tentatives de réinitialisation. Code invalidé, patientez 15 minutes." },
        { status: 429 },
      );
    }

    const user = await prisma.staffUser.findUnique({
      where: { email: userEmail },
    });
    if (!user) {
      // Réponse générique pour ne pas exposer l'existence des comptes
      return NextResponse.json({
        ok: true,
        message: "Si ce compte existe, un code de réinitialisation a été envoyé.",
      });
    }

    const otp = generateOtp();
    const otpHash = await hashPassword(otp);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.staffUser.update({
      where: { id: user.id },
      data: { otpCode: otpHash, otpExpiresAt },
    });

    const isAdmin = user.role === "ADMIN";
    const crm = await getCrmData();
    const pref = crm.staffAuthPrefs[user.email];
    const channel = isAdmin ? "both" : (parsed.data.otpChannel ?? pref?.channel ?? "email");
    // Sécurité : ne jamais envoyer un code de réinitialisation vers un chatId fourni par un appelant non authentifié
    const chatId = pref?.telegramChatId || undefined;

    const emailHtml = `
      <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:32px;border-radius:12px;">
        <h2 style="color:#C59A4A;margin-top:0;">Réinitialisation du mot de passe</h2>
        <p>Bonjour <strong>${escapeHtml(user.name)}</strong>,</p>
        <p>Voici votre code de réinitialisation (valable 10 minutes) :</p>
        <p style="font-family:monospace;font-size:32px;letter-spacing:8px;color:#C59A4A;font-weight:bold;">${otp}</p>
      </div>
    `;
    const tgText =
      `🔑 <b>Réinitialisation mot de passe (${user.role})</b>\n\n` +
      `Bonjour <b>${escapeTelegramHtml(user.name)}</b>,\n` +
      `Code : <code>${escapeTelegramHtml(otp)}</code>\nValable 10 minutes.`;

    if (channel === "both") {
      await Promise.allSettled([
        sendEmail({
          to: [{ email: user.email, name: user.name }],
          subject: `🔑 Code de réinitialisation : ${otp}`,
          html: emailHtml,
        }),
        sendTelegramMessage(tgText, "HTML"),
      ]);
    } else if (channel === "telegram") {
      await sendTelegramMessage(tgText, "HTML", chatId).catch(() => {});
    } else {
      await sendEmail({
        to: [{ email: user.email, name: user.name }],
        subject: `🔑 Code de réinitialisation : ${otp}`,
        html: emailHtml,
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      channel,
      message:
        channel === "both"
          ? "Code de réinitialisation envoyé par Email ET Telegram."
          : `Code de réinitialisation envoyé par ${channel === "telegram" ? "Telegram" : "Email"}.`,
    });
  }

  if (action === "forgot_reset") {
    const parsed = forgotResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }

    const userEmail = parsed.data.email.toLowerCase();
    const resetRl = checkRateLimit(`auth_pw_reset:${userEmail}`, 5, 15 * 60 * 1000);
    if (!resetRl.allowed) {
      await prisma.staffUser
        .updateMany({
          where: { email: userEmail },
          data: { otpCode: null, otpExpiresAt: null },
        })
        .catch(() => {});
      return NextResponse.json(
        { error: "Trop de tentatives de réinitialisation. Code invalidé, patientez 15 minutes." },
        { status: 429 },
      );
    }

    const user = await prisma.staffUser.findUnique({
      where: { email: userEmail },
    });
    if (!user || !user.otpCode || !user.otpExpiresAt) {
      return NextResponse.json({ error: "Code expiré ou invalide" }, { status: 401 });
    }
    if (new Date() > user.otpExpiresAt) {
      await prisma.staffUser.update({
        where: { id: user.id },
        data: { otpCode: null, otpExpiresAt: null },
      });
      return NextResponse.json({ error: "Code expiré. Recommencez la demande." }, { status: 401 });
    }

    const valid = await verifyPassword(parsed.data.code, user.otpCode);
    if (!valid) {
      return NextResponse.json({ error: "Code incorrect" }, { status: 401 });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.staffUser.update({
      where: { id: user.id },
      data: { passwordHash, otpCode: null, otpExpiresAt: null },
    });

    return NextResponse.json({ ok: true, message: "Mot de passe réinitialisé avec succès !" });
  }

  if (action === "change") {
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides" },
        { status: 400 },
      );
    }

    const userEmail = parsed.data.email.toLowerCase();
    const resetRl = checkRateLimit(`auth_pw_reset:${userEmail}`, 5, 15 * 60 * 1000);
    if (!resetRl.allowed) {
      await prisma.staffUser
        .updateMany({
          where: { email: userEmail },
          data: { otpCode: null, otpExpiresAt: null },
        })
        .catch(() => {});
      return NextResponse.json(
        { error: "Trop de tentatives de réinitialisation. Code invalidé, patientez 15 minutes." },
        { status: 429 },
      );
    }

    const user = await prisma.staffUser.findUnique({
      where: { email: userEmail },
    });
    if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
      return NextResponse.json({ error: "Identifiants actuels incorrects" }, { status: 401 });
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.staffUser.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return NextResponse.json({ ok: true, message: "Mot de passe modifié avec succès !" });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
