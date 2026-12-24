"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, X } from "lucide-react";

interface ErrorModalProps {
  message: string | null;
  retryAfterSeconds?: number | null;
  onClose: () => void;
}

function ErrorModalBody({
  message,
  retryAfterSeconds,
  onClose,
}: {
  message: string;
  retryAfterSeconds?: number | null;
  onClose: () => void;
}) {
  const [remaining, setRemaining] = useState<number>(retryAfterSeconds ?? 0);

  useEffect(() => {
    if (remaining <= 0) return;
    const t = window.setInterval(() => {
      setRemaining((r) => (r <= 1 ? 0 : r - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [remaining]);

  const mins = Math.floor(remaining / 60);
  const secs = String(remaining % 60).padStart(2, "0");

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#1a1614] border border-red-700/60 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-bold">Attention</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'erreur"
            className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#E8D8B8]/90 leading-relaxed">{message}</p>

        {remaining > 0 && (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-[#0F0D0A] border border-[#C59A4A]/45 px-4 py-3 text-[#C59A4A] font-mono text-lg font-bold">
            <Clock className="w-5 h-5" />
            <span>
              Nouvelle tentative dans {String(mins).padStart(2, "0")}:{secs}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] text-sm font-bold"
        >
          Fermer
        </button>
      </div>
    </div>
  );
}

export default function ErrorModal({
  message,
  retryAfterSeconds = null,
  onClose,
}: ErrorModalProps) {
  if (!message) return null;
  return (
    <ErrorModalBody
      key={`${message}-${retryAfterSeconds ?? 0}`}
      message={message}
      retryAfterSeconds={retryAfterSeconds}
      onClose={onClose}
    />
  );
}
