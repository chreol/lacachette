"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Ban,
  Eye,
  Edit3,
  Lock,
  MoreHorizontal,
  ShieldBan,
  Trash2,
  Unlock,
} from "lucide-react";
import type { ModerationFlags } from "@/lib/crm-types";

export interface AdminMenuAction {
  id: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
  tone?: "default" | "gold" | "warn" | "danger";
  disabled?: boolean;
}

const TONE_CLASS: Record<NonNullable<AdminMenuAction["tone"]>, string> = {
  default: "bg-[#0F0D0A] border-[#4A2C20]/70 text-[#E8D8B8]/80 hover:border-[#C59A4A] hover:text-[#C59A4A]",
  gold: "bg-[#C59A4A]/15 border-[#C59A4A]/45 text-[#C59A4A] hover:bg-[#C59A4A] hover:text-[#171310]",
  warn: "bg-amber-950/35 border-amber-700/45 text-amber-300 hover:bg-amber-900/50",
  danger: "bg-red-950/35 border-red-700/45 text-red-300 hover:bg-red-900/55",
};

const MENU_TONE_CLASS: Record<NonNullable<AdminMenuAction["tone"]>, string> = {
  default: "text-[#E8D8B8]/85 hover:bg-[#4A2C20]/45",
  gold: "text-[#C59A4A] hover:bg-[#C59A4A]/15",
  warn: "text-amber-300 hover:bg-amber-950/50",
  danger: "text-red-300 hover:bg-red-950/50",
};

/**
 * Affiche directement les 3 premières actions puis regroupe toutes les autres sous un menu "⋯".
 */
export function AdminActionMenu({ actions }: { actions: AdminMenuAction[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const primary = actions.slice(0, 3);
  const overflow = actions.slice(3);

  return (
    <div ref={rootRef} className="relative flex flex-wrap items-center gap-1.5 shrink-0">
      {primary.map((a) => (
        <button
          key={a.id}
          type="button"
          disabled={a.disabled}
          title={a.label}
          onClick={(e) => {
            e.stopPropagation();
            a.onClick();
          }}
          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors disabled:opacity-40 ${
            TONE_CLASS[a.tone ?? "default"]
          }`}
        >
          {a.icon}
          <span className="hidden sm:inline">{a.label}</span>
        </button>
      ))}
      {overflow.length > 0 && (
        <>
          <button
            type="button"
            aria-label="Plus d'actions"
            title="Plus d'actions"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-[#4A2C20]/70 bg-[#0F0D0A] text-[#E8D8B8]/75 hover:border-[#C59A4A] hover:text-[#C59A4A] transition-colors"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
          {open && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-full mt-1 z-40 min-w-[175px] bg-[#1a1614] border border-[#C59A4A]/45 rounded-xl shadow-2xl p-1 space-y-0.5"
            >
              {overflow.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={a.disabled}
                  onClick={() => {
                    setOpen(false);
                    a.onClick();
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-colors disabled:opacity-40 ${
                    MENU_TONE_CLASS[a.tone ?? "default"]
                  }`}
                >
                  {a.icon}
                  <span>{a.label}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Construit les 6 actions standard Admin : Voir, Modifier, Supprimer (visibles), puis Bloquer, Verrouiller, Bannir (sous ⋯).
 */
export function buildModerationActions(opts: {
  flags: ModerationFlags;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleBlock: () => void;
  onToggleLock: () => void;
  onToggleBan: () => void;
}): AdminMenuAction[] {
  return [
    {
      id: "view",
      label: "Voir",
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: opts.onView,
      tone: "default",
    },
    {
      id: "edit",
      label: "Modifier",
      icon: <Edit3 className="w-3.5 h-3.5" />,
      onClick: opts.onEdit,
      tone: "gold",
    },
    {
      id: "delete",
      label: "Supprimer",
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: opts.onDelete,
      tone: "danger",
    },
    {
      id: "block",
      label: opts.flags.blocked ? "Débloquer" : "Bloquer",
      icon: <ShieldBan className="w-3.5 h-3.5" />,
      onClick: opts.onToggleBlock,
      tone: "warn",
    },
    {
      id: "lock",
      label: opts.flags.locked ? "Déverrouiller" : "Verrouiller",
      icon: opts.flags.locked ? (
        <Unlock className="w-3.5 h-3.5" />
      ) : (
        <Lock className="w-3.5 h-3.5" />
      ),
      onClick: opts.onToggleLock,
      tone: "warn",
    },
    {
      id: "ban",
      label: opts.flags.banned ? "Débannir" : "Bannir",
      icon: <Ban className="w-3.5 h-3.5" />,
      onClick: opts.onToggleBan,
      tone: "danger",
    },
  ];
}

export function ModerationActionMenu(opts: {
  flags: ModerationFlags;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleBlock: () => void;
  onToggleLock: () => void;
  onToggleBan: () => void;
}) {
  return <AdminActionMenu actions={buildModerationActions(opts)} />;
}

export function ModerationBadges({ flags }: { flags: ModerationFlags }) {
  if (!flags.blocked && !flags.locked && !flags.banned) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {flags.blocked && (
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-950/60 border border-amber-600/50 text-amber-300 font-semibold">
          Bloqué
        </span>
      )}
      {flags.locked && (
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-500/50 text-slate-200 font-semibold">
          Verrouillé
        </span>
      )}
      {flags.banned && (
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-950/70 border border-red-600/50 text-red-300 font-semibold">
          Banni
        </span>
      )}
    </span>
  );
}

export function BulkSelectionBar({
  count,
  label,
  onClear,
  onBlock,
  onLock,
  onBan,
  onRestore,
  onDelete,
  busy = false,
}: {
  count: number;
  label?: string;
  onClear: () => void;
  onBlock: () => void;
  onLock: () => void;
  onBan: () => void;
  onRestore: () => void;
  onDelete: () => void;
  busy?: boolean;
}) {
  if (count === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#241c15] border border-[#C59A4A]/50 rounded-2xl px-3.5 py-2.5 text-xs">
      <div className="flex items-center gap-2 text-[#C59A4A] font-semibold">
        <span>
          {count} {label ?? "élément(s)"} sélectionné{count > 1 ? "s" : ""}
        </span>
        <button
          type="button"
          onClick={onClear}
          className="text-[11px] underline text-[#E8D8B8]/65 hover:text-[#E8D8B8]"
        >
          Tout désélectionner
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={onBlock}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-950/40 border border-amber-700/45 text-amber-300 hover:bg-amber-900/50 font-medium disabled:opacity-40"
        >
          <ShieldBan className="w-3.5 h-3.5" /> Bloquer
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onLock}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/70 border border-slate-500/45 text-slate-200 hover:bg-slate-700/70 font-medium disabled:opacity-40"
        >
          <Lock className="w-3.5 h-3.5" /> Verrouiller
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onBan}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-950/40 border border-red-700/45 text-red-300 hover:bg-red-900/55 font-medium disabled:opacity-40"
        >
          <Ban className="w-3.5 h-3.5" /> Bannir
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onRestore}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-700/45 text-emerald-300 hover:bg-emerald-900/55 font-medium disabled:opacity-40"
        >
          <Unlock className="w-3.5 h-3.5" /> Réactiver
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onDelete}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-700/80 text-white hover:bg-red-600 font-bold disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" /> Supprimer
        </button>
      </div>
    </div>
  );
}
