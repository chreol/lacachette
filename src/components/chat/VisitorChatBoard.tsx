"use client";

import { useCallback, useEffect, useMemo, useState, FormEvent } from "react";
import Link from "next/link";
import { MessageCircle, RefreshCw, Send, Star, CheckCircle2, ArrowRight } from "lucide-react";
import {
  CRM_LOCAL_STORAGE_KEY,
  normalizeCrmData,
  type VisitorChatMessage,
  type Worker,
} from "@/lib/crm-types";

export default function VisitorChatBoard() {
  const [messages, setMessages] = useState<VisitorChatMessage[]>([]);
  const [workers, setWorkers] = useState<Pick<Worker, "id" | "name" | "role" | "teamId">[]>([]);
  const [author, setAuthor] = useState("");
  const [rating, setRating] = useState(5);
  const [space, setSpace] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [comment, setComment] = useState("");

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const mirrorToLocalStorage = useCallback((nextMsgs: VisitorChatMessage[]) => {
    try {
      const raw = localStorage.getItem(CRM_LOCAL_STORAGE_KEY);
      const parsed = normalizeCrmData(raw ? JSON.parse(raw) : {});
      localStorage.setItem(
        CRM_LOCAL_STORAGE_KEY,
        JSON.stringify({ ...parsed, visitorChatMessages: nextMsgs }),
      );
    } catch {
      // ignore
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/visitor-chat", { cache: "no-store" });
      if (!res.ok) throw new Error("Erreur serveur");
      const json = (await res.json()) as {
        messages?: VisitorChatMessage[];
        workers?: Pick<Worker, "id" | "name" | "role" | "teamId">[];
      };
      const next = Array.isArray(json.messages) ? json.messages : [];
      setMessages(next);
      if (Array.isArray(json.workers)) setWorkers(json.workers);
      mirrorToLocalStorage(next);
    } catch {
      try {
        const raw = localStorage.getItem(CRM_LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = normalizeCrmData(JSON.parse(raw));
          setMessages(parsed.visitorChatMessages);
        }
      } catch {
        // ignore
      }
      setError("Synchronisation serveur indisponible (affichage local).");
    } finally {
      setLoading(false);
    }
  }, [mirrorToLocalStorage]);

  useEffect(() => {
    let active = true;
    fetch("/api/visitor-chat", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Erreur serveur");
        return res.json() as Promise<{
          messages?: VisitorChatMessage[];
          workers?: Pick<Worker, "id" | "name" | "role" | "teamId">[];
        }>;
      })
      .then((json) => {
        if (!active) return;
        const next = Array.isArray(json.messages) ? json.messages : [];
        setMessages(next);
        if (Array.isArray(json.workers)) setWorkers(json.workers);
        mirrorToLocalStorage(next);
      })
      .catch(() => {
        if (!active) return;
        setError("Synchronisation serveur indisponible.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mirrorToLocalStorage]);

  useEffect(() => {
    const timer = setInterval(() => {
      void fetch("/api/visitor-chat", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((json: { messages?: VisitorChatMessage[] } | null) => {
          if (json && Array.isArray(json.messages)) {
            setMessages(json.messages);
            mirrorToLocalStorage(json.messages);
          }
        })
        .catch(() => {});
    }, 10_000);
    return () => clearInterval(timer);
  }, [mirrorToLocalStorage]);

  const workerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of workers) map.set(w.id, w.name);
    return map;
  }, [workers]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!author.trim() || !comment.trim()) return;
    setSending(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/visitor-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author: author.trim(),
          rating,
          comment: comment.trim(),
          space: space.trim(),
          workerId,
        }),
      });
      const json = (await res.json()) as {
        messages?: VisitorChatMessage[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Impossible d'envoyer votre avis.");
        return;
      }
      const next = Array.isArray(json.messages) ? json.messages : messages;
      setMessages(next);
      mirrorToLocalStorage(next);
      setComment("");
      setSuccessMsg("Merci ! Votre message a été publié et ajouté automatiquement à la page Avis.");
    } catch {
      setError("Erreur réseau lors de l'envoi.");
    } finally {
      setSending(false);
    }
  };

  const ordered = useMemo(
    () => messages.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [messages],
  );

  return (
    <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-3xl overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="px-5 sm:px-6 py-4 bg-[#130f0d] border-b border-[#4A2C20]/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#C59A4A]/15 border border-[#C59A4A]/30 flex items-center justify-center text-[#C59A4A]">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
              Chat Public &amp; Livre d&apos;Or
            </h2>
            <p className="text-xs text-[#E8D8B8]/50">
              Chaque message envoyé ici est sauvegardé et publié automatiquement comme avis client.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/avis"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4A2C20]/50 text-[#E8D8B8] hover:bg-[#4A2C20] border border-[#C59A4A]/25"
          >
            Voir tous les avis <ArrowRight className="w-3.5 h-3.5 text-[#C59A4A]" />
          </Link>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#C59A4A]/15 text-[#C59A4A] hover:bg-[#C59A4A]/25 border border-[#C59A4A]/30 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
        </div>
      </div>

      {/* Fil des messages visiteurs */}
      <div className="p-4 sm:p-6 space-y-3 min-h-[280px] max-h-[50vh] overflow-y-auto">
        {ordered.length === 0 ? (
          <div className="text-center py-10 text-sm text-[#E8D8B8]/45">
            Soyez le premier visiteur à partager votre expérience à La Cachette !
          </div>
        ) : (
          ordered.map((m) => (
            <div
              key={m.id}
              className="bg-[#0F0D0A] border border-[#4A2C20]/55 rounded-2xl p-4 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-[#E8D8B8]">{m.author}</span>
                  <span className="text-xs text-[#C59A4A]">
                    {"★".repeat(m.rating)}
                    {"☆".repeat(Math.max(0, 5 - m.rating))}
                  </span>
                  {m.space && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4A2C20]/60 text-[#E8D8B8]/80">
                      {m.space}
                    </span>
                  )}
                  {m.workerId && workerMap.get(m.workerId) && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#C59A4A]/15 text-[#C59A4A]">
                      Équipier : {workerMap.get(m.workerId)}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[#E8D8B8]/35">
                  {new Date(m.createdAt).toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="text-sm text-[#E8D8B8]/85 whitespace-pre-wrap">{m.comment}</p>
            </div>
          ))
        )}
      </div>

      {/* Formulaire visiteur */}
      <form
        onSubmit={handleSubmit}
        className="p-4 sm:p-6 bg-[#130f0d] border-t border-[#4A2C20]/50 space-y-3"
      >
        {error && (
          <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/50 rounded-xl px-3 py-2">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-700/40 rounded-xl px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Votre nom ou pseudo *"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/30 focus:border-[#C59A4A] outline-none"
          />

          <select
            value={space}
            onChange={(e) => setSpace(e.target.value)}
            className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-sm text-[#E8D8B8] focus:border-[#C59A4A] outline-none"
          >
            <option value="">Espace visité (optionnel)</option>
            <option value="Terrasse">Terrasse</option>
            <option value="Salle Principale">Salle Principale</option>
            <option value="VIP Lounge">VIP Lounge</option>
            <option value="Privatisation VIP">Privatisation VIP</option>
          </select>

          <select
            value={workerId}
            onChange={(e) => setWorkerId(e.target.value)}
            className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-sm text-[#E8D8B8] focus:border-[#C59A4A] outline-none"
          >
            <option value="">Équipier à féliciter (optionnel)</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.role})
              </option>
            ))}
          </select>
        </div>

        {/* Sélecteur d'étoiles */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#E8D8B8]/60">Votre note :</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={`p-1 rounded-lg transition-colors ${
                  star <= rating ? "text-[#C59A4A]" : "text-[#E8D8B8]/25 hover:text-[#C59A4A]/60"
                }`}
                aria-label={`${star} étoiles`}
              >
                <Star className={`w-5 h-5 ${star <= rating ? "fill-[#C59A4A]" : ""}`} />
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-[#C59A4A]">{rating}/5</span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            required
            placeholder="Partagez votre avis sur l'ambiance, les plats ou le service..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/30 focus:border-[#C59A4A] outline-none"
          />
          <button
            type="submit"
            disabled={sending || !author.trim() || !comment.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            <Send className="w-4 h-4" />
            {sending ? "Publication…" : "Publier mon avis"}
          </button>
        </div>
      </form>
    </div>
  );
}
