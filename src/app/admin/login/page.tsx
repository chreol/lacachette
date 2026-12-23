"use client";

import { useState, FormEvent, useRef } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, ShieldCheck, Send, Shield, Users, KeyRound, CheckCircle2 } from "lucide-react";
import Image from "next/image";
import PasswordInput from "@/components/ui/PasswordInput";

type AuthMode = "login" | "otp" | "forgot_request" | "forgot_reset" | "change_password";
type PortalRole = "ADMIN" | "STAFF";

export default function AdminLoginPage() {
  const router = useRouter();

  const [portalRole, setPortalRole] = useState<PortalRole>("ADMIN");
  const [mode, setMode] = useState<AuthMode>("login");

  // Credentials
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpChannel, setOtpChannel] = useState<"email" | "telegram">("email");
  const [telegramChatId, setTelegramChatId] = useState("");

  // OTP verification
  const [otpEmail, setOtpEmail] = useState("");
  const [otpDeliveryInfo, setOtpDeliveryInfo] = useState("Email et Telegram");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Password forgot / change
  const [resetCode, setResetCode] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // ── Step 1: Login credentials ───────────────────────────────────────────────
  const handleCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          otpChannel: portalRole === "STAFF" ? otpChannel : undefined,
          telegramChatId:
            portalRole === "STAFF" && otpChannel === "telegram" ? telegramChatId : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        email?: string;
        role?: PortalRole;
        channel?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Identifiants incorrects");
        return;
      }
      setOtpEmail(data.email ?? email);
      if (data.channel === "both" || data.role === "ADMIN") {
        setOtpDeliveryInfo("votre Email ET votre Telegram");
      } else if (data.channel === "telegram") {
        setOtpDeliveryInfo("votre Telegram");
      } else {
        setOtpDeliveryInfo("votre Email");
      }
      setMode("otp");
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch {
      setError("Erreur réseau, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: OTP validation ──────────────────────────────────────────────────
  const handleOtp = async (e: FormEvent) => {
    e.preventDefault();
    const code = otp.join("");
    if (code.length < 6) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: otpEmail, code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Code incorrect");
        setOtp(["", "", "", "", "", ""]);
        setTimeout(() => otpRefs.current[0]?.focus(), 100);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Erreur réseau, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  // ── Forgot password: request OTP ────────────────────────────────────────────
  const handleForgotRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "forgot_request",
          email,
          otpChannel: portalRole === "STAFF" ? otpChannel : undefined,
          telegramChatId:
            portalRole === "STAFF" && otpChannel === "telegram" ? telegramChatId : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Impossible d'envoyer le code");
        return;
      }
      setNotice(data.message ?? "Code envoyé !");
      setMode("forgot_reset");
    } catch {
      setError("Erreur réseau, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  // ── Forgot password: reset with code ────────────────────────────────────────
  const handleForgotReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword !== confirmPassword) {
      setError("Les nouveaux mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "forgot_reset",
          email,
          code: resetCode,
          newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Code invalide ou expiré");
        return;
      }
      setNotice(data.message ?? "Mot de passe réinitialisé !");
      setResetCode("");
      setNewPassword("");
      setConfirmPassword("");
      setMode("login");
    } catch {
      setError("Erreur réseau, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  // ── Change password ─────────────────────────────────────────────────────────
  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword !== confirmPassword) {
      setError("Les nouveaux mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change",
          email,
          currentPassword,
          newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Impossible de modifier le mot de passe");
        return;
      }
      setNotice(data.message ?? "Mot de passe modifié !");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMode("login");
    } catch {
      setError("Erreur réseau, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  const handleDigit = (i: number, val: string) => {
    const digit = val.replace(/\D/g, "").slice(-1);
    const next = [...otp];
    next[i] = digit;
    setOtp(next);
    if (digit && i < 5) otpRefs.current[i + 1]?.focus();
  };

  const handleDigitKey = (i: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otp[i] && i > 0) {
      otpRefs.current[i - 1]?.focus();
    }
  };

  const inputCls =
    "w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3.5 pl-11 text-[#E8D8B8] text-sm placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] focus:ring-1 focus:ring-[#C59A4A]/30 outline-none transition-all";
  const pwCls =
    "w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl py-3.5 text-[#E8D8B8] text-sm placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] focus:ring-1 focus:ring-[#C59A4A]/30 outline-none transition-all";

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#4A2C20_0%,_transparent_60%)] opacity-20 pointer-events-none" />
      <div className="absolute inset-0 bg-[url('/api/media/logo.webp')] bg-center bg-no-repeat opacity-[0.03] bg-[length:600px] pointer-events-none" />

      <div className="relative w-full max-w-sm">
        <div className="bg-[#1a1614]/95 border border-[#4A2C20]/60 rounded-3xl p-7 sm:p-8 shadow-2xl shadow-black/60 backdrop-blur-sm">
          {/* Header */}
          <div className="text-center mb-6">
            <div className="flex justify-center mb-3">
              <div className="w-16 h-16 rounded-full bg-[#C59A4A]/10 border border-[#C59A4A]/30 flex items-center justify-center">
                {mode === "otp" ? (
                  <ShieldCheck className="w-8 h-8 text-[#C59A4A]" />
                ) : mode === "forgot_request" || mode === "forgot_reset" || mode === "change_password" ? (
                  <KeyRound className="w-8 h-8 text-[#C59A4A]" />
                ) : (
                  <Image
                    src="/api/media/logo.webp"
                    alt="La Cachette"
                    width={44}
                    height={44}
                    className="rounded-full object-cover"
                  />
                )}
              </div>
            </div>
            <h1 className="font-[family-name:var(--font-playfair)] text-3xl text-[#C59A4A] tracking-widest">
              LA CACHETTE
            </h1>
            <p className="text-[#E8D8B8]/40 text-xs uppercase tracking-[0.25em] mt-1">
              {mode === "otp"
                ? "Vérification en 2 étapes"
                : mode === "forgot_request" || mode === "forgot_reset"
                  ? "Mot de passe oublié"
                  : mode === "change_password"
                    ? "Changer de mot de passe"
                    : "Espace Administration & Staff"}
            </p>
          </div>

          {/* 2 accès privilégiés : Administrateur | Membre Staff */}
          {(mode === "login" || mode === "forgot_request") && (
            <div className="grid grid-cols-2 gap-1.5 bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-1 mb-5">
              <button
                type="button"
                onClick={() => {
                  setPortalRole("ADMIN");
                  setError(null);
                }}
                className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  portalRole === "ADMIN"
                    ? "bg-[#C59A4A] text-[#171310]"
                    : "text-[#E8D8B8]/55 hover:text-[#E8D8B8]"
                }`}
              >
                <Shield className="w-3.5 h-3.5" /> Administrateur
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalRole("STAFF");
                  setError(null);
                }}
                className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  portalRole === "STAFF"
                    ? "bg-[#C59A4A] text-[#171310]"
                    : "text-[#E8D8B8]/55 hover:text-[#E8D8B8]"
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Membre Staff
              </button>
            </div>
          )}

          {/* Error / Notice */}
          {error && (
            <div className="flex items-center gap-2 bg-red-950/40 border border-red-800/50 text-red-400 text-xs rounded-xl px-4 py-3 mb-5">
              <span>⚠</span> {error}
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 bg-emerald-950/40 border border-emerald-700/50 text-emerald-300 text-xs rounded-xl px-4 py-3 mb-5">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {notice}
            </div>
          )}

          {/* ── LOGIN ── */}
          {mode === "login" && (
            <form onSubmit={handleCredentials} className="space-y-4">
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#C59A4A]/60" />
                <input
                  type="email"
                  required
                  placeholder="Adresse email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputCls}
                />
              </div>

              <PasswordInput
                required
                placeholder="Mot de passe"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-[#C59A4A]/60" />}
                className={pwCls}
              />

              {portalRole === "ADMIN" ? (
                <p className="text-[11px] text-[#C59A4A]/85 bg-[#0F0D0A] border border-[#C59A4A]/25 rounded-xl px-3 py-2 text-center">
                  🔐 Double OTP Admin envoyé automatiquement sur <strong>Email ET Telegram</strong>.
                </p>
              ) : (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] text-[#E8D8B8]/50">Recevoir le code OTP par :</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOtpChannel("email")}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors ${
                        otpChannel === "email"
                          ? "bg-[#C59A4A] text-[#171310] border-[#C59A4A]"
                          : "bg-[#0F0D0A] text-[#E8D8B8]/60 border-[#4A2C20]/70 hover:text-[#E8D8B8]"
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" /> Email
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpChannel("telegram")}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors ${
                        otpChannel === "telegram"
                          ? "bg-[#C59A4A] text-[#171310] border-[#C59A4A]"
                          : "bg-[#0F0D0A] text-[#E8D8B8]/60 border-[#4A2C20]/70 hover:text-[#E8D8B8]"
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" /> Telegram
                    </button>
                  </div>
                  {otpChannel === "telegram" && (
                    <input
                      type="text"
                      placeholder="Chat ID Telegram personnel (optionnel)"
                      value={telegramChatId}
                      onChange={(e) => setTelegramChatId(e.target.value)}
                      className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-xs text-[#E8D8B8] placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] outline-none"
                    />
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold rounded-xl py-3.5 hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2 text-sm tracking-wide"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-[#171310]/30 border-t-[#171310] rounded-full animate-spin" />
                    Vérification…
                  </>
                ) : (
                  "Continuer"
                )}
              </button>

              <div className="flex items-center justify-between pt-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("forgot_request");
                  }}
                  className="text-[#C59A4A]/80 hover:text-[#C59A4A] hover:underline"
                >
                  Mot de passe oublié ?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("change_password");
                  }}
                  className="text-[#E8D8B8]/50 hover:text-[#E8D8B8] hover:underline"
                >
                  Changer de mot de passe
                </button>
              </div>
            </form>
          )}

          {/* ── OTP ── */}
          {mode === "otp" && (
            <form onSubmit={handleOtp} className="space-y-6">
              <div className="text-center space-y-1">
                <p className="text-[#E8D8B8]/70 text-sm">
                  Un code à 6 chiffres a été envoyé sur
                </p>
                <p className="text-[#C59A4A] font-semibold text-sm">{otpDeliveryInfo}</p>
                <p className="text-[#E8D8B8]/40 text-xs">{otpEmail}</p>
              </div>

              <div className="flex justify-center gap-2">
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      otpRefs.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleDigit(i, e.target.value)}
                    onKeyDown={(e) => handleDigitKey(i, e)}
                    className="w-11 h-14 text-center text-2xl font-bold font-mono bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl text-[#C59A4A] focus:border-[#C59A4A] focus:ring-1 focus:ring-[#C59A4A]/30 outline-none transition-all caret-transparent"
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={loading || otp.join("").length < 6}
                className="w-full bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold rounded-xl py-3.5 hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2 text-sm tracking-wide"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-[#171310]/30 border-t-[#171310] rounded-full animate-spin" />
                    Vérification…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Valider le code
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setOtp(["", "", "", "", "", ""]);
                  setError(null);
                }}
                className="w-full text-center text-xs text-[#E8D8B8]/40 hover:text-[#E8D8B8]/70 transition-colors"
              >
                ← Retour à la connexion
              </button>
            </form>
          )}

          {/* ── FORGOT PASSWORD (STEP 1) ── */}
          {mode === "forgot_request" && (
            <form onSubmit={handleForgotRequest} className="space-y-4">
              <p className="text-xs text-[#E8D8B8]/60 text-center">
                {portalRole === "ADMIN"
                  ? "Un code de réinitialisation sera envoyé par Email ET Telegram."
                  : "Recevez un code de réinitialisation par Email ou Telegram."}
              </p>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#C59A4A]/60" />
                <input
                  type="email"
                  required
                  placeholder="Adresse email du compte"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputCls}
                />
              </div>
              {portalRole === "STAFF" && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpChannel("email")}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border ${
                      otpChannel === "email"
                        ? "bg-[#C59A4A] text-[#171310] border-[#C59A4A]"
                        : "bg-[#0F0D0A] text-[#E8D8B8]/60 border-[#4A2C20]/70"
                    }`}
                  >
                    Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtpChannel("telegram")}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border ${
                      otpChannel === "telegram"
                        ? "bg-[#C59A4A] text-[#171310] border-[#C59A4A]"
                        : "bg-[#0F0D0A] text-[#E8D8B8]/60 border-[#4A2C20]/70"
                    }`}
                  >
                    Telegram
                  </button>
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold rounded-xl py-3 text-sm disabled:opacity-50"
              >
                {loading ? "Envoi…" : "Envoyer le code"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="w-full text-center text-xs text-[#E8D8B8]/40 hover:text-[#E8D8B8]/70"
              >
                ← Retour à la connexion
              </button>
            </form>
          )}

          {/* ── FORGOT PASSWORD (STEP 2) ── */}
          {mode === "forgot_reset" && (
            <form onSubmit={handleForgotReset} className="space-y-3">
              <input
                type="text"
                required
                maxLength={6}
                placeholder="Code à 6 chiffres"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-center font-mono text-lg tracking-[0.4em] text-[#C59A4A] outline-none focus:border-[#C59A4A]"
              />
              <PasswordInput
                required
                minLength={8}
                placeholder="Nouveau mot de passe (8+ car.)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-[#C59A4A]/60" />}
                className={pwCls}
              />
              <PasswordInput
                required
                minLength={8}
                placeholder="Confirmer le mot de passe"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-[#C59A4A]/60" />}
                className={pwCls}
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold rounded-xl py-3 text-sm disabled:opacity-50"
              >
                {loading ? "Validation…" : "Réinitialiser le mot de passe"}
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="w-full text-center text-xs text-[#E8D8B8]/40 hover:text-[#E8D8B8]/70"
              >
                ← Retour à la connexion
              </button>
            </form>
          )}

          {/* ── CHANGE PASSWORD ── */}
          {mode === "change_password" && (
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#C59A4A]/60" />
                <input
                  type="email"
                  required
                  placeholder="Adresse email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputCls}
                />
              </div>
              <PasswordInput
                required
                placeholder="Mot de passe actuel"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-[#C59A4A]/60" />}
                className={pwCls}
              />
              <PasswordInput
                required
                minLength={8}
                placeholder="Nouveau mot de passe (8+ car.)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-[#C59A4A]/60" />}
                className={pwCls}
              />
              <PasswordInput
                required
                minLength={8}
                placeholder="Confirmer le mot de passe"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4 text-[#C59A4A]/60" />}
                className={pwCls}
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold rounded-xl py-3 text-sm disabled:opacity-50"
              >
                {loading ? "Modification…" : "Mettre à jour le mot de passe"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="w-full text-center text-xs text-[#E8D8B8]/40 hover:text-[#E8D8B8]/70"
              >
                ← Retour à la connexion
              </button>
            </form>
          )}

          <p className="text-center text-[#E8D8B8]/20 text-xs mt-6">
            Accès réservé au personnel autorisé
          </p>
        </div>
      </div>
    </div>
  );
}
