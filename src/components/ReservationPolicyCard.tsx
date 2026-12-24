"use client";

import { useState } from "react";
import { ChevronDown, Clock, ShieldAlert, CreditCard, Upload, Zap } from "lucide-react";
import IwopayPaymentModal from "@/components/IwopayPaymentModal";
import {
  DEPOSIT_PAYMENT_METHODS,
  RESERVATION_POLICY_RULES,
  computeEndTime,
  getSpaceDeposit,
} from "@/lib/reservation-policy";

interface ReservationPolicyCardProps {
  space: string;
  time: string;
  initialPhone?: string;
  accepted: boolean;
  onAcceptedChange: (val: boolean) => void;
  depositPaymentMethod: string;
  onDepositPaymentMethodChange: (val: string) => void;
  depositProofUrl: string;
  onDepositProofChange: (dataUrl: string) => void;
  iwopayOrderNumber?: string;
  onIwopayOrderNumberChange?: (val: string) => void;
}

export default function ReservationPolicyCard({
  space,
  time,
  initialPhone = "",
  accepted,
  onAcceptedChange,
  depositPaymentMethod,
  onDepositPaymentMethodChange,
  depositProofUrl,
  onDepositProofChange,
  iwopayOrderNumber = "",
  onIwopayOrderNumberChange,
}: ReservationPolicyCardProps) {
  const [iwopayOpen, setIwopayOpen] = useState(false);
  const deposit = getSpaceDeposit(space);
  const endTime = time ? computeEndTime(time) : "";
  const isManualDeposit =
    depositPaymentMethod === "Orange Money" || depositPaymentMethod === "MTN Mobile Money";

  const handleFileChange = (file: File | null) => {
    if (!file) {
      onDepositProofChange("");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onDepositProofChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="bg-[#0F0D0A] border border-[#C59A4A]/40 rounded-2xl p-3.5 sm:p-4 space-y-3 text-xs">
      {/* Acompte & Durée 4h */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#4A2C20]/50">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-[#E8D8B8]/55">
            Acompte requis pour cet espace
          </p>
          <p className="text-base sm:text-lg font-bold text-[#C59A4A]">
            {deposit.toLocaleString("fr-FR")} FCFA{" "}
            <span className="text-[10px] font-normal text-[#E8D8B8]/60">(non remboursable)</span>
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#1a1614] border border-[#C59A4A]/30 text-[11px] text-[#E8D8B8]">
          <Clock className="w-3.5 h-3.5 text-[#C59A4A] shrink-0" />
          <span>
            {time && endTime
              ? `Durée : ${time} – ${endTime} (4h)`
              : "Durée incluse : 4h"}
          </span>
        </div>
      </div>

      {/* Points les plus importants (rappel rapide) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-xl bg-emerald-950/35 border border-emerald-700/40 px-2.5 py-2 text-emerald-200">
          <strong className="block">0 → +30 min max</strong>
          Acompte 100 % conservé
        </div>
        <div className="rounded-xl bg-amber-950/35 border border-amber-700/40 px-2.5 py-2 text-amber-200">
          <strong className="block">+31 → +60 min</strong>
          50 % sur place uniquement
        </div>
        <div className="rounded-xl bg-red-950/35 border border-red-700/40 px-2.5 py-2 text-red-200">
          <strong className="block">&gt; +60 min</strong>
          Acompte réinitialisé
        </div>
      </div>

      {/* Accordéon charte complète */}
      <details className="group rounded-xl bg-[#1a1614] border border-[#4A2C20]/60 px-3 py-2">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-[11px] font-semibold text-[#C59A4A]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            Lire toute la Charte de réservation VIP (PDF envoyé par email)
          </span>
          <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180 shrink-0" />
        </summary>
        <ul className="mt-2.5 pt-2.5 border-t border-[#4A2C20]/50 space-y-2 text-[11px] text-[#E8D8B8]/80 leading-relaxed">
          {RESERVATION_POLICY_RULES.map((rule) => (
            <li key={rule.title}>
              <strong className={rule.important ? "text-[#C59A4A]" : "text-[#E8D8B8]"}>
                • {rule.title} :
              </strong>{" "}
              {rule.detail}
            </li>
          ))}
        </ul>
      </details>

      {/* Mode de règlement de l'acompte */}
      <div className="space-y-2">
        <label className="block text-[11px] text-[#E8D8B8]/65 flex items-center gap-1.5">
          <CreditCard className="w-3.5 h-3.5 text-[#C59A4A]" /> Mode de paiement de l&apos;acompte
        </label>
        <select
          value={depositPaymentMethod}
          onChange={(e) => onDepositPaymentMethodChange(e.target.value)}
          className="w-full bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
        >
          {DEPOSIT_PAYMENT_METHODS.map((pm) => (
            <option key={pm} value={pm}>
              {pm}
            </option>
          ))}
        </select>

        {isManualDeposit && (
          <div className="rounded-xl bg-[#1a1614] border border-[#C59A4A]/50 p-3 space-y-2.5 text-[11px]">
            <div className="rounded-lg bg-[#0F0D0A] border border-[#C59A4A]/35 px-3 py-2 text-center">
              <p className="text-[10px] uppercase tracking-wider text-[#E8D8B8]/55">
                {depositPaymentMethod === "MTN Mobile Money"
                  ? "Code Marchand MTN MoMo Pay"
                  : "Code Marchand Orange Money"}
              </p>
              <p className="text-base font-bold text-[#C59A4A] font-mono tracking-wider mt-0.5">
                {depositPaymentMethod === "MTN Mobile Money"
                  ? `*126*4*25262507*${deposit}#`
                  : "#150*47# · Code : 1052061"}
              </p>
              <p className="text-[10px] text-[#E8D8B8]/70 mt-0.5">
                Marchand : <strong>CHREOL EMPIRE SARL</strong> · Montant :{" "}
                <strong className="text-[#C59A4A]">{deposit.toLocaleString("fr-FR")} FCFA</strong>
              </p>
            </div>
            <p className="text-amber-300 text-[10.5px]">
              ⚠️ <strong>Obligatoire :</strong> joignez la capture d&apos;écran de paiement pour valider votre réservation.
            </p>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#C59A4A]/20 border border-[#C59A4A]/45 text-[#C59A4A] font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {depositProofUrl ? "Preuve de paiement jointe ✓" : "Joindre la preuve de paiement *"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        )}

        {depositPaymentMethod === "IWOPAY" && onIwopayOrderNumberChange && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setIwopayOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] text-xs font-bold hover:opacity-95"
            >
              <Zap className="w-4 h-4" />
              {iwopayOrderNumber
                ? `Paiement IWOPAY initié (${iwopayOrderNumber})`
                : `Payer l'acompte (${deposit.toLocaleString("fr-FR")} FCFA) via IWOPAY`}
            </button>
            <input
              type="text"
              placeholder="Référence / N° transaction IWOPAY (rempli automatiquement)"
              value={iwopayOrderNumber}
              onChange={(e) => onIwopayOrderNumberChange(e.target.value)}
              className="w-full bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
          </div>
        )}
      </div>

      <IwopayPaymentModal
        open={iwopayOpen}
        onClose={() => setIwopayOpen(false)}
        amount={deposit}
        initialPhone={initialPhone}
        purpose="deposit"
        motif={`Acompte Reservation La Cachette (${space})`}
        onInitiated={(externalId) => {
          onIwopayOrderNumberChange?.(externalId);
        }}
      />

      {/* Case d'acceptation obligatoire */}
      <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-[#1a1614] border border-[#C59A4A]/45 px-3 py-2.5 text-[11px] leading-relaxed text-[#E8D8B8]/90">
        <input
          type="checkbox"
          required
          checked={accepted}
          onChange={(e) => onAcceptedChange(e.target.checked)}
          className="mt-0.5 accent-[#C59A4A] w-4 h-4 shrink-0"
        />
        <span>
          <strong>J&apos;accepte les conditions de réservation &amp; d&apos;acompte VIP</strong> :
          acompte de <strong>{deposit.toLocaleString("fr-FR")} FCFA</strong> non remboursable,
          durée <strong>4h</strong> extensible sous consommation, tolérance <strong>+30 min max</strong>,
          1 modification possible <strong>≥ 4h avant</strong> (selon disponibilité). Une copie PDF me
          sera envoyée par email.
        </span>
      </label>
    </div>
  );
}
