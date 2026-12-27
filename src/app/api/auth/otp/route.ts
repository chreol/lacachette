import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSessionToken, verifyPassword } from "@/lib/auth";
import { setSessionCookie } from "@/lib/session";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegram";
import { notifyLoginAudit } from "@/lib/login-audit";

const otpSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(150),
  code: z.string().trim().regex(/^\d{6}$/, "Code à 6 chiffres requis"),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const ipRl = checkRateLimit(`auth_otp_ip:${ip}`, 10, 10 * 60 * 1000);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: "Trop de tentatives OTP. Veuillez patienter 10 minutes." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const parsed = otpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Code invalide" }, { status: 400 });
  }

  const { email, code } = parsed.data;

  // Anti-bruteforce OTP par compte : max 5 tentatives en 10 min, sinon invalidation immédiate du code
  const otpRl = checkRateLimit(`auth_otp_email:${email}`, 5, 10 * 60 * 1000);
  if (!otpRl.allowed) {
    await prisma.staffUser
      .updateMany({
        where: { email },
        data: { otpCode: null, otpExpiresAt: null },
      })
      .catch(() => {});
    await sendTelegramMessage(
      `🚨 <b>Alerte sécurité — Brute-force OTP bloqué</b>\n` +
        `Compte : <code>${escapeTelegramHtml(email)}</code>\n` +
        `IP : <code>${escapeTelegramHtml(ip)}</code>\n` +
        `Code OTP invalidé automatiquement.`,
      "HTML",
    ).catch(() => {});
    return NextResponse.json(
      { error: "Trop de codes incorrects. Le code a été invalidé, reconnectez-vous." },
      { status: 429 },
    );
  }

  const user = await prisma.staffUser.findUnique({ where: { email } });
  if (!user || !user.otpCode || !user.otpExpiresAt) {
    return NextResponse.json({ error: "Code expiré ou invalide" }, { status: 401 });
  }

  if (new Date() > user.otpExpiresAt) {
    await prisma.staffUser.update({
      where: { id: user.id },
      data: { otpCode: null, otpExpiresAt: null },
    });
    return NextResponse.json({ error: "Code expiré. Veuillez recommencer la connexion." }, { status: 401 });
  }

  const isValid = await verifyPassword(code, user.otpCode);
  if (!isValid) {
    await notifyLoginAudit({
      event: "otp_failed",
      headers: request.headers,
      email: user.email,
      name: user.name,
      role: user.role,
      reason: "Code OTP incorrect",
    });
    return NextResponse.json({ error: "Code incorrect" }, { status: 401 });
  }

  // Usage unique (anti-rejeu)
  await prisma.staffUser.update({
    where: { id: user.id },
    data: { otpCode: null, otpExpiresAt: null },
  });

  const token = await createSessionToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });
  await setSessionCookie(token);

  await notifyLoginAudit({
    event: "login_success",
    headers: request.headers,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return NextResponse.json({ name: user.name, role: user.role });
}
