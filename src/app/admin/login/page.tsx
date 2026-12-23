"use client";

import { useState, FormEvent, useRef } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, ShieldCheck, Send } from "lucide-react";
import Image from "next/image";
import PasswordInput from "@/components/ui/PasswordInput";

export default function AdminLoginPage() {
  const router = useRouter();

  // Step 1 — email + password + choix 2FA
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpChannel, setOtpChannel] = useState<"email" | "telegram">("email");
  const [telegramChatId, setTelegramChatId] = useState("");

  // Step 2 — OTP
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [otpEmail, setOtpEmail] = useState(""); // email confirmed from step 1
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // ── Step 1 handler ──────────────────────────────────────────────────────────
  const handleCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          otpChannel,
          telegramChatId: otpChannel === "telegram" ? telegramChatId : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Identifiants incorrects");
        return;
      }
      // Server returned { step: "otp", email }
      setOtpEmail(data.email ?? email);
      setStep("otp");
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch {
      setError("Erreur réseau, réessayez.");
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2 handler ──────────────────────────────────────────────────────────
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
      const data = await res.json().catch(() => ({}));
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

  // ── OTP digit change ─────────────────────────────────────────────────────────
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

  const inputCls = "w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3.5 pl-11 text-[#E8D8B8] text-sm placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] focus:ring-1 focus:ring-[#C59A4A]/30 outline-none transition-all";

  return (
    <div className="flex min-h-screen items-center justify-center px-6 relative overflow-hidden">
      {/* Background décor */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#4A2C20_0%,_transparent_60%)] opacity-20 pointer-events-none" />
      <div className="absolute inset-0 bg-[url('/api/media/logo.webp')] bg-center bg-no-repeat opacity-[0.03] bg-[length:600px] pointer-events-none" />

      <div className="relative w-full max-w-sm">
        <div className="bg-[#1a1614]/95 border border-[#4A2C20]/60 rounded-3xl p-8 shadow-2xl shadow-black/60 backdrop-blur-sm">

          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-[#C59A4A]/10 border border-[#C59A4A]/30 flex items-center justify-center">
                {step === "otp"
                  ? <ShieldCheck className="w-8 h-8 text-[#C59A4A]" />
                  : <Image src="/api/media/logo.webp" alt="La Cachette" width={44} height={44} className="rounded-full object-cover" />
                }
              </div>
            </div>
            <h1 className="font-[family-name:var(--font-playfair)] text-3xl text-[#C59A4A] tracking-widest">
              LA CACHETTE
            </h1>
            <p className="text-[#E8D8B8]/40 text-xs uppercase tracking-[0.3em] mt-1">
              {step === "otp" ? "Vérification en 2 étapes" : "Espace Administration"}
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 bg-red-950/40 border border-red-800/50 text-red-400 text-sm rounded-xl px-4 py-3 mb-6">
              <span className="text-red-500">⚠</span> {error}
            </div>
          )}

          {/* ── STEP 1 — Credentials ── */}
          {step === "credentials" && (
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
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl py-3.5 text-[#E8D8B8] text-sm placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] focus:ring-1 focus:ring-[#C59A4A]/30 outline-none transition-all"
              />

              {/* Choix du canal 2FA (Email ou Telegram) */}
              <div className="space-y-2 pt-1">
                <p className="text-[11px] text-[#E8D8B8]/50">Recevoir le code 2FA par :</p>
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
            </form>
          )}

          {/* ── STEP 2 — OTP ── */}
          {step === "otp" && (
            <form onSubmit={handleOtp} className="space-y-6">
              <div className="text-center space-y-1">
                <p className="text-[#E8D8B8]/70 text-sm">
                  Un code à 6 chiffres a été envoyé à
                </p>
                <p className="text-[#C59A4A] font-semibold text-sm">{otpEmail}</p>
                <p className="text-[#E8D8B8]/40 text-xs">Vérifiez aussi votre Telegram.</p>
              </div>

              {/* 6 digit boxes */}
              <div className="flex justify-center gap-2">
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { otpRefs.current[i] = el; }}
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
                onClick={() => { setStep("credentials"); setOtp(["", "", "", "", "", ""]); setError(null); }}
                className="w-full text-center text-xs text-[#E8D8B8]/30 hover:text-[#E8D8B8]/60 transition-colors"
              >
                ← Recommencer la connexion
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
