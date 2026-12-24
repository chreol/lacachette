"use client";

import { Award, Sparkles } from "lucide-react";
import type { LoyaltyTier } from "@/lib/crm-types";

interface VipNextRewardBarProps {
  points: number;
  tiers: LoyaltyTier[];
}

function getVipStatus(points: number): { label: string; colorClass: string } {
  if (points >= 500) {
    return {
      label: "VIP Diamant",
      colorClass: "bg-[#C59A4A]/20 text-[#C59A4A] border-[#C59A4A]/50",
    };
  }
  if (points >= 250) {
    return {
      label: "VIP Or",
      colorClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    };
  }
  if (points >= 100) {
    return {
      label: "VIP Argent",
      colorClass: "bg-slate-400/20 text-slate-200 border-slate-400/40",
    };
  }
  return {
    label: "Membre VIP",
    colorClass: "bg-[#4A2C20]/40 text-[#E8D8B8]/80 border-[#C59A4A]/30",
  };
}

export default function VipNextRewardBar({ points, tiers }: VipNextRewardBarProps) {
  const sorted = [...tiers].sort((a, b) => a.pointsRequired - b.pointsRequired);
  const nextTier = sorted.find((t) => t.pointsRequired > points);
  const prevThreshold = nextTier
    ? (sorted.filter((t) => t.pointsRequired <= points).at(-1)?.pointsRequired ?? 0)
    : 0;
  const status = getVipStatus(points);

  const progressPct = nextTier
    ? Math.min(
        100,
        Math.max(
          4,
          Math.round(
            ((points - prevThreshold) / Math.max(1, nextTier.pointsRequired - prevThreshold)) * 100,
          ),
        ),
      )
    : 100;

  const remaining = nextTier ? Math.max(0, nextTier.pointsRequired - points) : 0;

  return (
    <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl px-3.5 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#E8D8B8]">
          {nextTier ? (
            <Award className="w-3.5 h-3.5 text-[#C59A4A] shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          {nextTier ? (
            <span>
              Prochain avantage : <strong className="text-[#C59A4A]">{nextTier.title}</strong>{" "}
              <span className="text-[#E8D8B8]/55">(encore {remaining} pts)</span>
            </span>
          ) : (
            <span className="text-emerald-300">Tous les paliers VIP sont débloqués !</span>
          )}
        </span>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${status.colorClass}`}>
          {status.label}
        </span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-[#0F0D0A] overflow-hidden border border-[#4A2C20]/50">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#C59A4A] to-[#B86B32] transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}
