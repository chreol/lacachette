"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  LayoutDashboard,
  UtensilsCrossed,
  Music,
  ImageIcon,
  Settings,
  Users,
  MessageSquare,
  MessageCircle,
  ShoppingBag,
  Bell,
  Check,
  RotateCcw,
} from "lucide-react";

const TRAIL_STORAGE_KEY = "lacachette_admin_trail_v1";

interface TrailEntry {
  href: string;
  label: string;
  at: string;
}

const ADMIN_NODES = [
  { href: "/admin", label: "Réservations", icon: CalendarDays },
  { href: "/admin/commandes", label: "Commandes Clients", icon: ShoppingBag },
  { href: "/admin/crm", label: "CRM Équipes", icon: LayoutDashboard },
  { href: "/admin/carte", label: "La Carte", icon: UtensilsCrossed },
  { href: "/admin/soirees", label: "Soirées", icon: Music },
  { href: "/admin/medias", label: "Images", icon: ImageIcon },
  { href: "/admin/site", label: "Contenu Site", icon: Settings },
  { href: "/admin/users", label: "Personnel", icon: Users },
  { href: "/chat", label: "Chat Staff", icon: MessageSquare },
  { href: "/avis-chat", label: "Chat Public", icon: MessageCircle },
];

export default function AdminActivityBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [trail, setTrail] = useState<TrailEntry[]>([]);
  const [newMessageAlert, setNewMessageAlert] = useState<string | null>(null);
  const prevCountsRef = useRef<{ staff: number; visitor: number } | null>(null);

  // Ne pas afficher sur la page de login
  const isLogin = pathname === "/admin/login";

  // Polling notifications nouveaux messages (Chat Staff + Chat Public) + auto-refresh
  useEffect(() => {
    if (isLogin) return;
    let active = true;
    const poll = async () => {
      try {
        const [rStaff, rVis] = await Promise.all([
          fetch("/api/chat", { cache: "no-store" }),
          fetch("/api/visitor-chat", { cache: "no-store" }),
        ]);
        const jStaff = rStaff.ok ? ((await rStaff.json()) as { chatMessages?: unknown[] }) : {};
        const jVis = rVis.ok ? ((await rVis.json()) as { messages?: unknown[] }) : {};
        const staffLen = Array.isArray(jStaff.chatMessages) ? jStaff.chatMessages.length : 0;
        const visLen = Array.isArray(jVis.messages) ? jVis.messages.length : 0;
        if (!active) return;

        if (prevCountsRef.current !== null) {
          if (staffLen > prevCountsRef.current.staff) {
            setNewMessageAlert("Nouveau message dans le Chat Staff !");
            router.refresh();
          } else if (visLen > prevCountsRef.current.visitor) {
            setNewMessageAlert("Nouveau message dans le Chat Public !");
            router.refresh();
          }
        }
        prevCountsRef.current = { staff: staffLen, visitor: visLen };
      } catch {
        // ignore polling error
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 10_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isLogin, router]);

  // Charger puis mettre à jour la trace de parcours dans sessionStorage
  useEffect(() => {
    if (isLogin || !pathname) return;
    const matched = ADMIN_NODES.find((n) => n.href === pathname);
    const label = matched?.label ?? pathname;

    let current: TrailEntry[] = [];
    try {
      const raw = sessionStorage.getItem(TRAIL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) current = parsed as TrailEntry[];
      }
    } catch {
      current = [];
    }

    const last = current[current.length - 1];
    const next =
      last?.href === pathname
        ? current
        : [
            ...current.slice(-14),
            {
              href: pathname,
              label,
              at: new Date().toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit",
              }),
            },
          ];

    try {
      sessionStorage.setItem(TRAIL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }

    const id = requestAnimationFrame(() => {
      setTrail(next);
    });
    return () => cancelAnimationFrame(id);
  }, [pathname, isLogin]);

  const visitedSet = useMemo(() => new Set(trail.map((t) => t.href)), [trail]);

  const visitedCount = useMemo(
    () => ADMIN_NODES.filter((n) => visitedSet.has(n.href)).length,
    [visitedSet],
  );

  const progressPct = Math.round((visitedCount / ADMIN_NODES.length) * 100);

  const handleResetTrail = () => {
    const matched = ADMIN_NODES.find((n) => n.href === pathname);
    const resetEntry: TrailEntry[] = pathname
      ? [
          {
            href: pathname,
            label: matched?.label ?? pathname,
            at: new Date().toLocaleTimeString("fr-FR", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          },
        ]
      : [];
    try {
      sessionStorage.setItem(TRAIL_STORAGE_KEY, JSON.stringify(resetEntry));
    } catch {
      // ignore
    }
    setTrail(resetEntry);
  };

  if (isLogin) return null;

  return (
    <aside
      aria-label="Activity Bar Administration"
      className={`hidden md:flex flex-col sticky top-20 self-start ml-3 my-4 rounded-3xl bg-[#130f0d]/95 border border-[#4A2C20]/60 shadow-2xl shadow-black/50 backdrop-blur-md transition-all duration-300 z-40 ${
        expanded ? "w-56 p-3" : "w-14 py-3 px-2 items-center"
      }`}
    >
      {/* Toggle collapse/expand (< / >) */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        title={expanded ? "Réduire l'Activity Bar" : "Déplier l'Activity Bar & parcours"}
        className={`h-8 rounded-xl text-[#E8D8B8]/60 hover:text-[#C59A4A] hover:bg-[#4A2C20]/30 flex items-center justify-center transition-colors ${
          expanded ? "w-full justify-between px-2.5" : "w-9"
        }`}
      >
        {expanded && (
          <span className="text-[11px] uppercase tracking-widest text-[#C59A4A] font-semibold">
            Parcours · {progressPct}%
          </span>
        )}
        {expanded ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </button>

      {newMessageAlert && (
        <button
          type="button"
          onClick={() => setNewMessageAlert(null)}
          title={newMessageAlert}
          className="mt-2 px-2 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] flex items-center gap-1.5 animate-pulse"
        >
          <Bell className="w-3.5 h-3.5 flex-shrink-0" />
          {expanded && <span className="truncate">{newMessageAlert}</span>}
        </button>
      )}

      {/* Bouton circulaire + rapide (style Reel) */}
      <div className="relative my-3 w-full flex justify-center">
        <button
          type="button"
          onClick={() => setQuickMenuOpen((v) => !v)}
          title="Actions rapides"
          className="w-10 h-10 rounded-full bg-[#E8D8B8] text-[#171310] hover:bg-[#C59A4A] shadow-lg flex items-center justify-center transition-colors"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>

        {quickMenuOpen && (
          <div className="absolute left-14 top-0 w-52 bg-[#1a1614] border border-[#C59A4A]/40 rounded-2xl p-2 shadow-2xl z-50 space-y-1">
            <p className="text-[10px] uppercase tracking-wider text-[#C59A4A] px-2.5 py-1">
              Accès rapide
            </p>
            <Link
              href="/admin/crm"
              onClick={() => setQuickMenuOpen(false)}
              className="block px-2.5 py-2 rounded-xl text-xs text-[#E8D8B8] hover:bg-[#4A2C20]/50"
            >
              + Gérer Planning &amp; Plaintes
            </Link>
            <Link
              href="/admin"
              onClick={() => setQuickMenuOpen(false)}
              className="block px-2.5 py-2 rounded-xl text-xs text-[#E8D8B8] hover:bg-[#4A2C20]/50"
            >
              Voir les Réservations
            </Link>
            <Link
              href="/chat"
              target="_blank"
              onClick={() => setQuickMenuOpen(false)}
              className="block px-2.5 py-2 rounded-xl text-xs text-[#E8D8B8] hover:bg-[#4A2C20]/50"
            >
              Ouvrir Chat Staff
            </Link>
          </div>
        )}
      </div>

      {/* Barre de progression globale du parcours */}
      {expanded && (
        <div className="mb-3 px-1 space-y-1">
          <div className="h-1.5 rounded-full bg-[#0F0D0A] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#C59A4A] to-emerald-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-[10px] text-[#E8D8B8]/45">
            {visitedCount}/{ADMIN_NODES.length} sections visitées
          </p>
        </div>
      )}

      {/* Liste des sections avec position exacte & état de visite */}
      <nav className="flex flex-col gap-1.5 w-full">
        {ADMIN_NODES.map(({ href, label, icon: Icon }) => {
          const isCurrent = pathname === href;
          const isVisited = visitedSet.has(href);

          return (
            <Link
              key={href}
              href={href}
              title={expanded ? undefined : `${label}${isCurrent ? " (actuel)" : isVisited ? " (visité)" : ""}`}
              className={`relative flex items-center rounded-xl transition-all ${
                expanded ? "gap-2.5 px-2.5 py-2" : "w-10 h-10 justify-center mx-auto"
              } ${
                isCurrent
                  ? "bg-[#C59A4A] text-[#171310] font-bold shadow"
                  : isVisited
                    ? "text-[#E8D8B8] bg-[#4A2C20]/25 hover:bg-[#4A2C20]/50"
                    : "text-[#E8D8B8]/45 hover:text-[#E8D8B8] hover:bg-[#4A2C20]/25"
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {expanded && <span className="text-xs truncate flex-1">{label}</span>}

              {/* Indicateur de trace : actuel (point sombre/or) ou déjà visité (check émeraude) */}
              {!isCurrent && isVisited && (
                <span
                  className={
                    expanded
                      ? "text-emerald-400"
                      : "absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 text-[#0F0D0A] flex items-center justify-center"
                  }
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Historique récent du parcours (quand déplié) */}
      {expanded && trail.length > 0 && (
        <div className="mt-4 pt-3 border-t border-[#4A2C20]/50 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] uppercase tracking-wider text-[#E8D8B8]/45">
              Trace récente
            </span>
            <button
              type="button"
              onClick={handleResetTrail}
              title="Réinitialiser la trace"
              className="text-[#E8D8B8]/40 hover:text-[#C59A4A]"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
          <ol className="space-y-1 max-h-36 overflow-y-auto pr-1">
            {trail
              .slice(-5)
              .reverse()
              .map((entry, idx) => (
                <li
                  key={`${entry.href}-${idx}`}
                  className="flex items-center justify-between text-[11px] px-1.5 py-1 rounded-lg bg-[#0F0D0A]/80"
                >
                  <span className="text-[#E8D8B8]/80 truncate">{entry.label}</span>
                  <span className="text-[10px] text-[#C59A4A]/70 ml-2 flex-shrink-0">
                    {entry.at}
                  </span>
                </li>
              ))}
          </ol>
        </div>
      )}
    </aside>
  );
}
