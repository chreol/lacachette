"use client";

import { useState, FormEvent } from "react";
import {
  X,
  Award,
  Clock,
  CheckCircle2,
  Calendar,
  Star,
  AlertTriangle,
  Users,
  Phone,
  Plus,
  Edit3,
} from "lucide-react";
import type {
  Complaint,
  Review,
  Shift,
  Team,
  Worker,
} from "@/lib/crm-types";

interface WorkerDetailModalProps {
  worker: Worker | null;
  team: Team | undefined;
  teamWorkers: Worker[];
  shifts: Shift[];
  reviews: Review[];
  complaints: Complaint[];
  onClose: () => void;
  onEditWorker?: (worker: Worker) => void;
  onResolveComplaint: (complaintId: string) => void;
  onAddReview: (review: Omit<Review, "id" | "createdAt">) => void;
}

export default function WorkerDetailModal({
  worker,
  team,
  teamWorkers,
  shifts,
  reviews,
  complaints,
  onClose,
  onEditWorker,
  onResolveComplaint,
  onAddReview,
}: WorkerDetailModalProps) {
  const [author, setAuthor] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  if (!worker) return null;

  const workerShifts = shifts.filter((s) => s.workerId === worker.id);
  const workerReviews = reviews.filter((r) => r.workerId === worker.id);
  const workerComplaints = complaints.filter((c) => c.workerId === worker.id);

  const teamAvgPerf = teamWorkers.length
    ? Math.round(teamWorkers.reduce((sum, w) => sum + w.performanceScore, 0) / teamWorkers.length)
    : worker.performanceScore;
  const teamAvgOnTime = teamWorkers.length
    ? Math.round(teamWorkers.reduce((sum, w) => sum + w.onTimeRate, 0) / teamWorkers.length)
    : worker.onTimeRate;

  const avgReviewRating = workerReviews.length
    ? (workerReviews.reduce((sum, r) => sum + r.rating, 0) / workerReviews.length).toFixed(1)
    : "—";

  const handleReviewSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!author.trim() || !comment.trim()) return;
    onAddReview({
      author: author.trim(),
      rating,
      comment: comment.trim(),
      workerId: worker.id,
      teamId: worker.teamId,
    });
    setAuthor("");
    setRating(5);
    setComment("");
  };

  const statusBadge =
    worker.status === "actif"
      ? "bg-emerald-950/60 text-emerald-300 border-emerald-700/40"
      : worker.status === "repos"
        ? "bg-amber-950/60 text-amber-300 border-amber-700/40"
        : "bg-red-950/60 text-red-300 border-red-700/40";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#1a1614] border border-[#C59A4A]/35 rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#130f0d]/95 backdrop-blur-md px-6 py-5 border-b border-[#4A2C20]/60 flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#C59A4A]/20 border border-[#C59A4A]/40 flex items-center justify-center text-[#C59A4A] font-bold text-lg">
              {worker.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-[family-name:var(--font-playfair)] text-2xl text-[#E8D8B8]">
                  {worker.name}
                </h2>
                <span className={`text-xs px-2.5 py-0.5 rounded-full border ${statusBadge}`}>
                  {worker.status}
                </span>
              </div>
              <p className="text-sm text-[#E8D8B8]/60 flex flex-wrap items-center gap-3 mt-0.5">
                <span>{worker.role}</span>
                {team && (
                  <span
                    className="text-[11px] px-2 py-0.5 rounded-full font-semibold text-[#171310]"
                    style={{ backgroundColor: team.color || "#C59A4A" }}
                  >
                    {team.name}
                  </span>
                )}
                {worker.phone && (
                  <span className="inline-flex items-center gap-1 text-xs text-[#C59A4A]">
                    <Phone className="w-3 h-3" /> {worker.phone}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onEditWorker && (
              <button
                type="button"
                onClick={() => onEditWorker(worker)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C59A4A]/15 text-[#C59A4A] border border-[#C59A4A]/30 hover:bg-[#C59A4A]/25 text-xs font-semibold transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Modifier
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-[#E8D8B8]/50 hover:text-[#E8D8B8] hover:bg-[#4A2C20]/40 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* 1. Performances individuelles + Moyenne équipe */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-3">
              <p className="text-xs uppercase tracking-wider text-[#C59A4A] font-semibold flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" /> Performances individuelles
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-[#1a1614] rounded-xl p-2.5 border border-[#4A2C20]/40">
                  <p className="text-xl font-bold text-[#C59A4A]">{worker.performanceScore}%</p>
                  <p className="text-[11px] text-[#E8D8B8]/50">Score</p>
                </div>
                <div className="bg-[#1a1614] rounded-xl p-2.5 border border-[#4A2C20]/40">
                  <p className="text-xl font-bold text-emerald-400">{worker.onTimeRate}%</p>
                  <p className="text-[11px] text-[#E8D8B8]/50">Ponctualité</p>
                </div>
                <div className="bg-[#1a1614] rounded-xl p-2.5 border border-[#4A2C20]/40">
                  <p className="text-xl font-bold text-[#E8D8B8]">{worker.completedTasks}</p>
                  <p className="text-[11px] text-[#E8D8B8]/50">Tâches</p>
                </div>
              </div>
            </div>

            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-3">
              <p className="text-xs uppercase tracking-wider text-[#C59A4A] font-semibold flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Équipe : {team?.name ?? "Sans équipe"}
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-[#1a1614] rounded-xl p-2.5 border border-[#4A2C20]/40">
                  <p className="text-xl font-bold text-[#C59A4A]">{teamAvgPerf}%</p>
                  <p className="text-[11px] text-[#E8D8B8]/50">Moy. score</p>
                </div>
                <div className="bg-[#1a1614] rounded-xl p-2.5 border border-[#4A2C20]/40">
                  <p className="text-xl font-bold text-emerald-400">{teamAvgOnTime}%</p>
                  <p className="text-[11px] text-[#E8D8B8]/50">Moy. ponctualité</p>
                </div>
                <div className="bg-[#1a1614] rounded-xl p-2.5 border border-[#4A2C20]/40">
                  <p className="text-xl font-bold text-[#E8D8B8]">{teamWorkers.length || 1}</p>
                  <p className="text-[11px] text-[#E8D8B8]/50">Membres</p>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Shifts assignés */}
          <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-3">
            <p className="text-xs uppercase tracking-wider text-[#C59A4A] font-semibold flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Shifts assignés ({workerShifts.length})
            </p>
            {workerShifts.length === 0 ? (
              <p className="text-sm text-[#E8D8B8]/40">Aucun shift planifié pour cet équipier.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {workerShifts.map((sh) => (
                  <div
                    key={sh.id}
                    className="bg-[#1a1614] border border-[#4A2C20]/50 rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#E8D8B8]">
                        {sh.day} · <span className="text-[#C59A4A]">{sh.start}–{sh.end}</span>
                      </p>
                      <p className="text-xs text-[#E8D8B8]/60">{sh.station}</p>
                      {sh.note && <p className="text-[11px] text-[#E8D8B8]/40 mt-0.5">{sh.note}</p>}
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4A2C20]/50 text-[#E8D8B8]">
                      {sh.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Plaintes assignées (résolution 1-clic) */}
          <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-3">
            <p className="text-xs uppercase tracking-wider text-[#C59A4A] font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Plaintes assignées ({workerComplaints.length})
            </p>
            {workerComplaints.length === 0 ? (
              <p className="text-sm text-[#E8D8B8]/40">Aucune plainte assignée.</p>
            ) : (
              <div className="space-y-2">
                {workerComplaints.map((c) => (
                  <div
                    key={c.id}
                    className="bg-[#1a1614] border border-[#4A2C20]/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#E8D8B8]">{c.title}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4A2C20]/50 text-[#C59A4A]">
                          {c.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#E8D8B8]/55 mt-0.5">
                        Client : {c.clientName} — {c.description}
                      </p>
                    </div>
                    {c.status !== "résolue" && (
                      <button
                        type="button"
                        onClick={() => onResolveComplaint(c.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/35 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Résoudre
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Avis clients + ajout rapide */}
          <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-wider text-[#C59A4A] font-semibold flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5" /> Avis clients ({workerReviews.length})
              </p>
              <span className="text-xs text-[#E8D8B8]/70 flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#C59A4A]" /> Moyenne :{" "}
                <strong className="text-[#C59A4A]">{avgReviewRating}/5</strong>
              </span>
            </div>

            {workerReviews.length === 0 ? (
              <p className="text-sm text-[#E8D8B8]/40">Aucun avis enregistré pour le moment.</p>
            ) : (
              <div className="space-y-2">
                {workerReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-[#1a1614] border border-[#4A2C20]/50 rounded-xl p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#E8D8B8]">{rev.author}</span>
                      <span className="text-xs text-[#C59A4A]">
                        {"★".repeat(rev.rating)}
                        {"☆".repeat(Math.max(0, 5 - rev.rating))}
                      </span>
                    </div>
                    <p className="text-xs text-[#E8D8B8]/70 mt-1">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Formulaire d'ajout rapide d'avis */}
            <form onSubmit={handleReviewSubmit} className="pt-3 border-t border-[#4A2C20]/50 space-y-2.5">
              <p className="text-xs font-medium text-[#E8D8B8]/70">Ajouter un avis rapide</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Nom du client"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="sm:col-span-2 bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/25 outline-none focus:border-[#C59A4A]"
                />
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                >
                  <option value={5}>★★★★★ (5/5)</option>
                  <option value={4}>★★★★☆ (4/5)</option>
                  <option value={3}>★★★☆☆ (3/5)</option>
                  <option value={2}>★★☆☆☆ (2/5)</option>
                  <option value={1}>★☆☆☆☆ (1/5)</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Commentaire du client..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="flex-1 bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/25 outline-none focus:border-[#C59A4A]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
