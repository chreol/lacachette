"use client";

import type { Complaint, Review, Shift, Worker } from "@/lib/crm-types";

interface RingGaugeProps {
  value: number; // 0..100
  label: string;
  displayValue: string;
  color: string;
}

function RingGauge({ value, label, displayValue, color }: RingGaugeProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = 28;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-1.5 bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3">
      <div className="relative w-16 h-16 flex items-center justify-center">
        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 68 68">
          <circle
            cx="34"
            cy="34"
            r={r}
            fill="none"
            stroke="rgba(74, 44, 32, 0.5)"
            strokeWidth="6"
          />
          <circle
            cx="34"
            cy="34"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute text-xs font-bold text-[#E8D8B8]">{displayValue}</span>
      </div>
      <span className="text-[11px] text-[#E8D8B8]/60 text-center">{label}</span>
    </div>
  );
}

interface CrmInsightsWidgetsProps {
  workers: Worker[];
  shifts: Shift[];
  complaints: Complaint[];
  reviews: Review[];
  onSelectWorker: (workerId: string) => void;
}

export default function CrmInsightsWidgets({
  workers,
  shifts,
  complaints,
  reviews,
  onSelectWorker,
}: CrmInsightsWidgetsProps) {
  const avgOnTime = workers.length
    ? Math.round(workers.reduce((s, w) => s + w.onTimeRate, 0) / workers.length)
    : 0;
  const avgRatingNum = reviews.length
    ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
    : 0;
  const resolvedCount = complaints.filter((c) => c.status === "résolue").length;
  const resolutionRate = complaints.length
    ? Math.round((resolvedCount / complaints.length) * 100)
    : 100;

  // Donut segments pour les plaintes
  const totalCmp = complaints.length;
  const newCnt = complaints.filter((c) => c.status === "nouvelle").length;
  const progCnt = complaints.filter((c) => c.status === "en_cours").length;
  const resCnt = resolvedCount;

  const pct = (n: number) => (totalCmp ? Math.round((n / totalCmp) * 100) : 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Santé Opérationnelle (3 jauges circulaires inspirées du Reel "Case health") */}
      <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#E8D8B8]">
            Santé Restaurant
          </h3>
          <span className="text-[11px] text-[#C59A4A]">Temps réel</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <RingGauge
            value={avgOnTime}
            displayValue={`${avgOnTime}%`}
            label="Ponctualité"
            color="#34d399"
          />
          <RingGauge
            value={(avgRatingNum / 5) * 100}
            displayValue={reviews.length ? avgRatingNum.toFixed(1) : "—"}
            label="Satisfaction"
            color="#C59A4A"
          />
          <RingGauge
            value={resolutionRate}
            displayValue={`${resolutionRate}%`}
            label="Résolues"
            color="#38bdf8"
          />
        </div>
      </div>

      {/* Répartition des plaintes (inspiré "Top case drivers") */}
      <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#E8D8B8]">
            Pipeline Plaintes
          </h3>
          <span className="text-[11px] text-[#E8D8B8]/50">{totalCmp} total</span>
        </div>
        <div className="space-y-2.5 pt-1">
          {[
            { label: "Nouvelles", count: newCnt, color: "#f87171" },
            { label: "En cours", count: progCnt, color: "#fbbf24" },
            { label: "Résolues", count: resCnt, color: "#34d399" },
          ].map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#E8D8B8]/75">{row.label}</span>
                <span className="font-semibold text-[#E8D8B8]">
                  {row.count} ({pct(row.count)}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#0F0D0A] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct(row.count)}%`, backgroundColor: row.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Charge de travail par équipier (inspiré "Workload" du Reel) */}
      <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#E8D8B8]">
            Charge Équipe (Workload)
          </h3>
          <span className="text-[11px] text-[#E8D8B8]/45">Shifts + Plaintes</span>
        </div>
        {workers.length === 0 ? (
          <p className="text-xs text-[#E8D8B8]/40 py-4">Aucun équipier pour le moment.</p>
        ) : (
          <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
            {workers.map((w) => {
              const activeShifts = shifts.filter(
                (s) => s.workerId === w.id && s.status !== "terminé",
              ).length;
              const openCmp = complaints.filter(
                (c) => c.workerId === w.id && c.status !== "résolue",
              ).length;
              const load = activeShifts + openCmp;
              const barPct = Math.min(100, load * 25);
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectWorker(w.id)}
                  className="w-full text-left group"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#E8D8B8] group-hover:text-[#C59A4A] transition-colors truncate">
                      {w.name}
                    </span>
                    <span className="text-[#C59A4A] font-semibold">{load}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#0F0D0A] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#C59A4A] transition-all"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
