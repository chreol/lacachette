"use client";

import { useCallback, useEffect, useState, FormEvent } from "react";
import {
  ShoppingBag,
  Phone,
  Truck,
  CreditCard,
  Send,
  RefreshCw,
  ImageIcon,
  Hash,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Camera,
  Copy,
  Check,
  Search,
  Link2,
  X,
  KeyRound,
} from "lucide-react";
import QrScannerModal from "@/components/admin/QrScannerModal";
import {
  AdminActionMenu,
  BulkSelectionBar,
  ModerationBadges,
  buildModerationActions,
} from "@/components/admin/AdminActionMenu";
import {
  formatMemberNumber,
  type CustomerReward,
  type LoyaltyOrder,
  type OrderStatus,
} from "@/lib/crm-types";

const STATUS_OPTIONS: OrderStatus[] = [
  "en_attente",
  "en_préparation",
  "prête",
  "livrée",
  "payée",
  "annulée",
];

interface PublicCustomerSummary {
  id: string;
  uuid?: string;
  memberNumber?: number;
  name: string;
  email: string;
  phone: string;
  qrCodeToken: string;
  points: number;
  totalPointsEarned?: number;
  totalSpentFcfa: number;
  rewardsClaimed: CustomerReward[];
  referralsCount?: number;
  referralPointsEarned?: number;
  referredByCode?: string;
  createdAt?: string;
  blocked?: boolean;
  locked?: boolean;
  banned?: boolean;
}

export default function OrdersAdmin() {
  const [orders, setOrders] = useState<LoyaltyOrder[]>([]);
  const [customers, setCustomers] = useState<PublicCustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [replyByOrder, setReplyByOrder] = useState<Record<string, string>>({});
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<LoyaltyOrder | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [modBusy, setModBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Formulaire nouvelle commande manuelle par QR
  const [qrInput, setQrInput] = useState("");
  const [qrAmount, setQrAmount] = useState("");
  const [qrSummary, setQrSummary] = useState("");
  const [qrReceiptRef, setQrReceiptRef] = useState("");
  const [qrSubmitting, setQrSubmitting] = useState(false);

  // Scanner caméra + fiche client instantanée
  const [scannerMode, setScannerMode] = useState<
    null | { kind: "lookup" } | { kind: "manual" } | { kind: "order"; orderId: string }
  >(null);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupCustomer, setLookupCustomer] = useState<PublicCustomerSummary | null>(null);
  const [lookupOrdersCount, setLookupOrdersCount] = useState<number>(0);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [copiedInfo, setCopiedInfo] = useState(false);

  // Rattachement 1-clic sur commande existante
  const [attachOrderId, setAttachOrderId] = useState<string | null>(null);
  const [attachInput, setAttachInput] = useState<string>("");
  const [attachBusyId, setAttachBusyId] = useState<string | null>(null);
  const [showCustomersList, setShowCustomersList] = useState(false);
  const [sendingResetId, setSendingResetId] = useState<string | null>(null);
  const [lastResetResult, setLastResetResult] = useState<{
    name: string;
    email: string;
    phone: string;
    tempPassword: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const showToast = useCallback((text: string, type: "ok" | "err" = "ok") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5500);
  }, []);

  const moderateItems = async (
    target: "customers" | "orders",
    ids: string[],
    op:
      | "block"
      | "unblock"
      | "lock"
      | "unlock"
      | "ban"
      | "unban"
      | "restore"
      | "delete"
      | "edit",
    patch?: { name?: string; phone?: string; email?: string; itemsSummary?: string },
  ) => {
    if (ids.length === 0) return;
    setModBusy(true);
    try {
      const res = await fetch("/api/loyalty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "admin_bulk_moderate", target, ids, op, patch }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        orders?: LoyaltyOrder[];
        customers?: PublicCustomerSummary[];
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error ?? "Action refusée (droits Admin requis).", "err");
        return;
      }
      if (json.orders) setOrders(json.orders);
      if (json.customers) setCustomers(json.customers);
      if (target === "orders") setSelectedOrderIds([]);
      if (target === "customers") setSelectedCustomerIds([]);
      showToast(`Action « ${op} » appliquée (${ids.length}).`, "ok");
    } finally {
      setModBusy(false);
    }
  };

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/loyalty?scope=admin", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        orders?: LoyaltyOrder[];
        customers?: PublicCustomerSummary[];
      };
      if (Array.isArray(json.orders)) setOrders(json.orders);
      if (Array.isArray(json.customers)) setCustomers(json.customers);
      setNowMs(Date.now());
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/loyalty?scope=admin", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { orders?: LoyaltyOrder[]; customers?: PublicCustomerSummary[] } | null) => {
        if (!active || !json) return;
        if (Array.isArray(json.orders)) setOrders(json.orders);
        if (Array.isArray(json.customers)) setCustomers(json.customers);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    const timer = setInterval(() => {
      void loadOrders();
    }, 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadOrders]);

  const performLookup = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) return;
      setLookupLoading(true);
      setCopiedInfo(false);
      try {
        const res = await fetch(`/api/loyalty?scope=lookup&q=${encodeURIComponent(q)}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as {
          customer?: PublicCustomerSummary;
          ordersCount?: number;
          error?: string;
        };
        if (!res.ok || !json.customer) {
          setLookupCustomer(null);
          showToast(json.error ?? "Client introuvable.", "err");
          return;
        }
        setLookupCustomer(json.customer);
        setLookupOrdersCount(json.ordersCount ?? 0);
        setLookupQuery(json.customer.qrCodeToken);
        setQrInput(json.customer.qrCodeToken);
      } catch {
        showToast("Erreur réseau lors de la recherche client.", "err");
      } finally {
        setLookupLoading(false);
      }
    },
    [showToast],
  );

  const handleCopyCustomerInfo = async () => {
    if (!lookupCustomer) return;
    const info = [
      `Client : ${lookupCustomer.name} (${formatMemberNumber(lookupCustomer.memberNumber)})`,
      `Token QR : ${lookupCustomer.qrCodeToken}`,
      `Tél : ${lookupCustomer.phone}`,
      `Email : ${lookupCustomer.email}`,
      `Points disponibles : ${lookupCustomer.points} pts`,
      `Total collecté : ${lookupCustomer.totalPointsEarned ?? lookupCustomer.points} pts`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(info);
      setCopiedInfo(true);
      setTimeout(() => setCopiedInfo(false), 2500);
      showToast("Informations client copiées !", "ok");
    } catch {
      showToast("Impossible de copier automatiquement.", "err");
    }
  };

  const handleSendPasswordReset = async (customer: PublicCustomerSummary) => {
    const ok = window.confirm(
      `Générer et envoyer en 1 clic un nouveau mot de passe temporaire à ${customer.name} (${customer.email}) ?`,
    );
    if (!ok) return;
    setSendingResetId(customer.id);
    try {
      const res = await fetch("/api/loyalty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "admin_send_password_reset", customerId: customer.id }),
      });
      const json = (await res.json()) as {
        message?: string;
        tempPassword?: string;
        email?: string;
        phone?: string;
        name?: string;
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error ?? "Impossible d'envoyer le mot de passe.", "err");
        return;
      }
      if (json.tempPassword) {
        setLastResetResult({
          name: json.name ?? customer.name,
          email: json.email ?? customer.email,
          phone: json.phone ?? customer.phone,
          tempPassword: json.tempPassword,
        });
      }
      showToast(json.message ?? "Mot de passe temporaire envoyé !", "ok");
    } catch {
      showToast("Erreur réseau lors de l'envoi du mot de passe.", "err");
    } finally {
      setSendingResetId(null);
    }
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    if (status === "payée") {
      const ok = window.confirm(
        "Double check : confirmez-vous la réception effective du paiement pour créditer les points fidélité ?",
      );
      if (!ok) return;
    }
    const res = await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_order_status", orderId, status }),
    });
    const json = (await res.json()) as { orders?: LoyaltyOrder[]; error?: string };
    if (!res.ok) {
      showToast(json.error ?? "Erreur mise à jour statut", "err");
      return;
    }
    if (json.orders) setOrders(json.orders);
    showToast(
      status === "payée"
        ? "Commande marquée payée — points fidélité crédités au client !"
        : `Statut mis à jour : ${status}`,
      "ok",
    );
  };

  const handleManualQrAttach = async (e: FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim() || !qrAmount || !qrSummary.trim()) return;
    const confirmed = window.confirm(
      `Double check : rattacher ${Number(qrAmount).toLocaleString("fr-FR")} FCFA (${qrSummary.trim()}) au client "${qrInput.trim()}" et créditer les points immédiatement ?`,
    );
    if (!confirmed) return;

    setQrSubmitting(true);
    try {
      const res = await fetch("/api/loyalty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual_qr_order",
          qrInput: qrInput.trim(),
          amountFcfa: Number(qrAmount),
          itemsSummary: qrSummary.trim(),
          receiptRef: qrReceiptRef.trim(),
        }),
      });
      const json = (await res.json()) as {
        order?: LoyaltyOrder;
        orders?: LoyaltyOrder[];
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error ?? "Impossible de rattacher le ticket.", "err");
        return;
      }
      if (json.orders) setOrders(json.orders);
      setQrInput("");
      setQrAmount("");
      setQrSummary("");
      setQrReceiptRef("");
      showToast(
        `Ticket rattaché à ${json.order?.customerName ?? "client"} (+${json.order?.pointsEarned ?? 0} pts crédités, vérifié).`,
        "ok",
      );
      if (lookupCustomer) {
        void performLookup(lookupCustomer.qrCodeToken);
      }
    } finally {
      setQrSubmitting(false);
    }
  };

  const handleAttachCardToOrder = async (order: LoyaltyOrder, rawQrOrPhone: string) => {
    const target = rawQrOrPhone.trim();
    if (!target) {
      showToast("Sélectionnez ou scannez un client.", "err");
      return;
    }
    const ok = window.confirm(
      `Double check : rattacher la carte "${target}" à la commande ${order.amountFcfa.toLocaleString("fr-FR")} FCFA (${order.itemsSummary}) ?`,
    );
    if (!ok) return;

    setAttachBusyId(order.id);
    try {
      const res = await fetch("/api/loyalty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attach_card_to_order",
          orderId: order.id,
          qrInput: target,
        }),
      });
      const json = (await res.json()) as {
        orders?: LoyaltyOrder[];
        customers?: PublicCustomerSummary[];
        customer?: PublicCustomerSummary;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error ?? "Rattachement impossible.", "err");
        return;
      }
      if (json.orders) setOrders(json.orders);
      if (json.customers) setCustomers(json.customers);
      if (json.customer && lookupCustomer?.id === json.customer.id) {
        setLookupCustomer(json.customer);
      }
      setAttachOrderId(null);
      setAttachInput("");
      showToast(json.message ?? "Carte rattachée avec succès !", "ok");
    } finally {
      setAttachBusyId(null);
    }
  };

  const handleSendNote = async (e: FormEvent, orderId: string) => {
    e.preventDefault();
    const text = (replyByOrder[orderId] ?? "").trim();
    if (!text) return;
    const res = await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_order_support_note", orderId, text }),
    });
    const json = (await res.json()) as { orders?: LoyaltyOrder[] };
    if (res.ok && json.orders) {
      setOrders(json.orders);
      setReplyByOrder((prev) => ({ ...prev, [orderId]: "" }));
    }
  };

  const handleQrDecoded = (decoded: string) => {
    const mode = scannerMode;
    setScannerMode(null);
    if (!mode) return;
    if (mode.kind === "lookup") {
      setLookupQuery(decoded);
      void performLookup(decoded);
    } else if (mode.kind === "manual") {
      setQrInput(decoded);
      void performLookup(decoded);
    } else if (mode.kind === "order") {
      const order = orders.find((o) => o.id === mode.orderId);
      setAttachOrderId(mode.orderId);
      setAttachInput(decoded);
      if (order) {
        void handleAttachCardToOrder(order, decoded);
      }
    }
  };

  const filtered = orders.filter((o) => statusFilter === "all" || o.status === statusFilter);

  if (loading) {
    return <div className="py-16 text-center text-sm text-[#E8D8B8]/50">Chargement des commandes…</div>;
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm border flex items-center justify-between gap-2 ${
            toast.type === "err"
              ? "bg-red-950/60 border-red-700/60 text-red-200"
              : "bg-emerald-950/50 border-emerald-700/50 text-emerald-300"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── BLOC 1 : SCANNER CAMÉRA QR + CONSULTATION INSTANTANÉE DES POINTS ── */}
      <div className="bg-[#1a1614] border border-[#C59A4A]/40 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#C59A4A] text-xs font-bold uppercase tracking-wider">
            <Search className="w-4 h-4" /> Consulter les points &amp; Scanner la carte QR client
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustomersList((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F0D0A] border border-[#C59A4A]/40 text-xs font-semibold text-[#E8D8B8] hover:border-[#C59A4A]"
            >
              Inscrits : <strong className="text-[#C59A4A]">{customers.length}</strong>{" "}
              {showCustomersList ? "▲" : "▼"}
            </button>
            <button
              type="button"
              onClick={() => setScannerMode({ kind: "lookup" })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] text-xs font-bold hover:opacity-90"
            >
              <Camera className="w-4 h-4" /> Scanner QR (Caméra)
            </button>
          </div>
        </div>

        {/* Liste complète des clients inscrits (Admin & Staff) */}
        {showCustomersList && (
          <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-xl p-3 space-y-2 max-h-96 overflow-y-auto">
            <BulkSelectionBar
              count={selectedCustomerIds.length}
              label="client(s)"
              busy={modBusy}
              onClear={() => setSelectedCustomerIds([])}
              onBlock={() => void moderateItems("customers", selectedCustomerIds, "block")}
              onLock={() => void moderateItems("customers", selectedCustomerIds, "lock")}
              onBan={() => void moderateItems("customers", selectedCustomerIds, "ban")}
              onRestore={() => void moderateItems("customers", selectedCustomerIds, "restore")}
              onDelete={() => {
                if (!confirm(`Supprimer ${selectedCustomerIds.length} client(s) sélectionné(s) ?`)) return;
                void moderateItems("customers", selectedCustomerIds, "delete");
              }}
            />
            {customers.length === 0 ? (
              <p className="text-xs text-[#E8D8B8]/45 text-center py-4">
                Aucun client inscrit pour le moment.
              </p>
            ) : (
              customers
                .slice()
                .sort((a, b) => (a.memberNumber ?? 0) - (b.memberNumber ?? 0))
                .map((c, idx) => {
                  const isChecked = selectedCustomerIds.includes(c.id);
                  return (
                  <div
                    key={c.id}
                    className={`flex flex-wrap items-center justify-between gap-2 bg-[#1a1614] border rounded-xl px-3 py-2 text-xs ${
                      isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setSelectedCustomerIds((prev) =>
                          prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id],
                        )
                      }
                      aria-label={`Sélectionner ${c.name}`}
                      className="accent-[#C59A4A] shrink-0 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-[#E8D8B8] truncate">
                          <span className="text-[#C59A4A] font-mono mr-1.5">
                            {formatMemberNumber(c.memberNumber, idx + 1)}
                          </span>
                          {c.name}
                        </p>
                        <ModerationBadges flags={c} />
                      </div>
                      <p className="text-[11px] text-[#E8D8B8]/60 truncate">
                        {c.phone} · {c.email} ·{" "}
                        <span className="font-mono text-[#C59A4A]/80">{c.qrCodeToken}</span>
                      </p>
                      {(c.referralsCount || c.referredByCode) && (
                        <p className="text-[10px] text-emerald-400">
                          {c.referralsCount ? `Parrainages : ${c.referralsCount} (+${c.referralPointsEarned ?? 0} pts)` : ""}
                          {c.referralsCount && c.referredByCode ? " · " : ""}
                          {c.referredByCode ? `Invité par ${c.referredByCode}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className="font-bold text-[#C59A4A]">{c.points} pts</span>
                      <button
                        type="button"
                        disabled={sendingResetId === c.id}
                        onClick={() => void handleSendPasswordReset(c)}
                        title="Renvoyer un mot de passe temporaire en 1 clic"
                        className="px-2 py-1 rounded-lg bg-amber-950/50 border border-amber-700/40 text-[11px] text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3 h-3" />
                        {sendingResetId === c.id ? "…" : "MDP"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void performLookup(c.qrCodeToken)}
                        className="px-2.5 py-1 rounded-lg bg-[#4A2C20]/60 text-[11px] text-[#E8D8B8] hover:bg-[#C59A4A] hover:text-[#171310]"
                      >
                        Fiche
                      </button>
                      <AdminActionMenu
                        actions={buildModerationActions({
                          flags: c,
                          onView: () => void performLookup(c.qrCodeToken),
                          onEdit: () => {
                            const nextName = prompt("Modifier le nom du client :", c.name);
                            if (nextName === null) return;
                            const nextPhone = prompt("Modifier le téléphone :", c.phone);
                            if (nextPhone === null) return;
                            void moderateItems("customers", [c.id], "edit", {
                              name: nextName.trim() || c.name,
                              phone: nextPhone.trim() || c.phone,
                            });
                          },
                          onDelete: () => {
                            if (!confirm(`Supprimer le client ${c.name} ?`)) return;
                            void moderateItems("customers", [c.id], "delete");
                          },
                          onToggleBlock: () =>
                            void moderateItems("customers", [c.id], c.blocked ? "unblock" : "block"),
                          onToggleLock: () =>
                            void moderateItems("customers", [c.id], c.locked ? "unlock" : "lock"),
                          onToggleBan: () =>
                            void moderateItems("customers", [c.id], c.banned ? "unban" : "ban"),
                        })}
                      />
                    </div>
                  </div>
                  );
                })
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void performLookup(lookupQuery);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            placeholder="Rechercher par nom, #011020260001, téléphone, email ou token QR..."
            value={lookupQuery}
            onChange={(e) => setLookupQuery(e.target.value)}
            className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
          />
          <button
            type="submit"
            disabled={lookupLoading || !lookupQuery.trim()}
            className="px-4 py-2 rounded-xl bg-[#4A2C20]/70 border border-[#C59A4A]/35 text-xs font-semibold text-[#C59A4A] hover:bg-[#4A2C20] disabled:opacity-40"
          >
            {lookupLoading ? "Recherche…" : "Consulter points"}
          </button>
        </form>

        {/* Suggestions instantanées pendant la saisie dans la barre de recherche */}
        {lookupQuery.trim().length > 0 &&
          (!lookupCustomer ||
            lookupQuery.trim().toLowerCase() !== lookupCustomer.qrCodeToken.toLowerCase()) && (() => {
            const ql = lookupQuery.trim().toLowerCase();
            const matches = customers
              .filter(
                (c) =>
                  c.name.toLowerCase().includes(ql) ||
                  c.phone.toLowerCase().includes(ql) ||
                  c.email.toLowerCase().includes(ql) ||
                  c.qrCodeToken.toLowerCase().includes(ql) ||
                  formatMemberNumber(c.memberNumber).toLowerCase().includes(ql),
              )
              .slice(0, 6);
            if (matches.length === 0) return null;
            return (
              <div className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl divide-y divide-[#4A2C20]/40 overflow-hidden">
                {matches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void performLookup(m.qrCodeToken)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-[#4A2C20]/30 flex items-center justify-between gap-2"
                  >
                    <span className="truncate text-[#E8D8B8]">
                      <span className="font-mono text-[#C59A4A] mr-1.5">
                        {formatMemberNumber(m.memberNumber)}
                      </span>
                      {m.name} · <span className="text-[#E8D8B8]/55">{m.phone}</span>
                    </span>
                    <span className="font-bold text-[#C59A4A] flex-shrink-0">{m.points} pts</span>
                  </button>
                ))}
              </div>
            );
          })()}

        {/* Confirmation d'envoi de mot de passe temporaire (avec copie WhatsApp secours) */}
        {lastResetResult && (
          <div className="bg-amber-950/40 border border-amber-600/50 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="text-amber-200">
              🔑 Mot de passe temporaire envoyé à <strong>{lastResetResult.name}</strong> (
              {lastResetResult.email}) :{" "}
              <code className="font-mono font-bold text-[#C59A4A]">
                {lastResetResult.tempPassword}
              </code>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`https://wa.me/${lastResetResult.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Bonjour ${lastResetResult.name}, voici votre mot de passe temporaire pour accéder à votre espace client La Cachette (https://resto.chreolempire.com/client) : ${lastResetResult.tempPassword}`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-emerald-700/40 border border-emerald-500/40 text-emerald-200 font-semibold"
              >
                Envoyer WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setLastResetResult(null)}
                className="text-amber-200/70 hover:text-amber-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Fiche instantanée du client scanné */}
        {lookupCustomer && (
          <div className="bg-[#0F0D0A] border border-[#C59A4A]/45 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-base font-bold text-[#E8D8B8]">
                  {lookupCustomer.name}{" "}
                  <span className="text-[#C59A4A] font-mono text-sm">
                    {formatMemberNumber(lookupCustomer.memberNumber)}
                  </span>
                </p>
                <p className="text-xs text-[#E8D8B8]/60">
                  {lookupCustomer.phone} · {lookupCustomer.email}
                </p>
                <p className="text-[11px] font-mono text-[#C59A4A] mt-0.5">
                  Token : {lookupCustomer.qrCodeToken}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="bg-[#1a1614] border border-[#C59A4A]/35 rounded-xl px-3 py-1.5 text-center">
                  <p className="text-[9px] text-[#E8D8B8]/50">Dispo</p>
                  <p className="text-sm font-bold text-[#C59A4A]">{lookupCustomer.points} pts</p>
                </div>
                <div className="bg-[#1a1614] border border-emerald-700/40 rounded-xl px-3 py-1.5 text-center">
                  <p className="text-[9px] text-[#E8D8B8]/50">Collectés</p>
                  <p className="text-sm font-bold text-emerald-400">
                    {lookupCustomer.totalPointsEarned ?? lookupCustomer.points} pts
                  </p>
                </div>
                <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-xl px-3 py-1.5 text-center">
                  <p className="text-[9px] text-[#E8D8B8]/50">Commandes</p>
                  <p className="text-sm font-bold text-[#E8D8B8]">{lookupOrdersCount}</p>
                </div>
              </div>
            </div>

            {lookupCustomer.rewardsClaimed.filter((r) => r.status === "disponible").length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="text-[#E8D8B8]/60">Cadeaux dispo :</span>
                {lookupCustomer.rewardsClaimed
                  .filter((r) => r.status === "disponible")
                  .map((r) => (
                    <span
                      key={r.id}
                      className="px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 font-mono"
                    >
                      {r.code} ({r.label})
                    </span>
                  ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopyCustomerInfo()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#4A2C20]/60 border border-[#C59A4A]/35 text-xs font-semibold text-[#E8D8B8] hover:bg-[#4A2C20]"
              >
                {copiedInfo ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Copié !
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#C59A4A]" /> Copier les infos
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrInput(lookupCustomer.qrCodeToken);
                  showToast("Token pré-rempli dans la nouvelle commande manuelle.", "ok");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C59A4A]/20 border border-[#C59A4A]/40 text-xs font-semibold text-[#C59A4A] hover:bg-[#C59A4A]/30"
              >
                <QrCode className="w-3.5 h-3.5" /> Pré-remplir nouvelle commande
              </button>
              <button
                type="button"
                disabled={sendingResetId === lookupCustomer.id}
                onClick={() => void handleSendPasswordReset(lookupCustomer)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-950/50 border border-amber-700/40 text-xs font-semibold text-amber-200 hover:bg-amber-900/60 disabled:opacity-40"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {sendingResetId === lookupCustomer.id ? "Envoi…" : "Renvoyer MDP (1 clic)"}
              </button>
              <button
                type="button"
                onClick={() => setLookupCustomer(null)}
                className="ml-auto text-xs text-[#E8D8B8]/40 hover:text-[#E8D8B8]"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── BLOC 2 : NOUVELLE COMMANDE MANUELLE / TICKET SANS CARTE ── */}
      <form
        onSubmit={(e) => void handleManualQrAttach(e)}
        className="bg-[#1a1614] border border-[#C59A4A]/35 rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#C59A4A] text-xs font-bold uppercase tracking-wider">
            <QrCode className="w-4 h-4" /> Nouvelle commande manuelle / Ticket caisse (Double Check)
          </div>
          <button
            type="button"
            onClick={() => setScannerMode({ kind: "manual" })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F0D0A] border border-[#C59A4A]/40 text-xs text-[#C59A4A] hover:bg-[#C59A4A]/15"
          >
            <Camera className="w-3.5 h-3.5" /> Scanner
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <input
            type="text"
            required
            placeholder="Token QR (LC-VIP-...) ou Téléphone"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
          />
          <input
            type="number"
            min={500}
            required
            placeholder="Montant FCFA"
            value={qrAmount}
            onChange={(e) => setQrAmount(e.target.value)}
            className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
          />
          <input
            type="text"
            required
            placeholder="Résumé (ex: 1x Ndolé, 2x Jus)"
            value={qrSummary}
            onChange={(e) => setQrSummary(e.target.value)}
            className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
          />
          <input
            type="text"
            placeholder="N° Ticket (anti-doublon, opt.)"
            value={qrReceiptRef}
            onChange={(e) => setQrReceiptRef(e.target.value)}
            className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
          />
        </div>
        <button
          type="submit"
          disabled={qrSubmitting}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold disabled:opacity-50"
        >
          <ShieldCheck className="w-4 h-4" />
          {qrSubmitting ? "Validation…" : "Vérifier & créditer les points"}
        </button>
      </form>

      {/* Filtres de statut */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", ...STATUS_OPTIONS] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                statusFilter === st
                  ? "bg-[#C59A4A] text-[#171310] font-bold"
                  : "bg-[#1a1614] border border-[#4A2C20]/60 text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
              }`}
            >
              {st === "all" ? `Toutes (${orders.length})` : st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1a1614] border border-[#C59A4A]/30 text-xs text-[#C59A4A] hover:bg-[#4A2C20]/30"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Actualiser
        </button>
      </div>

      <BulkSelectionBar
        count={selectedOrderIds.length}
        label="commande(s)"
        busy={modBusy}
        onClear={() => setSelectedOrderIds([])}
        onBlock={() => void moderateItems("orders", selectedOrderIds, "block")}
        onLock={() => void moderateItems("orders", selectedOrderIds, "lock")}
        onBan={() => void moderateItems("orders", selectedOrderIds, "ban")}
        onRestore={() => void moderateItems("orders", selectedOrderIds, "restore")}
        onDelete={() => {
          if (!confirm(`Supprimer ${selectedOrderIds.length} commande(s) sélectionnée(s) ?`)) return;
          void moderateItems("orders", selectedOrderIds, "delete");
        }}
      />

      {filtered.length === 0 ? (
        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-10 text-center text-sm text-[#E8D8B8]/45">
          Aucune commande dans cette catégorie.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((o) => {
            const alreadyLinked = Boolean(o.pointsCreditedAt || o.attachedManually);
            const ageHours = (nowMs - Date.parse(o.paidAt ?? o.createdAt)) / (1000 * 60 * 60);
            const expired = !Number.isNaN(ageHours) && ageHours > 48;
            const isChecked = selectedOrderIds.includes(o.id);

            return (
              <div
                key={o.id}
                className={`bg-[#1a1614] border rounded-2xl p-5 space-y-4 ${
                  isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/60"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setSelectedOrderIds((prev) =>
                          prev.includes(o.id) ? prev.filter((id) => id !== o.id) : [...prev, o.id],
                        )
                      }
                      aria-label={`Sélectionner commande ${o.id}`}
                      className="mt-1 accent-[#C59A4A] shrink-0 cursor-pointer"
                    />
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-[#C59A4A]" />
                        <h3 className="text-base font-bold text-[#E8D8B8]">
                          {o.customerFirstName || o.customerLastName
                            ? `${o.customerFirstName ?? ""} ${o.customerLastName ?? ""}`.trim()
                            : o.customerName}
                        </h3>
                        <span className="text-xs text-[#C59A4A] font-semibold">
                          {o.amountFcfa.toLocaleString("fr-FR")} FCFA (+{o.pointsEarned} pts)
                        </span>
                        <ModerationBadges flags={o} />
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#E8D8B8]/65">
                        {o.customerPhone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-[#C59A4A]" /> {o.customerPhone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Truck className="w-3 h-3 text-[#C59A4A]" /> {o.deliveryMode ?? "Sur place"}
                          {o.deliveryAddress ? ` — ${o.deliveryAddress}` : ""}
                          {o.deliveryLandmark ? ` (Repère: ${o.deliveryLandmark})` : ""}
                          {o.deliveryRecipientPhone ? ` · Dest: ${o.deliveryRecipientPhone}` : ""}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CreditCard className="w-3 h-3 text-[#C59A4A]" />{" "}
                          {o.paymentMethod ?? "Espèces en caisse"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <AdminActionMenu
                      actions={buildModerationActions({
                        flags: o,
                        onView: () => setDetailOrder(o),
                        onEdit: () => {
                          const nextSummary = prompt("Modifier le résumé des articles :", o.itemsSummary);
                          if (nextSummary === null) return;
                          void moderateItems("orders", [o.id], "edit", {
                            itemsSummary: nextSummary.trim() || o.itemsSummary,
                          });
                        },
                        onDelete: () => {
                          if (!confirm(`Supprimer la commande de ${o.customerName} ?`)) return;
                          void moderateItems("orders", [o.id], "delete");
                        },
                        onToggleBlock: () =>
                          void moderateItems("orders", [o.id], o.blocked ? "unblock" : "block"),
                        onToggleLock: () =>
                          void moderateItems("orders", [o.id], o.locked ? "unlock" : "lock"),
                        onToggleBan: () =>
                          void moderateItems("orders", [o.id], o.banned ? "unban" : "ban"),
                      })}
                    />
                    {/* Option 1 : Bouton 1-clic Rattacher carte QR */}
                    {alreadyLinked ? (
                      <span className="text-[11px] px-2.5 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-700/40 text-emerald-300 inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> Points rattachés
                      </span>
                    ) : o.status === "annulée" ? null : expired ? (
                      <span className="text-[11px] px-2.5 py-1.5 rounded-xl bg-amber-950/40 border border-amber-700/40 text-amber-300">
                        Hors délai (&gt;48h)
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={attachBusyId === o.id}
                        onClick={() => {
                          if (lookupCustomer) {
                            void handleAttachCardToOrder(o, lookupCustomer.qrCodeToken);
                          } else {
                            setAttachOrderId(attachOrderId === o.id ? null : o.id);
                            setAttachInput("");
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#C59A4A]/20 border border-[#C59A4A]/45 text-xs font-semibold text-[#C59A4A] hover:bg-[#C59A4A] hover:text-[#171310] transition-colors disabled:opacity-50"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {lookupCustomer
                          ? `Rattacher à ${lookupCustomer.name}`
                          : "Rattacher carte QR"}
                      </button>
                    )}

                    <select
                      value={o.status}
                      onChange={(e) => void handleStatusChange(o.id, e.target.value as OrderStatus)}
                      className="bg-[#0F0D0A] border border-[#C59A4A]/40 rounded-xl px-3 py-2 text-xs font-semibold text-[#C59A4A] outline-none"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          Statut : {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Panneau de sélection rapide pour rattacher une carte à cette commande */}
                {attachOrderId === o.id && !alreadyLinked && (
                  <div className="bg-[#0F0D0A] border border-[#C59A4A]/40 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#C59A4A] font-semibold">
                        Sélectionner ou scanner la carte fidélité à rattacher
                      </span>
                      <button
                        type="button"
                        onClick={() => setAttachOrderId(null)}
                        className="text-[#E8D8B8]/50 hover:text-[#E8D8B8]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setAttachInput(e.target.value);
                        }}
                        className="bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8]"
                      >
                        <option value="">Choisir un client…</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.qrCodeToken}>
                            {c.name} ({c.phone}) — {c.points} pts
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Token QR ou téléphone"
                        value={attachInput}
                        onChange={(e) => setAttachInput(e.target.value)}
                        className="flex-1 bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                      />
                      <button
                        type="button"
                        onClick={() => setScannerMode({ kind: "order", orderId: o.id })}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#4A2C20]/60 border border-[#C59A4A]/35 text-xs text-[#C59A4A]"
                      >
                        <Camera className="w-3.5 h-3.5" /> Caméra
                      </button>
                      <button
                        type="button"
                        disabled={!attachInput.trim() || attachBusyId === o.id}
                        onClick={() => void handleAttachCardToOrder(o, attachInput)}
                        className="px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold disabled:opacity-40"
                      >
                        Valider 1-clic
                      </button>
                    </div>
                  </div>
                )}

                {/* Panier / Détails */}
                <div className="bg-[#0F0D0A] border border-[#4A2C20]/50 rounded-xl p-3 space-y-1.5 text-xs">
                  <p className="text-[#E8D8B8] font-medium">{o.itemsSummary}</p>
                  {o.extraNotes && (
                    <p className="text-[#E8D8B8]/60">Note client : {o.extraNotes}</p>
                  )}
                  {o.rewardCodeUsed && (
                    <p className="text-[#C59A4A]">Code cadeau utilisé : {o.rewardCodeUsed}</p>
                  )}
                  {o.promoCode && (
                    <p className="text-[#C59A4A]">Code promo : {o.promoCode}</p>
                  )}
                  {o.verifiedBy && (
                    <p className="text-emerald-300 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Vérifié par {o.verifiedBy}
                      {o.receiptRef ? ` · Ticket ${o.receiptRef}` : ""}
                      {o.attachedManually ? " (rattachement manuel QR)" : ""}
                    </p>
                  )}
                  {o.iwopayOrderNumber && (
                    <p className="text-emerald-300 inline-flex items-center gap-1">
                      <Hash className="w-3 h-3" /> N° IWOPAY : {o.iwopayOrderNumber}
                    </p>
                  )}
                  {o.paymentProofUrl && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setProofPreview(o.paymentProofUrl!)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#C59A4A]/15 text-[#C59A4A] border border-[#C59A4A]/30 hover:bg-[#C59A4A]/25"
                      >
                        <ImageIcon className="w-3.5 h-3.5" /> Voir la capture de paiement
                      </button>
                    </div>
                  )}
                </div>

                {/* Soutien / Réponse directe sous la commande */}
                <div className="pt-2 border-t border-[#4A2C20]/40 space-y-2">
                  <p className="text-[11px] text-[#E8D8B8]/50 flex items-center gap-1">
                    <MessageSquare className="w-3 h-3 text-[#C59A4A]" /> Échanges &amp; soutien client
                  </p>
                  {o.supportNotes && o.supportNotes.length > 0 && (
                    <div className="space-y-1.5">
                      {o.supportNotes.map((n) => (
                        <div
                          key={n.id}
                          className="bg-[#0F0D0A]/80 border border-[#4A2C20]/40 rounded-lg px-3 py-1.5 text-xs flex items-center justify-between gap-2"
                        >
                          <span>
                            <strong className="text-[#C59A4A]">{n.author}</strong> ({n.role}) :{" "}
                            <span className="text-[#E8D8B8]/85">{n.text}</span>
                          </span>
                          <span className="text-[10px] text-[#E8D8B8]/35">
                            {new Date(n.createdAt).toLocaleTimeString("fr-FR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <form onSubmit={(e) => void handleSendNote(e, o.id)} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Répondre ou apporter du soutien au client sous sa commande..."
                      value={replyByOrder[o.id] ?? ""}
                      onChange={(e) =>
                        setReplyByOrder((prev) => ({ ...prev, [o.id]: e.target.value }))
                      }
                      className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold"
                    >
                      <Send className="w-3.5 h-3.5" /> Envoyer
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Scanner QR Caméra Modal */}
      {scannerMode && (
        <QrScannerModal
          title={
            scannerMode.kind === "order"
              ? "Scanner la carte QR à rattacher"
              : "Scanner la carte QR Fidélité"
          }
          onScan={handleQrDecoded}
          onClose={() => setScannerMode(null)}
        />
      )}

      {/* Modal aperçu capture paiement */}
      {proofPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setProofPreview(null)}
        >
          <div className="bg-[#1a1614] border border-[#C59A4A]/40 rounded-2xl p-4 max-w-lg w-full space-y-3">
            <p className="text-xs text-[#C59A4A] font-semibold">Capture de paiement client</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={proofPreview}
              alt="Capture paiement"
              className="w-full rounded-xl max-h-[70vh] object-contain"
            />
          </div>
        </div>
      )}

      {/* Modal détails complets d'une commande */}
      {detailOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setDetailOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#1a1614] border border-[#C59A4A]/50 rounded-3xl p-4 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-[family-name:var(--font-playfair)] text-lg sm:text-xl text-[#C59A4A]">
                  Détails de la commande
                </h3>
                <p className="text-[11px] text-[#E8D8B8]/50 font-mono break-all mt-0.5">
                  Réf : {detailOrder.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                aria-label="Fermer les détails"
                className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:text-[#E8D8B8] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 space-y-1.5 text-xs">
              <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                Client &amp; livraison
              </p>
              <p className="text-[#E8D8B8]">
                <strong>Nom :</strong>{" "}
                {detailOrder.customerFirstName || detailOrder.customerLastName
                  ? `${detailOrder.customerFirstName ?? ""} ${detailOrder.customerLastName ?? ""}`.trim()
                  : detailOrder.customerName}
              </p>
              {detailOrder.customerPhone && (
                <p className="text-[#E8D8B8]">
                  <strong>Téléphone :</strong> {detailOrder.customerPhone}
                </p>
              )}
              <p className="text-[#E8D8B8]">
                <strong>Date :</strong> {new Date(detailOrder.createdAt).toLocaleString("fr-FR")}
              </p>
              <p className="text-[#E8D8B8]">
                <strong>Statut :</strong> {detailOrder.status}
              </p>
              <p className="text-[#E8D8B8]">
                <strong>Mode :</strong> {detailOrder.deliveryMode ?? "Sur place"}
              </p>
              {detailOrder.deliveryAddress && (
                <p className="text-[#E8D8B8] break-words">
                  <strong>Adresse :</strong> {detailOrder.deliveryAddress}
                </p>
              )}
              {detailOrder.deliveryLandmark && (
                <p className="text-[#E8D8B8] break-words">
                  <strong>Point de repère :</strong> {detailOrder.deliveryLandmark}
                </p>
              )}
              {detailOrder.deliveryRecipientPhone && (
                <p className="text-[#E8D8B8]">
                  <strong>Tél. destinataire :</strong> {detailOrder.deliveryRecipientPhone}
                </p>
              )}
            </div>

            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 space-y-2 text-xs">
              <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                Articles commandés
              </p>
              {detailOrder.items && detailOrder.items.length > 0 ? (
                <div className="space-y-1.5">
                  {detailOrder.items.map((it) => (
                    <div key={`${it.id}-${it.name}`} className="flex items-start justify-between gap-2">
                      <span className="text-[#E8D8B8] break-words">
                        {it.quantity}× {it.name}
                      </span>
                      <span className="text-[#C59A4A] font-semibold whitespace-nowrap">
                        {(it.price * it.quantity).toLocaleString("fr-FR")} FCFA
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[#E8D8B8] break-words">{detailOrder.itemsSummary}</p>
              )}
              <div className="pt-2 border-t border-[#4A2C20]/50 flex flex-wrap items-center justify-between gap-2 font-bold text-sm">
                <span className="text-[#E8D8B8]">Total</span>
                <span className="text-[#C59A4A]">
                  {detailOrder.amountFcfa.toLocaleString("fr-FR")} FCFA{" "}
                  <span className="text-emerald-400 text-xs font-semibold">
                    (+{detailOrder.pointsEarned} pts)
                  </span>
                </span>
              </div>
            </div>

            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 space-y-1.5 text-xs">
              <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                Paiement &amp; vérification
              </p>
              <p className="text-[#E8D8B8]">
                <strong>Méthode :</strong> {detailOrder.paymentMethod ?? "Espèces en caisse"}
              </p>
              {detailOrder.iwopayOrderNumber && (
                <p className="text-[#E8D8B8] font-mono break-all">
                  <strong>N° IWOPAY :</strong> {detailOrder.iwopayOrderNumber}
                </p>
              )}
              {detailOrder.receiptRef && (
                <p className="text-[#E8D8B8] font-mono break-all">
                  <strong>N° Ticket :</strong> {detailOrder.receiptRef}
                </p>
              )}
              {detailOrder.rewardCodeUsed && (
                <p className="text-emerald-300">
                  <strong>Cadeau utilisé :</strong> {detailOrder.rewardCodeUsed}
                </p>
              )}
              {detailOrder.promoCode && (
                <p className="text-emerald-300">
                  <strong>Code promo :</strong> {detailOrder.promoCode}
                </p>
              )}
              {detailOrder.verifiedBy && (
                <p className="text-emerald-300">
                  <strong>Vérifié par :</strong> {detailOrder.verifiedBy}
                  {detailOrder.verifiedAt
                    ? ` (${new Date(detailOrder.verifiedAt).toLocaleString("fr-FR")})`
                    : ""}
                </p>
              )}
              {detailOrder.pointsCreditedAt && (
                <p className="text-emerald-400">
                  <strong>Points crédités :</strong>{" "}
                  {new Date(detailOrder.pointsCreditedAt).toLocaleString("fr-FR")}
                </p>
              )}
              {detailOrder.paymentProofUrl && (
                <div className="pt-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={detailOrder.paymentProofUrl}
                    alt="Capture paiement"
                    onClick={() => setProofPreview(detailOrder.paymentProofUrl ?? null)}
                    className="w-full max-h-56 object-contain rounded-xl border border-[#4A2C20]/60 bg-black/40 cursor-zoom-in"
                  />
                </div>
              )}
            </div>

            {detailOrder.extraNotes && (
              <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 text-xs space-y-1">
                <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                  Notes client
                </p>
                <p className="text-[#E8D8B8]/85 break-words">{detailOrder.extraNotes}</p>
              </div>
            )}

            {detailOrder.supportNotes && detailOrder.supportNotes.length > 0 && (
              <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 text-xs space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                  Suivi &amp; messages
                </p>
                {detailOrder.supportNotes.map((n) => (
                  <div key={n.id} className="border-b border-[#4A2C20]/30 last:border-0 pb-1.5 last:pb-0">
                    <p className="text-[#E8D8B8]/85 break-words">
                      <strong className="text-[#C59A4A]">{n.author} :</strong> {n.text}
                    </p>
                    <p className="text-[10px] text-[#E8D8B8]/40">
                      {new Date(n.createdAt).toLocaleString("fr-FR")}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setDetailOrder(null)}
              className="w-full py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] text-sm font-bold"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
