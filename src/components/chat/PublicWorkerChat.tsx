"use client";

import { useCallback, useEffect, useMemo, useState, FormEvent } from "react";
import { RefreshCw, Send, Pin, PinOff, MessageSquare, User, ExternalLink } from "lucide-react";
import Link from "next/link";
import {
  CRM_LOCAL_STORAGE_KEY,
  normalizeCrmData,
  type ChatMessage,
  type Team,
  type Worker,
} from "@/lib/crm-types";

import {
  AdminActionMenu,
  BulkSelectionBar,
  ModerationBadges,
  buildModerationActions,
} from "@/components/admin/AdminActionMenu";

interface PublicWorkerChatProps {
  /** Si fourni depuis le dashboard admin, permet une synchro immédiate */
  initialMessages?: ChatMessage[];
  initialWorkers?: Pick<Worker, "id" | "name" | "role" | "teamId" | "status">[];
  initialTeams?: Team[];
  onMessagesChange?: (messages: ChatMessage[]) => void;
  compact?: boolean;
  showPublicLink?: boolean;
  isAdmin?: boolean;
}

export default function PublicWorkerChat({
  initialMessages,
  initialWorkers,
  initialTeams,
  onMessagesChange,
  compact = false,
  showPublicLink = false,
  isAdmin = false,
}: PublicWorkerChatProps) {
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);
  const [fetchedMessages, setFetchedMessages] = useState<ChatMessage[] | null>(null);
  const [fetchedWorkers, setFetchedWorkers] = useState<
    Pick<Worker, "id" | "name" | "role" | "teamId" | "status">[] | null
  >(null);
  const [fetchedTeams, setFetchedTeams] = useState<Team[] | null>(null);

  const messages = useMemo(
    () => fetchedMessages ?? initialMessages ?? [],
    [fetchedMessages, initialMessages],
  );
  const workers = useMemo(
    () => fetchedWorkers ?? initialWorkers ?? [],
    [fetchedWorkers, initialWorkers],
  );
  const teams = useMemo(
    () => fetchedTeams ?? initialTeams ?? [],
    [fetchedTeams, initialTeams],
  );

  const [selectedWorkerId, setSelectedWorkerId] = useState<string>("");
  const [customName, setCustomName] = useState<string>("");
  const [customRole, setCustomRole] = useState<string>("Équipier");
  const [text, setText] = useState<string>("");
  const [pinNew, setPinNew] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(!initialMessages);
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const mirrorMessagesToLocalStorage = useCallback((nextMessages: ChatMessage[]) => {
    try {
      const raw = localStorage.getItem(CRM_LOCAL_STORAGE_KEY);
      const parsed = normalizeCrmData(raw ? JSON.parse(raw) : {});
      localStorage.setItem(
        CRM_LOCAL_STORAGE_KEY,
        JSON.stringify({ ...parsed, chatMessages: nextMessages }),
      );
    } catch {
      // Ignore localStorage quota / private mode errors
    }
  }, []);

  const loadFromServer = useCallback(async () => {
    const res = await fetch("/api/chat", { cache: "no-store" });
    if (!res.ok) throw new Error("Erreur serveur");
    const json = (await res.json()) as {
      chatMessages?: ChatMessage[];
      workers?: Pick<Worker, "id" | "name" | "role" | "teamId" | "status">[];
      teams?: Team[];
    };
    const nextMsgs = Array.isArray(json.chatMessages) ? json.chatMessages : [];
    setFetchedMessages(nextMsgs);
    if (Array.isArray(json.workers)) setFetchedWorkers(json.workers);
    if (Array.isArray(json.teams)) setFetchedTeams(json.teams);
    mirrorMessagesToLocalStorage(nextMsgs);
    onMessagesChange?.(nextMsgs);
  }, [mirrorMessagesToLocalStorage, onMessagesChange]);

  const fetchChat = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await loadFromServer();
    } catch {
      try {
        const raw = localStorage.getItem(CRM_LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = normalizeCrmData(JSON.parse(raw));
          setFetchedMessages(parsed.chatMessages);
          if (parsed.workers.length) setFetchedWorkers(parsed.workers);
          if (parsed.teams.length) setFetchedTeams(parsed.teams);
        }
      } catch {
        // ignore
      }
      setError("Synchronisation serveur indisponible (mode local affiché).");
    } finally {
      setLoading(false);
    }
  }, [loadFromServer]);

  useEffect(() => {
    if (initialMessages) return;
    let active = true;
    fetch("/api/chat", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Erreur serveur");
        return res.json() as Promise<{
          chatMessages?: ChatMessage[];
          workers?: Pick<Worker, "id" | "name" | "role" | "teamId" | "status">[];
          teams?: Team[];
        }>;
      })
      .then((json) => {
        if (!active) return;
        const nextMsgs = Array.isArray(json.chatMessages) ? json.chatMessages : [];
        setFetchedMessages(nextMsgs);
        if (Array.isArray(json.workers)) setFetchedWorkers(json.workers);
        if (Array.isArray(json.teams)) setFetchedTeams(json.teams);
        mirrorMessagesToLocalStorage(nextMsgs);
        onMessagesChange?.(nextMsgs);
      })
      .catch(() => {
        if (!active) return;
        try {
          const raw = localStorage.getItem(CRM_LOCAL_STORAGE_KEY);
          if (raw) {
            const parsed = normalizeCrmData(JSON.parse(raw));
            setFetchedMessages(parsed.chatMessages);
            if (parsed.workers.length) setFetchedWorkers(parsed.workers);
            if (parsed.teams.length) setFetchedTeams(parsed.teams);
          }
        } catch {
          // ignore
        }
        setError("Synchronisation serveur indisponible (mode local affiché).");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialMessages, mirrorMessagesToLocalStorage, onMessagesChange]);

  useEffect(() => {
    const timer = setInterval(() => {
      void loadFromServer().catch(() => {});
    }, 10_000);
    return () => clearInterval(timer);
  }, [loadFromServer]);

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.pinned).slice().reverse(),
    [messages],
  );

  const regularMessages = useMemo(
    () => messages.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [messages],
  );

  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const workerById = useMemo(() => {
    const map = new Map<string, Pick<Worker, "id" | "name" | "role" | "teamId" | "status">>();
    for (const w of workers) map.set(w.id, w);
    return map;
  }, [workers]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    const chosenWorker = selectedWorkerId ? workerById.get(selectedWorkerId) : undefined;
    const senderName = chosenWorker ? chosenWorker.name : customName.trim();
    const senderRole = chosenWorker ? chosenWorker.role : customRole.trim() || "Équipier";

    if (!senderName) {
      setError("Sélectionnez un équipier ou saisissez votre nom.");
      return;
    }

    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName,
          senderRole,
          workerId: chosenWorker?.id ?? "",
          text: trimmed,
          pinned: pinNew,
        }),
      });
      const json = (await res.json()) as { chatMessages?: ChatMessage[]; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Envoi impossible");
        return;
      }
      const nextMsgs = Array.isArray(json.chatMessages) ? json.chatMessages : messages;
      setFetchedMessages(nextMsgs);
      mirrorMessagesToLocalStorage(nextMsgs);
      onMessagesChange?.(nextMsgs);
      setText("");
      setPinNew(false);
    } catch {
      setError("Erreur réseau lors de l'envoi.");
    } finally {
      setSending(false);
    }
  };

  const handleTogglePin = async (msg: ChatMessage) => {
    try {
      const res = await fetch("/api/chat", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: msg.id, pinned: !msg.pinned }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { chatMessages?: ChatMessage[] };
      if (Array.isArray(json.chatMessages)) {
        setFetchedMessages(json.chatMessages);
        mirrorMessagesToLocalStorage(json.chatMessages);
        onMessagesChange?.(json.chatMessages);
      }
    } catch {
      // ignore
    }
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-[#4A2C20]/50 bg-[#130f0d] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#C59A4A]/15 border border-[#C59A4A]/30 flex items-center justify-center text-[#C59A4A]">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#E8D8B8] leading-tight">
              Chat Staff · La Cachette
            </h3>
            <p className="text-xs text-[#E8D8B8]/45">
              Canal interne équipe ({messages.length} message{messages.length > 1 ? "s" : ""})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {showPublicLink && (
            <Link
              href="/chat"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#4A2C20]/40 text-[#E8D8B8] hover:bg-[#4A2C20]/70 border border-[#C59A4A]/20 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#C59A4A]" />
              Ouvrir /chat
            </Link>
          )}
          <button
            type="button"
            onClick={() => void fetchChat()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#C59A4A]/15 text-[#C59A4A] hover:bg-[#C59A4A]/25 border border-[#C59A4A]/30 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
        </div>
      </div>

      {/* Messages épinglés en haut */}
      {pinnedMessages.length > 0 && (
        <div className="px-4 sm:px-6 py-3 bg-[#C59A4A]/10 border-b border-[#C59A4A]/25 space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold flex items-center gap-1.5">
            <Pin className="w-3 h-3" /> Messages épinglés ({pinnedMessages.length})
          </p>
          {pinnedMessages.map((msg) => (
            <div
              key={`pin-${msg.id}`}
              className="flex items-start justify-between gap-3 bg-[#130f0d]/80 border border-[#C59A4A]/30 rounded-xl px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#C59A4A]">
                  {msg.senderName} <span className="text-[#E8D8B8]/40 font-normal">· {msg.senderRole}</span>
                </p>
                <p className="text-sm text-[#E8D8B8] break-words mt-0.5">{msg.text}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleTogglePin(msg)}
                title="Désépingler"
                className="text-[#C59A4A]/70 hover:text-[#C59A4A] p-1 flex-shrink-0"
              >
                <PinOff className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Fil de messages */}
      <div
        className={`p-4 sm:p-6 space-y-3 overflow-y-auto ${
          compact ? "max-h-[360px]" : "min-h-[320px] max-h-[55vh]"
        }`}
      >
        {isAdmin && selectedMsgIds.length > 0 && (
          <BulkSelectionBar
            count={selectedMsgIds.length}
            label="message(s)"
            onClear={() => setSelectedMsgIds([])}
            onBlock={() => {
              const next = messages.map((m) =>
                selectedMsgIds.includes(m.id) ? { ...m, blocked: true } : m,
              );
              setFetchedMessages(next);
              mirrorMessagesToLocalStorage(next);
              onMessagesChange?.(next);
              setSelectedMsgIds([]);
            }}
            onLock={() => {
              const next = messages.map((m) =>
                selectedMsgIds.includes(m.id) ? { ...m, locked: true } : m,
              );
              setFetchedMessages(next);
              mirrorMessagesToLocalStorage(next);
              onMessagesChange?.(next);
              setSelectedMsgIds([]);
            }}
            onBan={() => {
              const next = messages.map((m) =>
                selectedMsgIds.includes(m.id) ? { ...m, banned: true } : m,
              );
              setFetchedMessages(next);
              mirrorMessagesToLocalStorage(next);
              onMessagesChange?.(next);
              setSelectedMsgIds([]);
            }}
            onRestore={() => {
              const next = messages.map((m) =>
                selectedMsgIds.includes(m.id)
                  ? { ...m, blocked: false, locked: false, banned: false }
                  : m,
              );
              setFetchedMessages(next);
              mirrorMessagesToLocalStorage(next);
              onMessagesChange?.(next);
              setSelectedMsgIds([]);
            }}
            onDelete={() => {
              if (!confirm(`Supprimer ${selectedMsgIds.length} message(s) sélectionné(s) ?`)) return;
              const next = messages.filter((m) => !selectedMsgIds.includes(m.id));
              setFetchedMessages(next);
              mirrorMessagesToLocalStorage(next);
              onMessagesChange?.(next);
              setSelectedMsgIds([]);
            }}
          />
        )}
        {regularMessages.length === 0 ? (
          <div className="text-center py-10 text-[#E8D8B8]/40 text-sm">
            Aucun message pour le moment. Lancez la discussion avec l&apos;équipe !
          </div>
        ) : (
          regularMessages.map((msg) => {
            const w = msg.workerId ? workerById.get(msg.workerId) : undefined;
            const team = w ? teamById.get(w.teamId) : undefined;
            const isChecked = selectedMsgIds.includes(msg.id);
            const commitMsgs = (next: ChatMessage[]) => {
              setFetchedMessages(next);
              mirrorMessagesToLocalStorage(next);
              onMessagesChange?.(next);
            };
            return (
              <div
                key={msg.id}
                className={`bg-[#0F0D0A] border rounded-xl px-4 py-3 flex flex-wrap items-start justify-between gap-3 ${
                  isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/50"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {isAdmin && (
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setSelectedMsgIds((prev) =>
                          prev.includes(msg.id)
                            ? prev.filter((id) => id !== msg.id)
                            : [...prev, msg.id],
                        )
                      }
                      aria-label={`Sélectionner le message de ${msg.senderName}`}
                      className="mt-1 accent-[#C59A4A] shrink-0 cursor-pointer"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-sm font-semibold text-[#E8D8B8]">{msg.senderName}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4A2C20]/50 text-[#C59A4A]">
                        {msg.senderRole}
                      </span>
                      {team && (
                        <span
                          className="text-[10px] px-2 py-0.5 rounded-full font-medium text-[#171310]"
                          style={{ backgroundColor: team.color || "#C59A4A" }}
                        >
                          {team.name}
                        </span>
                      )}
                      <ModerationBadges flags={msg} />
                      <span className="text-[11px] text-[#E8D8B8]/35 ml-auto">
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#E8D8B8]/90 whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(msg)}
                    title={msg.pinned ? "Désépingler" : "Épingler en haut"}
                    className={`p-1.5 rounded-lg transition-colors flex-shrink-0 ${
                      msg.pinned
                        ? "text-[#C59A4A] bg-[#C59A4A]/15"
                        : "text-[#E8D8B8]/25 hover:text-[#C59A4A] hover:bg-[#4A2C20]/30"
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  {isAdmin && (
                    <AdminActionMenu
                      actions={buildModerationActions({
                        flags: msg,
                        onView: () =>
                          alert(`Message de ${msg.senderName} (${msg.senderRole})\n\n${msg.text}`),
                        onEdit: () => {
                          const nextText = prompt("Modifier le message :", msg.text);
                          if (nextText === null) return;
                          commitMsgs(
                            messages.map((m) =>
                              m.id === msg.id ? { ...m, text: nextText.trim() || m.text } : m,
                            ),
                          );
                        },
                        onDelete: () => {
                          if (!confirm(`Supprimer le message de ${msg.senderName} ?`)) return;
                          commitMsgs(messages.filter((m) => m.id !== msg.id));
                        },
                        onToggleBlock: () =>
                          commitMsgs(
                            messages.map((m) =>
                              m.id === msg.id ? { ...m, blocked: !m.blocked } : m,
                            ),
                          ),
                        onToggleLock: () =>
                          commitMsgs(
                            messages.map((m) =>
                              m.id === msg.id ? { ...m, locked: !m.locked } : m,
                            ),
                          ),
                        onToggleBan: () =>
                          commitMsgs(
                            messages.map((m) =>
                              m.id === msg.id ? { ...m, banned: !m.banned } : m,
                            ),
                          ),
                      })}
                    />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Formulaire d'envoi mobile-first */}
      <form
        onSubmit={handleSend}
        className="p-4 sm:p-5 border-t border-[#4A2C20]/50 bg-[#130f0d] space-y-3"
      >
        {error && (
          <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/50 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] text-[#E8D8B8]/50 mb-1">
              Je suis (équipier enregistré)
            </label>
            <div className="relative">
              <User className="w-3.5 h-3.5 text-[#C59A4A]/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <select
                value={selectedWorkerId}
                onChange={(e) => setSelectedWorkerId(e.target.value)}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#E8D8B8] focus:border-[#C59A4A] outline-none"
              >
                <option value="">Saisie libre ci-contre…</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!selectedWorkerId && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#E8D8B8]/50 mb-1">Votre nom</label>
                <input
                  type="text"
                  placeholder="Ex: Paul K."
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#E8D8B8]/50 mb-1">Poste / Rôle</label>
                <input
                  type="text"
                  placeholder="Serveur"
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] outline-none"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            placeholder="Écrire un message à toute l'équipe..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/25 focus:border-[#C59A4A] outline-none"
          />
          <div className="flex items-center justify-between sm:justify-end gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#E8D8B8]/60 cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={pinNew}
                onChange={(e) => setPinNew(e.target.checked)}
                className="accent-[#C59A4A]"
              />
              Épingler
            </label>
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              <Send className="w-4 h-4" />
              {sending ? "Envoi…" : "Envoyer"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
