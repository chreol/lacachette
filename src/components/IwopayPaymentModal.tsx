"use client";

import { useState } from "react";
import { X, Zap, Smartphone, CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import InactivityAutoRefresh from "@/components/InactivityAutoRefresh";

function detectCameroonNetwork(digits9: string): "om" | "momo" {
  const clean = digits9.replace(/\D/g, "").slice(-9);
  const p3 = Number(clean.slice(0, 3));
  if ((p3 >= 650 && p3 <= 654) || (p3 >= 670 && p3 <= 679) || (p3 >= 680 && p3 <= 684)) {
    return "momo";
  }
  return "om";
}

interface IwopayPaymentModalProps {
  open: boolean;
  onClose: () => void;
  amount: number;
  initialPhone?: string;
  purpose: "order" | "deposit";
  motif?: string;
  onInitiated: (externalId: string, message: string) => void;
}

function IwopayModalContent({
  onClose,
  amount,
  initialPhone = "",
  purpose,
  motif,
  onInitiated,
}: Omit<IwopayPaymentModalProps, "open">) {
  const cleanInit = initialPhone.replace(/\D/g, "").slice(-9);
  const [phone9, setPhone9] = useState(cleanInit);
  const [network, setNetwork] = useState<"om" | "momo">(() => detectCameroonNetwork(cleanInit));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handlePhoneChange = (val: string) => {
    const digits = val.replace(/\D/g, "").slice(0, 9);
    setPhone9(digits);
    if (digits.length >= 3) {
      setNetwork(detectCameroonNetwork(digits));
    }
  };

  const handleConfirm = async () => {
    setError(null);
    setSuccessMsg(null);
    if (phone9.length !== 9) {
      setError("Veuillez saisir un numéro camerounais valide à 9 chiffres (ex: 6XXXXXXXX).");
      return;
    }
    if (amount < 500) {
      setError("Le montant minimum pour IWOPAY est de 500 FCFA.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/iwopay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operator: network,
          phone9Digits: phone9,
          amount,
          purpose,
          motif,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        externalId?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.externalId) {
        setError(json.error ?? "Impossible d'initier la requête IWOPAY.");
        return;
      }
      const msg =
        json.message ??
        `Requête envoyée sur ${network === "om" ? "Orange Money" : "MTN Mobile Money"} (+237 ${phone9}). Validez avec votre code PIN.`;
      setSuccessMsg(msg);
      onInitiated(json.externalId, msg);
    } catch {
      setError("Erreur réseau lors de la connexion à IWOPAY.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <InactivityAutoRefresh />
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/55 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#C59A4A]" />
            <div>
              <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#C59A4A]">
                Paiement instantané IWOPAY
              </h3>
              <p className="text-[11px] text-[#E8D8B8]/55">
                Vérifiez vos informations avant validation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-[#0F0D0A] border border-[#C59A4A]/45 rounded-2xl p-3.5 text-center">
          <p className="text-[10px] uppercase tracking-wider text-[#E8D8B8]/55">
            Montant à payer
          </p>
          <p className="text-2xl font-bold text-[#C59A4A] mt-0.5">
            {amount.toLocaleString("fr-FR")} FCFA
          </p>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] text-[#E8D8B8]/65 mb-1 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#C59A4A]" /> Numéro de téléphone à débiter (+237)
            </label>
            <div className="flex items-center gap-2">
              <span className="px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-xs font-bold text-[#C59A4A]">
                +237
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={9}
                placeholder="6XXXXXXXX (9 chiffres)"
                value={phone9}
                onChange={(e) => handlePhoneChange(e.target.value)}
                className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#E8D8B8]/65 mb-1">
              Réseau mobile détecté automatiquement (modifiable)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNetwork("om")}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  network === "om"
                    ? "bg-orange-500/20 border-orange-500 text-orange-300"
                    : "bg-[#0F0D0A] border-[#4A2C20]/70 text-[#E8D8B8]/60"
                }`}
              >
                Orange Money
              </button>
              <button
                type="button"
                onClick={() => setNetwork("momo")}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  network === "momo"
                    ? "bg-yellow-500/20 border-yellow-500 text-yellow-300"
                    : "bg-[#0F0D0A] border-[#4A2C20]/70 text-[#E8D8B8]/60"
                }`}
              >
                MTN MoMo
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-950/45 border border-red-700/50 px-3.5 py-2.5 text-xs text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-950/45 border border-emerald-700/50 px-3.5 py-2.5 text-xs text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          {!successMsg ? (
            <button
              type="button"
              disabled={submitting || phone9.length !== 9}
              onClick={() => void handleConfirm()}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] text-sm font-bold disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {submitting ? "Envoi en cours…" : "Confirmer & payer"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-sm font-bold"
            >
              Terminer &amp; continuer
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-3 rounded-xl border border-[#4A2C20]/70 text-xs text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

export default function IwopayPaymentModal(props: IwopayPaymentModalProps) {
  if (!props.open) return null;
  return (
    <IwopayModalContent
      key={`${props.initialPhone ?? ""}-${props.amount}-${props.purpose}`}
      onClose={props.onClose}
      amount={props.amount}
      initialPhone={props.initialPhone}
      purpose={props.purpose}
      motif={props.motif}
      onInitiated={props.onInitiated}
    />
  );
}
