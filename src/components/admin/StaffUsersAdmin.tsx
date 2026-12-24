"use client";

import { useEffect, useState, FormEvent } from "react";
import { UserPlus, Shield, User, Loader2, Edit3, Trash2, KeyRound, Copy, Check, X } from "lucide-react";
import PasswordInput from "@/components/ui/PasswordInput";

interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "STAFF";
  createdAt: string;
}

export default function StaffUsersAdmin() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ email: "", name: "", password: "", role: "STAFF" as "ADMIN" | "STAFF" });
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", role: "STAFF" as "ADMIN" | "STAFF", newPassword: "" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetBanner, setResetBanner] = useState<{ name: string; email: string; tempPassword: string } | null>(null);
  const [copiedPw, setCopiedPw] = useState(false);

  const load = async () => {
    try {
      const res = await fetch("/api/auth/users");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setUsers(data.users);
      setError(null);
    } catch {
      setError("Impossible de charger le personnel.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { let ignore = false; (async () => { try { const res = await fetch("/api/auth/users"); if (!res.ok) throw new Error(); const data = await res.json(); if (!ignore) { setUsers(data.users); setError(null); } } catch { if (!ignore) setError("Impossible de charger le personnel."); } finally { if (!ignore) setLoading(false); } })(); return () => { ignore = true; }; }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await fetch("/api/auth/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Échec de la création");
        return;
      }
      setForm({ email: "", name: "", password: "", role: "STAFF" });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      await load();
    } catch {
      setError("Erreur réseau, réessayez.");
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (u: StaffUser) => {
    setEditingUser(u);
    setEditForm({ name: u.name, email: u.email, role: u.role, newPassword: "" });
    setError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusyId(editingUser.id);
    setError(null);
    try {
      const res = await fetch("/api/auth/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingUser.id,
          action: "update",
          name: editForm.name.trim(),
          email: editForm.email.trim(),
          role: editForm.role,
          ...(editForm.newPassword.trim() ? { newPassword: editForm.newPassword.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Impossible de modifier ce compte.");
        return;
      }
      setEditingUser(null);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      await load();
    } catch {
      setError("Erreur réseau lors de la modification.");
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (u: StaffUser) => {
    if (!confirm(`Réinitialiser et envoyer un nouveau mot de passe temporaire à ${u.name} (${u.email}) ?`)) return;
    setBusyId(u.id + "_reset");
    setError(null);
    setResetBanner(null);
    try {
      const res = await fetch("/api/auth/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, action: "reset_password" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        tempPassword?: string;
        email?: string;
        name?: string;
        error?: string;
      };
      if (!res.ok || !data.tempPassword) {
        setError(data.error ?? "Impossible de réinitialiser le mot de passe.");
        return;
      }
      setResetBanner({
        name: data.name ?? u.name,
        email: data.email ?? u.email,
        tempPassword: data.tempPassword,
      });
    } catch {
      setError("Erreur réseau lors de la réinitialisation.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (u: StaffUser) => {
    if (!confirm(`Supprimer définitivement le compte de ${u.name} (${u.email}) ?`)) return;
    setBusyId(u.id + "_del");
    setError(null);
    try {
      const res = await fetch(`/api/auth/users?id=${encodeURIComponent(u.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Impossible de supprimer ce compte.");
        return;
      }
      await load();
    } catch {
      setError("Erreur réseau lors de la suppression.");
    } finally {
      setBusyId(null);
    }
  };

  const inputClass = "w-full bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/25 outline-none focus:border-[#C59A4A]/60 transition-colors";

  return (
    <div className="space-y-8">
      {/* Form card */}
      <div className="bg-[#1a1614] border border-[#4A2C20]/40 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#4A2C20]/30 flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#C59A4A]/10 border border-[#C59A4A]/20 flex items-center justify-center">
            <UserPlus className="w-4 h-4 text-[#C59A4A]" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#E8D8B8]">Ajouter un compte</h2>
            <p className="text-xs text-[#E8D8B8]/40">Créer un accès staff ou admin</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-950/30 border border-red-800/50 text-red-400 text-sm rounded-xl px-4 py-3">⚠ {error}</div>
          )}
          {success && (
            <div className="bg-green-950/30 border border-green-800/50 text-green-400 text-sm rounded-xl px-4 py-3">✅ Compte créé avec succès</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input type="text" placeholder="Prénom & Nom" required value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} />
            <input type="email" placeholder="Adresse email" required value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass} />
            <PasswordInput placeholder="Mot de passe (8+ caractères)" required minLength={8}
              value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputClass} />
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as "ADMIN" | "STAFF" })} className={inputClass}>
              <option value="STAFF">Staff</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>

          <button type="submit" disabled={submitting}
            className="flex items-center gap-2 bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold rounded-xl px-6 py-2.5 hover:opacity-90 transition-opacity disabled:opacity-50 text-sm">
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            {submitting ? "Création…" : "Créer le compte"}
          </button>
        </form>
      </div>

      {resetBanner && (
        <div className="bg-emerald-950/40 border border-emerald-600/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5 text-emerald-200">
            <p className="font-bold">
              🔑 Mot de passe réinitialisé pour {resetBanner.name} ({resetBanner.email})
            </p>
            <p>
              Mot de passe temporaire (envoyé par email) :{" "}
              <code className="px-2 py-0.5 rounded bg-black/40 text-[#C59A4A] font-bold tracking-wider">
                {resetBanner.tempPassword}
              </code>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(resetBanner.tempPassword);
                setCopiedPw(true);
                setTimeout(() => setCopiedPw(false), 2000);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C59A4A] text-[#171310] font-bold"
            >
              {copiedPw ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedPw ? "Copié" : "Copier"}
            </button>
            <button
              type="button"
              onClick={() => setResetBanner(null)}
              className="p-1.5 rounded-lg text-emerald-200/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Users list */}
      <div className="bg-[#1a1614] border border-[#4A2C20]/40 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#4A2C20]/30">
          <h2 className="text-sm font-semibold text-[#E8D8B8]">Comptes existants</h2>
          <p className="text-xs text-[#E8D8B8]/40">{users.length} membre{users.length > 1 ? "s" : ""} au total</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12 gap-2 text-[#E8D8B8]/40">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Chargement…</span>
          </div>
        ) : (
          <div className="divide-y divide-[#4A2C20]/20">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center gap-3 px-6 py-4 hover:bg-[#4A2C20]/10 transition-colors">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                  u.role === "ADMIN"
                    ? "bg-[#C59A4A]/10 border-[#C59A4A]/30"
                    : "bg-[#4A2C20]/20 border-[#4A2C20]/40"
                }`}>
                  {u.role === "ADMIN"
                    ? <Shield className="w-4 h-4 text-[#C59A4A]" />
                    : <User className="w-4 h-4 text-[#E8D8B8]/50" />}
                </div>
                <div className="flex-1 min-w-[160px]">
                  <p className="text-sm font-medium text-[#E8D8B8] truncate">{u.name}</p>
                  <p className="text-xs text-[#E8D8B8]/40 truncate">{u.email}</p>
                </div>
                <span className={`text-xs px-3 py-1 rounded-full border font-medium flex-shrink-0 ${
                  u.role === "ADMIN"
                    ? "bg-[#C59A4A]/10 text-[#C59A4A] border-[#C59A4A]/30"
                    : "bg-[#4A2C20]/20 text-[#E8D8B8]/50 border-[#4A2C20]/40"
                }`}>
                  {u.role === "ADMIN" ? "Admin" : "Staff"}
                </span>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    title="Modifier le compte"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F0D0A] border border-[#4A2C20]/60 text-xs text-[#E8D8B8]/80 hover:border-[#C59A4A] hover:text-[#C59A4A]"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Modifier
                  </button>
                  <button
                    type="button"
                    disabled={busyId === u.id + "_reset"}
                    onClick={() => void handleResetPassword(u)}
                    title="Rappel / réinitialisation du mot de passe"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C59A4A]/15 border border-[#C59A4A]/40 text-xs text-[#C59A4A] hover:bg-[#C59A4A] hover:text-[#171310] disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {busyId === u.id + "_reset" ? "Envoi…" : "Rappel / Réinit. MDP"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === u.id + "_del"}
                    onClick={() => void handleDeleteUser(u)}
                    title="Supprimer le compte"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-950/30 border border-red-700/40 text-xs text-red-300 hover:bg-red-900/50 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal modification compte */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingUser(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/45 rounded-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#C59A4A]">
                Modifier {editingUser.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 text-[#E8D8B8]/50 hover:text-[#E8D8B8]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Prénom & Nom"
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className={inputClass}
            />
            <input
              type="email"
              required
              placeholder="Adresse email"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              className={inputClass}
            />
            <select
              value={editForm.role}
              onChange={(e) => setEditForm({ ...editForm, role: e.target.value as "ADMIN" | "STAFF" })}
              className={inputClass}
            >
              <option value="STAFF">Rôle : Staff</option>
              <option value="ADMIN">Rôle : Admin</option>
            </select>
            <PasswordInput
              minLength={8}
              placeholder="Nouveau mot de passe (optionnel, 8+ car.)"
              value={editForm.newPassword}
              onChange={(e) => setEditForm({ ...editForm, newPassword: e.target.value })}
              className={inputClass}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl border border-[#4A2C20]/70 text-xs text-[#E8D8B8]/70"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyId === editingUser.id}
                className="px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold disabled:opacity-50"
              >
                {busyId === editingUser.id ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
