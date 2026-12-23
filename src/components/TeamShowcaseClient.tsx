"use client";

import { useState, FormEvent } from "react";
import { Award, CheckCircle2, Mail, Send, Star, X } from "lucide-react";
import type { ArchivedStatsSnapshot, Review, Team, WorkerStatus } from "@/lib/crm-types";

export interface PublicWorkerCard {
  id: string;
  name: string;
  role: string;
  teamId: string;
  performanceScore: number;
  onTimeRate: number;
  completedTasks: number;
  status: WorkerStatus;
  archivedStatsSnapshot?: ArchivedStatsSnapshot[];
}

interface TeamShowcaseClientProps {
  workers: PublicWorkerCard[];
  teams: Team[];
  reviews: Review[];
}

export default function TeamShowcaseClient({
  workers,
  teams,
  reviews,
}: TeamShowcaseClientProps) {
  const [selectedWorker, setSelectedWorker] = useState<PublicWorkerCard | null>(null);
  const [authorName, setAuthorName] = useState("");
  const [authorContact, setAuthorContact] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedWorker || !authorName.trim() || !text.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/staff-messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workerId: selectedWorker.id,
          authorName: authorName.trim(),
          authorContact: authorContact.trim(),
          text: text.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Envoi impossible.");
        return;
      }
      setFeedback(`Message envoyé à ${selectedWorker.name} !`);
      setAuthorName("");
      setAuthorContact("");
      setText("");
      setSelectedWorker(null);
    } catch {
      setError("Erreur réseau lors de l'envoi.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 rounded-2xl px-4 py-3 text-sm flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {workers.length === 0 ? (
        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-3xl p-10 text-center text-sm text-[#E8D8B8]/50">
          Les statistiques de l&apos;équipe seront bientôt publiées.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {workers.map((w) => {
            const team = teamMap.get(w.teamId);
            const wReviews = reviews.filter((r) => r.workerId === w.id);
            const avgRating = wReviews.length
              ? (wReviews.reduce((s, r) => s + r.rating, 0) / wReviews.length).toFixed(1)
              : null;

            return (
              <div
                key={w.id}
                className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-3xl p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-[#C59A4A]/15 border border-[#C59A4A]/35 flex items-center justify-center text-[#C59A4A] font-bold text-lg">
                        {w.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h2 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                          {w.name}
                        </h2>
                        <p className="text-xs text-[#E8D8B8]/60">{w.role}</p>
                      </div>
                    </div>
                    {team && (
                      <span
                        className="text-[10px] px-2.5 py-0.5 rounded-full font-bold text-[#171310]"
                        style={{ backgroundColor: team.color || "#C59A4A" }}
                      >
                        {team.name}
                      </span>
                    )}
                  </div>

                  {/* Statistiques publiques */}
                  <div className="grid grid-cols-3 gap-2 text-center pt-2">
                    <div className="bg-[#0F0D0A] border border-[#4A2C20]/50 rounded-xl p-2.5">
                      <p className="text-lg font-bold text-[#C59A4A]">{w.performanceScore}%</p>
                      <p className="text-[10px] text-[#E8D8B8]/50">Score</p>
                    </div>
                    <div className="bg-[#0F0D0A] border border-[#4A2C20]/50 rounded-xl p-2.5">
                      <p className="text-lg font-bold text-emerald-400">{w.onTimeRate}%</p>
                      <p className="text-[10px] text-[#E8D8B8]/50">Ponctualité</p>
                    </div>
                    <div className="bg-[#0F0D0A] border border-[#4A2C20]/50 rounded-xl p-2.5">
                      <p className="text-lg font-bold text-[#E8D8B8]">{w.completedTasks}</p>
                      <p className="text-[10px] text-[#E8D8B8]/50">Services</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#E8D8B8]/60">
                    <span className="inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-[#C59A4A]" />
                      Statut : {w.status}
                    </span>
                    {avgRating && (
                      <span className="inline-flex items-center gap-1 text-[#C59A4A]">
                        <Star className="w-3.5 h-3.5 fill-[#C59A4A]" /> {avgRating}/5 ({wReviews.length})
                      </span>
                    )}
                  </div>

                  {w.archivedStatsSnapshot && w.archivedStatsSnapshot.length > 0 && (
                    <p className="text-[11px] text-[#E8D8B8]/40">
                      {w.archivedStatsSnapshot.length} archive(s) de performance enregistrée(s)
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSelectedWorker(w);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#C59A4A]/15 border border-[#C59A4A]/35 text-[#C59A4A] hover:bg-[#C59A4A] hover:text-[#171310] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Laisser un message à {w.name}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal message privé au membre */}
      {selectedWorker && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedWorker(null)}
        >
          <form
            onSubmit={handleSendMessage}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/40 rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                  Message pour {selectedWorker.name}
                </h3>
                <p className="text-xs text-[#E8D8B8]/50">
                  Consultable par {selectedWorker.name} et l&apos;administration
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWorker(null)}
                className="text-[#E8D8B8]/50 hover:text-[#E8D8B8]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/50 rounded-xl px-3 py-2">
                {error}
              </div>
            )}

            <input
              type="text"
              required
              placeholder="Votre nom *"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
            <input
              type="text"
              placeholder="Votre email ou WhatsApp (optionnel)"
              value={authorContact}
              onChange={(e) => setAuthorContact(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
            <textarea
              required
              rows={4}
              placeholder="Votre mot d'encouragement, remerciement ou remarque..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
            <button
              type="submit"
              disabled={sending}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sending ? "Envoi…" : "Envoyer le message"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
