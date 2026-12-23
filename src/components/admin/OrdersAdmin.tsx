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
} from "lucide-react";
import type { LoyaltyOrder, OrderStatus } from "@/lib/crm-types";

const STATUS_OPTIONS: OrderStatus[] = [
  "en_attente",
  "en_préparation",
  "prête",
  "livrée",
  "payée",
  "annulée",
];

export default function OrdersAdmin() {
  const [orders, setOrders] = useState<LoyaltyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [replyByOrder, setReplyByOrder] = useState<Record<string, string>>({});
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [qrInput, setQrInput] = useState("");
  const [qrAmount, setQrAmount] = useState("");
  const [qrSummary, setQrSummary] = useState("");
  const [qrReceiptRef, setQrReceiptRef] = useState("");
  const [qrSubmitting, setQrSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/loyalty?scope=admin", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { orders?: LoyaltyOrder[] };
      if (Array.isArray(json.orders)) setOrders(json.orders);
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
      .then((json: { orders?: LoyaltyOrder[] } | null) => {
        if (active && json && Array.isArray(json.orders)) {
          setOrders(json.orders);
        }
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
      setToast(json.error ?? "Erreur mise à jour statut");
      return;
    }
    if (json.orders) setOrders(json.orders);
    setToast(
      status === "payée"
        ? "Commande marquée payée — points fidélité crédités au client !"
        : `Statut mis à jour : ${status}`,
    );
    setTimeout(() => setToast(null), 4000);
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
        setToast(json.error ?? "Impossible de rattacher le ticket.");
        return;
      }
      if (json.orders) setOrders(json.orders);
      setQrInput("");
      setQrAmount("");
      setQrSummary("");
      setQrReceiptRef("");
      setToast(
        `Ticket rattaché à ${json.order?.customerName ?? "client"} (+${json.order?.pointsEarned ?? 0} pts crédités, vérifié).`,
      );
      setTimeout(() => setToast(null), 5000);
    } finally {
      setQrSubmitting(false);
    }
  };

  const filtered = orders.filter((o) => statusFilter === "all" || o.status === statusFilter);

  if (loading) {
    return <div className="py-16 text-center text-sm text-[#E8D8B8]/50">Chargement des commandes…</div>;
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div className="bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 rounded-2xl px-4 py-3 text-sm">
          {toast}
        </div>
      )}

      {/* Rattachement manuel par QR Code VIP / téléphone (Double Check) */}
      <form
        onSubmit={(e) => void handleManualQrAttach(e)}
        className="bg-[#1a1614] border border-[#C59A4A]/35 rounded-2xl p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-[#C59A4A] text-xs font-bold uppercase tracking-wider">
          <QrCode className="w-4 h-4" /> Rattachement QR Fidélité (Double Check anti-fraude)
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

      {filtered.length === 0 ? (
        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-10 text-center text-sm text-[#E8D8B8]/45">
          Aucune commande dans cette catégorie.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((o) => (
            <div
              key={o.id}
              className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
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
          ))}
        </div>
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
            <img src={proofPreview} alt="Capture paiement" className="w-full rounded-xl max-h-[70vh] object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
