import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { hashPassword } from "@/lib/auth";
import { createStaffSchema } from "@/lib/validation";
import { escapeHtml, sendEmail } from "@/lib/email";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const users = await prisma.staffUser.findMany({
    select: { id: true, email: true, name: true, role: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Données invalides", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { email, password, name, role } = parsed.data;

  const existing = await prisma.staffUser.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "Cet email est déjà utilisé" }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.staffUser.create({
    data: { email, passwordHash, name, role },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });

  return NextResponse.json({ user }, { status: 201 });
}

const patchStaffSchema = z.object({
  id: z.string().trim().min(1),
  action: z.enum(["update", "reset_password"]).optional().default("update"),
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional(),
  role: z.enum(["ADMIN", "STAFF"]).optional(),
  newPassword: z.string().min(8, "8 caractères minimum").max(100).optional(),
});

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 });
  }

  const parsed = patchStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Données invalides" },
      { status: 400 },
    );
  }

  const { id, action, name, email, role, newPassword } = parsed.data;
  const existing = await prisma.staffUser.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
  }

  if (action === "reset_password") {
    const tempPassword = `LC${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const passwordHash = await hashPassword(tempPassword);
    await prisma.staffUser.update({
      where: { id },
      data: { passwordHash },
    });

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://resto.chreolempire.com";
    await sendEmail({
      to: [{ email: existing.email, name: existing.name }],
      subject: "🔑 Réinitialisation / rappel de votre accès — La Cachette Admin",
      html: `
        <div style="font-family:sans-serif;background:#171310;color:#E8D8B8;padding:28px;border-radius:12px;max-width:520px;margin:0 auto;">
          <h2 style="color:#C59A4A;margin-top:0;">Accès Staff / Admin — LA CACHETTE</h2>
          <p>Bonjour <strong>${escapeHtml(existing.name)}</strong>,</p>
          <p>Un administrateur a réinitialisé votre mot de passe. Voici votre accès temporaire :</p>
          <div style="background:#0F0D0A;border:1px solid #C59A4A;border-radius:10px;padding:16px;text-align:center;font-size:20px;font-weight:bold;letter-spacing:2px;color:#C59A4A;margin:16px 0;">
            ${escapeHtml(tempPassword)}
          </div>
          <p style="font-size:13px;">Email : <strong>${escapeHtml(existing.email)}</strong></p>
          <p style="margin-top:18px;">
            <a href="${siteUrl}/admin/login" style="background:#C59A4A;color:#171310;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">
              Se connecter au panneau
            </a>
          </p>
        </div>
      `,
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      tempPassword,
      email: existing.email,
      name: existing.name,
      message: `Mot de passe réinitialisé et envoyé à ${existing.email}.`,
    });
  }

  if (email && email.toLowerCase() !== existing.email.toLowerCase()) {
    const clash = await prisma.staffUser.findUnique({ where: { email: email.toLowerCase() } });
    if (clash && clash.id !== id) {
      return NextResponse.json({ error: "Cet email est déjà utilisé" }, { status: 409 });
    }
  }

  const nextData: {
    name?: string;
    email?: string;
    role?: "ADMIN" | "STAFF";
    passwordHash?: string;
  } = {};
  if (name) nextData.name = name;
  if (email) nextData.email = email.toLowerCase();
  if (role) nextData.role = role;
  if (newPassword) nextData.passwordHash = await hashPassword(newPassword);

  const user = await prisma.staffUser.update({
    where: { id },
    data: nextData,
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });

  return NextResponse.json({ user, message: "Compte mis à jour avec succès." });
}

export async function DELETE(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID manquant" }, { status: 400 });
  }

  if (session.sub === id) {
    return NextResponse.json(
      { error: "Impossible de supprimer votre propre compte administrateur actif." },
      { status: 400 },
    );
  }

  try {
    await prisma.staffUser.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
  }
}
