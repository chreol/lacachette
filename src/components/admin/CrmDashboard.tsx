"use client";

import { useCallback, useEffect, useMemo, useRef, useState, FormEvent } from "react";
import {
  Users,
  Calendar,
  AlertTriangle,
  Star,
  MessageSquare,
  Search,
  Plus,
  Download,
  Upload,
  Undo2,
  CheckCircle2,
  Play,
  Edit3,
  Sparkles,
  LayoutDashboard,
  X,
  Archive,
  Trash2,
  Mail,
  Gift,
} from "lucide-react";
import {
  CRM_LOCAL_STORAGE_KEY,
  EMPTY_CRM_DATA,
  createSampleCrmData,
  normalizeCrmData,
  type Complaint,
  type ComplaintSeverity,
  type ComplaintStatus,
  type CrmData,
  type Shift,
  type ShiftStatus,
  type Team,
  type Worker,
  type WorkerStatus,
} from "@/lib/crm-types";
import WorkerDetailModal from "@/components/admin/WorkerDetailModal";
import PublicWorkerChat from "@/components/chat/PublicWorkerChat";
import CrmInsightsWidgets from "@/components/admin/CrmInsightsWidgets";
import {
  BulkSelectionBar,
  ModerationActionMenu,
  ModerationBadges,
} from "@/components/admin/AdminActionMenu";

type TabId =
  | "overview"
  | "teams"
  | "planning"
  | "complaints"
  | "reviews"
  | "chat"
  | "staff_messages"
  | "loyalty";

interface ToastState {
  message: string;
  previousData: CrmData | null;
}

export default function CrmDashboard({
  role = "ADMIN",
  staffName = "Staff",
}: {
  role?: "ADMIN" | "STAFF";
  staffName?: string;
}) {
  const isAdmin = role === "ADMIN";
  const [data, setData] = useState<CrmData>(EMPTY_CRM_DATA);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [search, setSearch] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [complaintFilter, setComplaintFilter] = useState<"all" | ComplaintStatus>("all");

  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>([]);
  const [selectedComplaintIds, setSelectedComplaintIds] = useState<string[]>([]);
  const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([]);
  const [selectedCrmOrderIds, setSelectedCrmOrderIds] = useState<string[]>([]);
  const [selectedCrmCustomerIds, setSelectedCrmCustomerIds] = useState<string[]>([]);
  const [bulkTeamId, setBulkTeamId] = useState<string>("");
  const [bulkStatus, setBulkStatus] = useState<"" | WorkerStatus>("");
  const [staffMsgFilterWorkerId, setStaffMsgFilterWorkerId] = useState<string>("");
  const [reviewReplyDraft, setReviewReplyDraft] = useState<Record<string, string>>({});
  const [staffMsgReplyDraft, setStaffMsgReplyDraft] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modales d'ajout / édition
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [teamForm, setTeamForm] = useState({ name: "", color: "#C59A4A" });

  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [workerForm, setWorkerForm] = useState<{
    name: string;
    role: string;
    teamId: string;
    phone: string;
    status: WorkerStatus;
    performanceScore: number;
    onTimeRate: number;
    completedTasks: number;
  }>({
    name: "",
    role: "",
    teamId: "",
    phone: "",
    status: "actif",
    performanceScore: 90,
    onTimeRate: 95,
    completedTasks: 0,
  });

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [shiftForm, setShiftForm] = useState<{
    workerId: string;
    day: string;
    start: string;
    end: string;
    station: string;
    status: ShiftStatus;
    note: string;
  }>({
    workerId: "",
    day: new Date().toISOString().slice(0, 10),
    start: "18:00",
    end: "23:30",
    station: "Salle principale",
    status: "planifié",
    note: "",
  });

  const [complaintModalOpen, setComplaintModalOpen] = useState(false);
  const [complaintForm, setComplaintForm] = useState<{
    title: string;
    clientName: string;
    description: string;
    severity: ComplaintSeverity;
    workerId: string;
  }>({ title: "", clientName: "", description: "", severity: "moyenne", workerId: "" });

  const showToast = useCallback((message: string, previousData: CrmData | null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, previousData });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 6000);
  }, []);

  const persistData = useCallback(
    async (next: CrmData, toastMessage?: string, previousOverride?: CrmData | null) => {
      const normalized = normalizeCrmData(next);
      const prevSnapshot = previousOverride === undefined ? data : previousOverride;
      setData(normalized);
      try {
        localStorage.setItem(CRM_LOCAL_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // ignore quota errors
      }
      if (toastMessage) {
        showToast(toastMessage, prevSnapshot);
      }

      setSaving(true);
      try {
        const res = await fetch("/api/crm", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: normalized }),
        });
        if (!res.ok) throw new Error("Erreur sauvegarde");
      } catch {
        showToast("Sauvegardé localement (synchro serveur en attente).", prevSnapshot);
      } finally {
        setSaving(false);
      }
    },
    [data, showToast],
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/crm", { cache: "no-store" });
        if (!res.ok) throw new Error("Erreur API");
        const json = (await res.json()) as { data?: unknown };
        const normalized = normalizeCrmData(json.data);
        if (!active) return;
        setData(normalized);
        try {
          localStorage.setItem(CRM_LOCAL_STORAGE_KEY, JSON.stringify(normalized));
        } catch {
          // ignore
        }
      } catch {
        try {
          const raw = localStorage.getItem(CRM_LOCAL_STORAGE_KEY);
          if (raw && active) {
            setData(normalizeCrmData(JSON.parse(raw)));
          }
        } catch {
          // ignore
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleUndo = () => {
    if (!toast?.previousData) return;
    const restored = toast.previousData;
    setToast(null);
    void persistData(restored, "Modification annulée.", null);
  };

  const handleLoadSample = () => {
    const sample = createSampleCrmData();
    void persistData(sample, "Exemple restaurant chargé !");
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lacachette-crm-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = normalizeCrmData(JSON.parse(text));
      await persistData(parsed, "Import JSON effectué !");
    } catch {
      showToast("Fichier JSON invalide.", null);
    } finally {
      e.target.value = "";
    }
  };

  // Lookups
  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of data.teams) map.set(t.id, t);
    return map;
  }, [data.teams]);

  const workerById = useMemo(() => {
    const map = new Map<string, Worker>();
    for (const w of data.workers) map.set(w.id, w);
    return map;
  }, [data.workers]);

  // KPIs
  const kpis = useMemo(() => {
    const activeWorkers = data.workers.filter((w) => w.status === "actif").length;
    const today = new Date().toISOString().slice(0, 10);
    const todayShifts = data.shifts.filter((s) => s.day === today || s.status === "en_cours").length;
    const openComplaints = data.complaints.filter((c) => c.status !== "résolue").length;
    const avgScore = data.workers.length
      ? Math.round(data.workers.reduce((s, w) => s + w.performanceScore, 0) / data.workers.length)
      : 0;
    const avgRating = data.reviews.length
      ? (data.reviews.reduce((s, r) => s + r.rating, 0) / data.reviews.length).toFixed(1)
      : "—";
    return { activeWorkers, todayShifts, openComplaints, avgScore, avgRating };
  }, [data]);

  const q = search.trim().toLowerCase();

  const filteredWorkers = useMemo(() => {
    if (!q) return data.workers;
    return data.workers.filter((w) => {
      const tName = teamById.get(w.teamId)?.name.toLowerCase() ?? "";
      return (
        w.name.toLowerCase().includes(q) ||
        w.role.toLowerCase().includes(q) ||
        tName.includes(q)
      );
    });
  }, [data.workers, q, teamById]);

  const filteredShifts = useMemo(() => {
    return data.shifts.filter((sh) => {
      if (dayFilter && sh.day !== dayFilter) return false;
      if (!q) return true;
      const wName = workerById.get(sh.workerId)?.name.toLowerCase() ?? "";
      return (
        wName.includes(q) ||
        sh.station.toLowerCase().includes(q) ||
        sh.note.toLowerCase().includes(q) ||
        sh.day.includes(q)
      );
    });
  }, [data.shifts, dayFilter, q, workerById]);

  const filteredComplaints = useMemo(() => {
    return data.complaints.filter((c) => {
      if (complaintFilter !== "all" && c.status !== complaintFilter) return false;
      if (!q) return true;
      const wName = workerById.get(c.workerId)?.name.toLowerCase() ?? "";
      return (
        c.title.toLowerCase().includes(q) ||
        c.clientName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        wName.includes(q)
      );
    });
  }, [data.complaints, complaintFilter, q, workerById]);

  const filteredReviews = useMemo(() => {
    if (!q) return data.reviews;
    return data.reviews.filter((r) => {
      const wName = workerById.get(r.workerId)?.name.toLowerCase() ?? "";
      return (
        r.author.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q) ||
        wName.includes(q)
      );
    });
  }, [data.reviews, q, workerById]);

  // Handlers CRUD
  const handleAddTeam = (e: FormEvent) => {
    e.preventDefault();
    if (!teamForm.name.trim()) return;
    const newTeam: Team = {
      id: `team-${crypto.randomUUID().slice(0, 6)}`,
      name: teamForm.name.trim(),
      color: teamForm.color || "#C59A4A",
    };
    void persistData({ ...data, teams: [...data.teams, newTeam] }, `Équipe « ${newTeam.name} » ajoutée.`);
    setTeamForm({ name: "", color: "#C59A4A" });
    setTeamModalOpen(false);
  };

  const openCreateWorker = () => {
    setEditingWorker(null);
    setWorkerForm({
      name: "",
      role: "",
      teamId: data.teams[0]?.id ?? "",
      phone: "",
      status: "actif",
      performanceScore: 90,
      onTimeRate: 95,
      completedTasks: 0,
    });
    setWorkerModalOpen(true);
  };

  const openEditWorker = (w: Worker) => {
    setEditingWorker(w);
    setWorkerForm({
      name: w.name,
      role: w.role,
      teamId: w.teamId,
      phone: w.phone,
      status: w.status,
      performanceScore: w.performanceScore,
      onTimeRate: w.onTimeRate,
      completedTasks: w.completedTasks,
    });
    setWorkerModalOpen(true);
  };

  const handleSaveWorker = (e: FormEvent) => {
    e.preventDefault();
    if (!workerForm.name.trim() || !workerForm.role.trim()) return;
    if (editingWorker) {
      const nextWorkers = data.workers.map((w) =>
        w.id === editingWorker.id
          ? {
              ...w,
              name: workerForm.name.trim(),
              role: workerForm.role.trim(),
              teamId: workerForm.teamId || w.teamId,
              phone: workerForm.phone.trim(),
              status: workerForm.status,
              performanceScore: Math.max(0, Math.min(100, Number(workerForm.performanceScore) || 0)),
              onTimeRate: Math.max(0, Math.min(100, Number(workerForm.onTimeRate) || 0)),
              completedTasks: Math.max(0, Number(workerForm.completedTasks) || 0),
            }
          : w,
      );
      void persistData(
        { ...data, workers: nextWorkers },
        `Informations de ${workerForm.name.trim()} mises à jour.`,
      );
    } else {
      const newWorker: Worker = {
        id: `w-${crypto.randomUUID().slice(0, 6)}`,
        name: workerForm.name.trim(),
        role: workerForm.role.trim(),
        teamId: workerForm.teamId || data.teams[0]?.id || "",
        phone: workerForm.phone.trim(),
        performanceScore: Math.max(0, Math.min(100, Number(workerForm.performanceScore) || 90)),
        onTimeRate: Math.max(0, Math.min(100, Number(workerForm.onTimeRate) || 95)),
        completedTasks: Math.max(0, Number(workerForm.completedTasks) || 0),
        status: workerForm.status,
      };
      void persistData(
        { ...data, workers: [...data.workers, newWorker] },
        `${newWorker.name} ajouté à l'équipe.`,
      );
    }
    setEditingWorker(null);
    setWorkerModalOpen(false);
  };

  const openCreateShift = () => {
    setEditingShift(null);
    setShiftForm({
      workerId: data.workers[0]?.id ?? "",
      day: dayFilter || new Date().toISOString().slice(0, 10),
      start: "18:00",
      end: "23:30",
      station: "Salle principale",
      status: "planifié",
      note: "",
    });
    setShiftModalOpen(true);
  };

  const openEditShift = (sh: Shift) => {
    setEditingShift(sh);
    setShiftForm({
      workerId: sh.workerId,
      day: sh.day,
      start: sh.start,
      end: sh.end,
      station: sh.station,
      status: sh.status,
      note: sh.note,
    });
    setShiftModalOpen(true);
  };

  const handleSaveShift = (e: FormEvent) => {
    e.preventDefault();
    if (!shiftForm.workerId || !shiftForm.day) return;

    if (editingShift) {
      const scheduleChanged =
        editingShift.workerId !== shiftForm.workerId ||
        editingShift.day !== shiftForm.day ||
        editingShift.start !== shiftForm.start ||
        editingShift.end !== shiftForm.end ||
        editingShift.station !== shiftForm.station;

      const nextStatus: ShiftStatus =
        scheduleChanged && shiftForm.status === editingShift.status ? "modifié" : shiftForm.status;

      const nextShifts = data.shifts.map((s) =>
        s.id === editingShift.id
          ? {
              ...s,
              ...shiftForm,
              status: nextStatus,
              pendingAdminApproval: !isAdmin ? true : false,
              proposedBy: !isAdmin ? staffName : undefined,
              proposedChangeSummary: !isAdmin ? `Modification shift (${shiftForm.day} ${shiftForm.start}-${shiftForm.end})` : undefined,
            }
          : s,
      );
      void persistData(
        { ...data, shifts: nextShifts },
        !isAdmin
          ? "Modification enregistrée — en attente de validation Admin."
          : scheduleChanged
            ? "Shift modifié (statut passé à « modifié »)."
            : "Shift mis à jour.",
      );
    } else {
      const newShift: Shift = {
        id: `sh-${crypto.randomUUID().slice(0, 6)}`,
        ...shiftForm,
      };
      void persistData({ ...data, shifts: [...data.shifts, newShift] }, "Nouveau shift planifié.");
    }
    setShiftModalOpen(false);
    setEditingShift(null);
  };

  const handleQuickShiftStatus = (shiftId: string, status: ShiftStatus) => {
    const nextShifts = data.shifts.map((s) => (s.id === shiftId ? { ...s, status } : s));
    void persistData({ ...data, shifts: nextShifts }, `Shift marqué « ${status} ».`);
  };

  const handleAddComplaint = (e: FormEvent) => {
    e.preventDefault();
    if (!complaintForm.title.trim()) return;
    const newComplaint: Complaint = {
      id: `cmp-${crypto.randomUUID().slice(0, 6)}`,
      title: complaintForm.title.trim(),
      clientName: complaintForm.clientName.trim() || "Client",
      description: complaintForm.description.trim(),
      severity: complaintForm.severity,
      status: complaintForm.workerId ? "en_cours" : "nouvelle",
      workerId: complaintForm.workerId,
      createdAt: new Date().toISOString(),
    };
    void persistData({ ...data, complaints: [newComplaint, ...data.complaints] }, "Plainte enregistrée.");
    setComplaintForm({ title: "", clientName: "", description: "", severity: "moyenne", workerId: "" });
    setComplaintModalOpen(false);
  };

  const handleAssignComplaint = (complaintId: string, workerId: string) => {
    const wName = workerById.get(workerId)?.name ?? "Équipier";
    const nextComplaints = data.complaints.map((c) =>
      c.id === complaintId
        ? {
            ...c,
            workerId,
            status: c.status === "nouvelle" ? ("en_cours" as ComplaintStatus) : c.status,
            pendingAdminApproval: !isAdmin ? true : c.pendingAdminApproval,
            proposedBy: !isAdmin ? staffName : c.proposedBy,
          }
        : c,
    );
    void persistData(
      { ...data, complaints: nextComplaints },
      !isAdmin
        ? `Assignation à ${wName} enregistrée (validation Admin requise).`
        : `Plainte assignée à ${wName}.`,
    );
  };

  const handleResolveComplaint = (complaintId: string) => {
    const nextComplaints = data.complaints.map((c) =>
      c.id === complaintId
        ? {
            ...c,
            status: "résolue" as ComplaintStatus,
            pendingAdminApproval: !isAdmin ? true : c.pendingAdminApproval,
            proposedBy: !isAdmin ? staffName : c.proposedBy,
          }
        : c,
    );
    void persistData(
      { ...data, complaints: nextComplaints },
      !isAdmin
        ? "Résolution proposée (en attente de validation Admin)."
        : "Plainte marquée comme résolue.",
    );
  };

  const handleApproveShift = (shiftId: string) => {
    if (!isAdmin) return;
    const nextShifts = data.shifts.map((s) =>
      s.id === shiftId ? { ...s, pendingAdminApproval: false, proposedBy: undefined } : s,
    );
    void persistData({ ...data, shifts: nextShifts }, "Modification de shift validée par l'Admin.");
  };

  const handleApproveComplaint = (complaintId: string) => {
    if (!isAdmin) return;
    const nextComplaints = data.complaints.map((c) =>
      c.id === complaintId ? { ...c, pendingAdminApproval: false, proposedBy: undefined } : c,
    );
    void persistData({ ...data, complaints: nextComplaints }, "Traitement de plainte validé par l'Admin.");
  };

  const handleReplyReview = (reviewId: string) => {
    const text = (reviewReplyDraft[reviewId] ?? "").trim();
    if (!text) return;
    const nextReviews = data.reviews.map((r) =>
      r.id === reviewId
        ? { ...r, adminReply: text, repliedBy: staffName, repliedAt: new Date().toISOString() }
        : r,
    );
    void persistData({ ...data, reviews: nextReviews }, "Réponse à l'avis publiée.");
    setReviewReplyDraft((prev) => ({ ...prev, [reviewId]: "" }));
  };

  const handleEditComplaint = (c: Complaint) => {
    const nextDesc = prompt("Modifier la description de la plainte :", c.description);
    if (nextDesc === null) return;
    void persistData(
      {
        ...data,
        complaints: data.complaints.map((x) =>
          x.id === c.id ? { ...x, description: nextDesc.trim() || x.description } : x,
        ),
      },
      "Plainte modifiée",
    );
  };

  const handleDeleteComplaint = (c: Complaint) => {
    if (!confirm(`Supprimer la plainte « ${c.title} » ?`)) return;
    void persistData(
      { ...data, complaints: data.complaints.filter((x) => x.id !== c.id) },
      "Plainte supprimée",
    );
  };

  const handleToggleComplaintFlag = (c: Complaint, flag: "blocked" | "locked" | "banned") => {
    const nextVal = !c[flag];
    void persistData(
      {
        ...data,
        complaints: data.complaints.map((x) => (x.id === c.id ? { ...x, [flag]: nextVal } : x)),
      },
      `Plainte ${nextVal ? "mise à jour" : "réactivée"}`,
    );
  };

  const handleEditReview = (rev: { id: string; comment: string }) => {
    const nextComment = prompt("Modifier le commentaire :", rev.comment);
    if (nextComment === null) return;
    void persistData(
      {
        ...data,
        reviews: data.reviews.map((x) =>
          x.id === rev.id ? { ...x, comment: nextComment.trim() || x.comment } : x,
        ),
      },
      "Avis modifié",
    );
  };

  const handleDeleteReview = (rev: { id: string; author: string }) => {
    if (!confirm(`Supprimer l'avis de ${rev.author} ?`)) return;
    void persistData(
      { ...data, reviews: data.reviews.filter((x) => x.id !== rev.id) },
      "Avis supprimé",
    );
  };

  const handleToggleReviewFlag = (
    rev: { id: string; blocked?: boolean; locked?: boolean; banned?: boolean },
    flag: "blocked" | "locked" | "banned",
  ) => {
    const nextVal = !rev[flag];
    void persistData(
      {
        ...data,
        reviews: data.reviews.map((x) => (x.id === rev.id ? { ...x, [flag]: nextVal } : x)),
      },
      `Avis ${nextVal ? "mis à jour" : "réactivé"}`,
    );
  };

  const handleReplyStaffMessage = (messageId: string) => {
    const text = (staffMsgReplyDraft[messageId] ?? "").trim();
    if (!text) return;
    const nextMsgs = data.staffMessages.map((m) =>
      m.id === messageId
        ? {
            ...m,
            staffReply: text,
            repliedBy: staffName,
            repliedAt: new Date().toISOString(),
            readByStaff: true,
          }
        : m,
    );
    void persistData({ ...data, staffMessages: nextMsgs }, "Réponse au message enregistrée.");
    setStaffMsgReplyDraft((prev) => ({ ...prev, [messageId]: "" }));
  };

  // Actions en masse sur le staff + archivage stats + suppression
  const toggleSelectWorker = (workerId: string) => {
    setSelectedWorkerIds((prev) =>
      prev.includes(workerId) ? prev.filter((id) => id !== workerId) : [...prev, workerId],
    );
  };

  const handleBulkUpdateWorkers = () => {
    if (selectedWorkerIds.length === 0 || (!bulkTeamId && !bulkStatus)) return;
    const sel = new Set(selectedWorkerIds);
    const nextWorkers = data.workers.map((w) =>
      sel.has(w.id)
        ? {
            ...w,
            teamId: bulkTeamId || w.teamId,
            status: bulkStatus || w.status,
          }
        : w,
    );
    void persistData(
      { ...data, workers: nextWorkers },
      `${selectedWorkerIds.length} membre(s) mis à jour en masse.`,
    );
    setSelectedWorkerIds([]);
    setBulkTeamId("");
    setBulkStatus("");
  };

  const handleBulkArchiveStats = () => {
    if (selectedWorkerIds.length === 0) return;
    const sel = new Set(selectedWorkerIds);
    const now = new Date().toISOString();
    const nextWorkers = data.workers.map((w) => {
      if (!sel.has(w.id)) return w;
      const snap = {
        archivedAt: now,
        performanceScore: w.performanceScore,
        onTimeRate: w.onTimeRate,
        completedTasks: w.completedTasks,
      };
      return {
        ...w,
        archivedStatsSnapshot: [snap, ...(w.archivedStatsSnapshot ?? [])],
      };
    });
    void persistData(
      { ...data, workers: nextWorkers },
      `Statistiques archivées pour ${selectedWorkerIds.length} membre(s).`,
    );
    setSelectedWorkerIds([]);
  };

  const handleBulkDeleteWorkers = () => {
    if (selectedWorkerIds.length === 0) return;
    const sel = new Set(selectedWorkerIds);
    const nextWorkers = data.workers.filter((w) => !sel.has(w.id));
    void persistData(
      { ...data, workers: nextWorkers },
      `${selectedWorkerIds.length} membre(s) supprimé(s).`,
    );
    setSelectedWorkerIds([]);
  };

  const handleMarkStaffMessageRead = async (messageId: string, who: "admin" | "staff") => {
    const nextMsgs = data.staffMessages.map((m) =>
      m.id === messageId
        ? {
            ...m,
            readByAdmin: who === "admin" ? true : m.readByAdmin,
            readByStaff: who === "staff" ? true : m.readByStaff,
          }
        : m,
    );
    void persistData(
      { ...data, staffMessages: nextMsgs },
      `Message marqué lu (${who === "admin" ? "Admin" : "Staff"}).`,
    );
  };

  const handleMarkOrderPaid = async (orderId: string) => {
    try {
      const res = await fetch("/api/loyalty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_order_paid", orderId }),
      });
      const json = (await res.json()) as { data?: CrmData; error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Impossible de valider le paiement.", null);
        return;
      }
      if (json.data) {
        const normalized = normalizeCrmData(json.data);
        setData(normalized);
        try {
          localStorage.setItem(CRM_LOCAL_STORAGE_KEY, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        showToast("Commande marquée payée et points fidélité attribués !", null);
      }
    } catch {
      showToast("Erreur réseau lors de la validation.", null);
    }
  };

  const selectedWorker = selectedWorkerId ? workerById.get(selectedWorkerId) ?? null : null;

  const unreadStaffMsgs = data.staffMessages.filter((m) => !m.readByAdmin || !m.readByStaff).length;
  const pendingOrdersCount = data.loyaltyOrders.filter((o) => o.status === "en_attente").length;

  const tabs: { id: TabId; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: "overview", label: "Vue d'ensemble", icon: LayoutDashboard },
    { id: "teams", label: "Équipes & Staff", icon: Users, badge: data.workers.length },
    { id: "planning", label: "Planning", icon: Calendar, badge: data.shifts.length },
    { id: "complaints", label: "Plaintes", icon: AlertTriangle, badge: kpis.openComplaints },
    { id: "reviews", label: "Avis", icon: Star, badge: data.reviews.length },
    { id: "staff_messages", label: "Messages Staff", icon: Mail, badge: unreadStaffMsgs },
    { id: "loyalty", label: "Fidélité & Commandes", icon: Gift, badge: pendingOrdersCount },
    { id: "chat", label: "Chat Staff", icon: MessageSquare, badge: data.chatMessages.length },
  ];

  if (loading) {
    return (
      <div className="py-20 text-center text-[#E8D8B8]/50 text-sm">
        Chargement du CRM restaurant…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#E8D8B8]/50 text-xs">
            <span>Équipiers actifs</span>
            <Users className="w-4 h-4 text-[#C59A4A]" />
          </div>
          <p className="text-2xl font-bold text-[#E8D8B8] mt-2">
            {kpis.activeWorkers} <span className="text-sm font-normal text-[#E8D8B8]/40">/ {data.workers.length}</span>
          </p>
          <p className="text-[11px] text-[#C59A4A] mt-1">Score moy. {kpis.avgScore}%</p>
        </div>

        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#E8D8B8]/50 text-xs">
            <span>Shifts actifs / jour</span>
            <Calendar className="w-4 h-4 text-[#C59A4A]" />
          </div>
          <p className="text-2xl font-bold text-[#E8D8B8] mt-2">{kpis.todayShifts}</p>
          <p className="text-[11px] text-[#E8D8B8]/45 mt-1">{data.shifts.length} shifts planifiés</p>
        </div>

        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#E8D8B8]/50 text-xs">
            <span>Plaintes ouvertes</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-amber-300 mt-2">{kpis.openComplaints}</p>
          <p className="text-[11px] text-[#E8D8B8]/45 mt-1">{data.complaints.length} au total</p>
        </div>

        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#E8D8B8]/50 text-xs">
            <span>Satisfaction avis</span>
            <Star className="w-4 h-4 text-[#C59A4A]" />
          </div>
          <p className="text-2xl font-bold text-[#C59A4A] mt-2">{kpis.avgRating}/5</p>
          <p className="text-[11px] text-[#E8D8B8]/45 mt-1">{data.reviews.length} avis clients</p>
        </div>
      </div>

      {/* Barre outils : Recherche + Export/Import + Sample */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-3 sm:p-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#C59A4A]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher un équipier, un shift, une plainte, un avis..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#E8D8B8] placeholder:text-[#E8D8B8]/30 focus:border-[#C59A4A] outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.workers.length === 0 && (
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] text-xs font-bold hover:opacity-90"
            >
              <Sparkles className="w-3.5 h-3.5" />
              + Charger exemple restaurant
            </button>
          )}
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-xs text-[#E8D8B8]/80 hover:border-[#C59A4A]/50"
          >
            <Download className="w-3.5 h-3.5 text-[#C59A4A]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-xs text-[#E8D8B8]/80 hover:border-[#C59A4A]/50"
          >
            <Upload className="w-3.5 h-3.5 text-[#C59A4A]" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImportJson(e)}
            className="hidden"
          />
          {saving && <span className="text-[11px] text-[#C59A4A]">Synchro…</span>}
        </div>
      </div>

      {/* Onglets segmentés */}
      <div className="flex items-center gap-1.5 bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-1.5 overflow-x-auto">
        {tabs.map(({ id, label, icon: Icon, badge }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all ${
                active
                  ? "bg-[#C59A4A] text-[#171310] font-bold shadow"
                  : "text-[#E8D8B8]/65 hover:text-[#E8D8B8] hover:bg-[#4A2C20]/30"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              {typeof badge === "number" && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    active ? "bg-[#171310]/20 text-[#171310]" : "bg-[#4A2C20]/60 text-[#C59A4A]"
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1 : VUE D'ENSEMBLE ── */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          <CrmInsightsWidgets
            workers={data.workers}
            shifts={data.shifts}
            complaints={data.complaints}
            reviews={data.reviews}
            onSelectWorker={(id) => setSelectedWorkerId(id)}
          />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                Équipe (clic = Fiche 360°)
              </h3>
              <button
                type="button"
                onClick={() => setWorkerModalOpen(true)}
                className="inline-flex items-center gap-1 text-xs text-[#C59A4A] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Nouvel équipier
              </button>
            </div>

            {filteredWorkers.length === 0 ? (
              <div className="text-center py-8 space-y-3">
                <p className="text-sm text-[#E8D8B8]/45">Aucun travailleur enregistré.</p>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold"
                >
                  <Sparkles className="w-3.5 h-3.5" /> + Charger exemple restaurant
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredWorkers.map((w) => {
                  const team = teamById.get(w.teamId);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWorkerId(w.id)}
                      className="text-left bg-[#0F0D0A] border border-[#4A2C20]/60 hover:border-[#C59A4A]/60 rounded-xl p-4 transition-all group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#E8D8B8] group-hover:text-[#C59A4A] transition-colors">
                          {w.name}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4A2C20]/50 text-[#C59A4A]">
                          {w.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#E8D8B8]/55 mt-0.5">{w.role}</p>
                      <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#4A2C20]/40 text-xs">
                        {team ? (
                          <span
                            className="text-[10px] px-2 py-0.5 rounded-full font-semibold text-[#171310]"
                            style={{ backgroundColor: team.color || "#C59A4A" }}
                          >
                            {team.name}
                          </span>
                        ) : (
                          <span className="text-[#E8D8B8]/35">Sans équipe</span>
                        )}
                        <span className="text-[#C59A4A] font-semibold">
                          {w.performanceScore}% · {w.onTimeRate}% ponct.
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                Plaintes récentes
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab("complaints")}
                className="text-xs text-[#C59A4A] hover:underline"
              >
                Tout voir
              </button>
            </div>
            {data.complaints.length === 0 ? (
              <p className="text-sm text-[#E8D8B8]/40">Aucune plainte enregistrée.</p>
            ) : (
              <div className="space-y-2.5">
                {data.complaints.slice(0, 4).map((c) => {
                  const assigned = c.workerId ? workerById.get(c.workerId) : undefined;
                  return (
                    <div
                      key={c.id}
                      className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#E8D8B8] truncate">{c.title}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#4A2C20]/60 text-[#C59A4A]">
                          {c.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#E8D8B8]/50">Client : {c.clientName}</p>
                      {assigned && (
                        <button
                          type="button"
                          onClick={() => setSelectedWorkerId(assigned.id)}
                          className="text-[11px] text-[#C59A4A] hover:underline"
                        >
                          Assignée à {assigned.name}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* ── TAB 2 : ÉQUIPES & STAFF ── */}
      {activeTab === "teams" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                Équipes & Travailleurs
              </h3>
              {isAdmin && data.workers.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedWorkerIds(
                      selectedWorkerIds.length === data.workers.length
                        ? []
                        : data.workers.map((w) => w.id),
                    )
                  }
                  className="text-xs text-[#C59A4A] hover:underline"
                >
                  {selectedWorkerIds.length === data.workers.length
                    ? "Tout désélectionner"
                    : "Tout sélectionner"}
                </button>
              )}
            </div>
            <div className="flex gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setTeamModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4A2C20]/60 border border-[#C59A4A]/30 text-xs font-semibold text-[#E8D8B8] hover:bg-[#4A2C20]"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C59A4A]" /> Ajouter équipe
                </button>
              )}
              <button
                type="button"
                onClick={openCreateWorker}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter équipier
              </button>
            </div>
          </div>

          {/* Barre d'actions en masse (ADMIN uniquement) */}
          {isAdmin && selectedWorkerIds.length > 0 && (
            <div className="bg-[#130f0d] border border-[#C59A4A]/45 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold text-[#C59A4A]">
                {selectedWorkerIds.length} sélectionné(s) :
              </span>
              <select
                value={bulkTeamId}
                onChange={(e) => setBulkTeamId(e.target.value)}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-1.5 text-xs text-[#E8D8B8]"
              >
                <option value="">Équipe…</option>
                {data.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value as "" | WorkerStatus)}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-1.5 text-xs text-[#E8D8B8]"
              >
                <option value="">Statut…</option>
                <option value="actif">actif</option>
                <option value="repos">repos</option>
                <option value="absent">absent</option>
              </select>
              <button
                type="button"
                onClick={handleBulkUpdateWorkers}
                disabled={!bulkTeamId && !bulkStatus}
                className="px-3 py-1.5 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold disabled:opacity-40"
              >
                Appliquer
              </button>
              <button
                type="button"
                onClick={handleBulkArchiveStats}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#4A2C20]/60 text-[#E8D8B8] border border-[#C59A4A]/30 text-xs font-semibold hover:bg-[#4A2C20]"
              >
                <Archive className="w-3.5 h-3.5 text-[#C59A4A]" /> Archiver stats
              </button>
              <button
                type="button"
                onClick={handleBulkDeleteWorkers}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-950/60 text-red-300 border border-red-700/50 text-xs font-semibold hover:bg-red-900/60 ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" /> Supprimer
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.teams.map((t) => {
              const members = filteredWorkers.filter((w) => w.teamId === t.id);
              const avg = members.length
                ? Math.round(members.reduce((s, w) => s + w.performanceScore, 0) / members.length)
                : 0;
              return (
                <div
                  key={t.id}
                  className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-bold px-3 py-1 rounded-full text-[#171310] truncate"
                      style={{ backgroundColor: t.color || "#C59A4A" }}
                    >
                      {t.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-[#E8D8B8]/60">
                        {members.length} membre{members.length > 1 ? "s" : ""} · {avg}% moy.
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          title={`Destituer l'équipe ${t.name}`}
                          onClick={() => {
                            if (
                              !confirm(
                                `Destituer l'équipe « ${t.name} » ? Ses ${members.length} membre(s) seront détachés (sans équipe) mais conservés.`,
                              )
                            ) {
                              return;
                            }
                            const next: CrmData = {
                              ...data,
                              teams: data.teams.filter((tm) => tm.id !== t.id),
                              workers: data.workers.map((w) =>
                                w.teamId === t.id ? { ...w, teamId: "" } : w,
                              ),
                            };
                            void persistData(next, `Équipe « ${t.name} » destituée`);
                          }}
                          className="p-1.5 rounded-lg text-red-400/60 hover:text-red-300 hover:bg-red-950/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2">
                    {members.map((w) => {
                      const isChecked = selectedWorkerIds.includes(w.id);
                      return (
                      <div
                        key={w.id}
                        className={`w-full bg-[#0F0D0A] border rounded-xl p-3 flex items-center justify-between gap-2 transition-colors ${
                          isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/50 hover:border-[#C59A4A]/60"
                        }`}
                      >
                        {isAdmin && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectWorker(w.id)}
                            aria-label={`Sélectionner ${w.name}`}
                            className="accent-[#C59A4A] flex-shrink-0 cursor-pointer"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedWorkerId(w.id)}
                          className="text-left flex-1 min-w-0"
                        >
                          <p className="text-sm font-semibold text-[#E8D8B8] truncate">{w.name}</p>
                          <p className="text-xs text-[#E8D8B8]/50 truncate">
                            {w.role}
                            {w.archivedStatsSnapshot && w.archivedStatsSnapshot.length > 0
                              ? ` · ${w.archivedStatsSnapshot.length} archive(s)`
                              : ""}
                          </p>
                        </button>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-xs font-bold text-[#C59A4A]">{w.performanceScore}%</span>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditWorker(w)}
                                title="Modifier cet équipier"
                                className="p-1.5 rounded-lg text-[#E8D8B8]/40 hover:text-[#C59A4A] hover:bg-[#4A2C20]/40 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!confirm(`Supprimer ${w.name} (${w.role}) du personnel ?`)) return;
                                  const next: CrmData = {
                                    ...data,
                                    workers: data.workers.filter((wk) => wk.id !== w.id),
                                  };
                                  void persistData(next, `${w.name} supprimé du personnel`);
                                }}
                                title="Supprimer cet équipier"
                                className="p-1.5 rounded-lg text-red-400/45 hover:text-red-300 hover:bg-red-950/40 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 3 : PLANNING & SHIFTS MODIFIABLES ── */}
      {activeTab === "planning" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={dayFilter}
                onChange={(e) => setDayFilter(e.target.value)}
                className="bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
              {dayFilter && (
                <button
                  type="button"
                  onClick={() => setDayFilter("")}
                  className="text-xs text-[#C59A4A] hover:underline"
                >
                  Tous les jours
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={openCreateShift}
              disabled={data.workers.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" /> Planifier un shift
            </button>
          </div>

          {filteredShifts.length === 0 ? (
            <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-8 text-center text-sm text-[#E8D8B8]/45">
              Aucun shift trouvé pour ces critères.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredShifts.map((sh) => {
                const w = workerById.get(sh.workerId);
                return (
                  <div
                    key={sh.id}
                    className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => w && setSelectedWorkerId(w.id)}
                          className="text-base font-semibold text-[#E8D8B8] hover:text-[#C59A4A] transition-colors"
                        >
                          {w?.name ?? "Équipier inconnu"}
                        </button>
                        <p className="text-xs text-[#C59A4A] mt-0.5">
                          {sh.day} · {sh.start} – {sh.end} · {sh.station}
                        </p>
                      </div>
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#4A2C20]/60 text-[#E8D8B8]">
                        {sh.status}
                      </span>
                    </div>

                    {sh.note && <p className="text-xs text-[#E8D8B8]/60">{sh.note}</p>}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#4A2C20]/40">
                      {sh.status !== "en_cours" && sh.status !== "terminé" && (
                        <button
                          type="button"
                          onClick={() => handleQuickShiftStatus(sh.id, "en_cours")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-emerald-950/50 text-emerald-300 border border-emerald-700/40 hover:bg-emerald-900/50"
                        >
                          <Play className="w-3 h-3" /> Démarrer
                        </button>
                      )}
                      {sh.status !== "terminé" && (
                        <button
                          type="button"
                          onClick={() => handleQuickShiftStatus(sh.id, "terminé")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-[#4A2C20]/50 text-[#E8D8B8] border border-[#4A2C20] hover:bg-[#4A2C20]"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Terminer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditShift(sh)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-[#C59A4A]/15 text-[#C59A4A] border border-[#C59A4A]/30 hover:bg-[#C59A4A]/25 ml-auto"
                      >
                        <Edit3 className="w-3 h-3" /> Modifier
                      </button>
                      {sh.pendingAdminApproval && (
                        isAdmin ? (
                          <button
                            type="button"
                            onClick={() => handleApproveShift(sh.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-emerald-600/25 text-emerald-300 border border-emerald-500/40"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Valider ({sh.proposedBy ?? "Staff"})
                          </button>
                        ) : (
                          <span className="text-[10px] px-2 py-1 rounded-lg bg-amber-950/60 text-amber-300 border border-amber-700/40">
                            Attente validation Admin
                          </span>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4 : PLAINTES AVEC ASSIGNATION 1 CLIC ── */}
      {activeTab === "complaints" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "nouvelle", "en_cours", "résolue"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setComplaintFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                    complaintFilter === st
                      ? "bg-[#C59A4A] text-[#171310] font-bold"
                      : "bg-[#1a1614] border border-[#4A2C20]/60 text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
                  }`}
                >
                  {st === "all" ? "Toutes" : st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setComplaintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> Nouvelle plainte
            </button>
          </div>

          {isAdmin && (
            <BulkSelectionBar
              count={selectedComplaintIds.length}
              label="plainte(s)"
              onClear={() => setSelectedComplaintIds([])}
              onBlock={() => {
                const next = {
                  ...data,
                  complaints: data.complaints.map((x) =>
                    selectedComplaintIds.includes(x.id) ? { ...x, blocked: true } : x,
                  ),
                };
                void persistData(next, `${selectedComplaintIds.length} plainte(s) bloquée(s)`);
                setSelectedComplaintIds([]);
              }}
              onLock={() => {
                const next = {
                  ...data,
                  complaints: data.complaints.map((x) =>
                    selectedComplaintIds.includes(x.id) ? { ...x, locked: true } : x,
                  ),
                };
                void persistData(next, `${selectedComplaintIds.length} plainte(s) verrouillée(s)`);
                setSelectedComplaintIds([]);
              }}
              onBan={() => {
                const next = {
                  ...data,
                  complaints: data.complaints.map((x) =>
                    selectedComplaintIds.includes(x.id) ? { ...x, banned: true } : x,
                  ),
                };
                void persistData(next, `${selectedComplaintIds.length} plainte(s) bannie(s)`);
                setSelectedComplaintIds([]);
              }}
              onRestore={() => {
                const next = {
                  ...data,
                  complaints: data.complaints.map((x) =>
                    selectedComplaintIds.includes(x.id)
                      ? { ...x, blocked: false, locked: false, banned: false }
                      : x,
                  ),
                };
                void persistData(next, `${selectedComplaintIds.length} plainte(s) réactivée(s)`);
                setSelectedComplaintIds([]);
              }}
              onDelete={() => {
                if (!confirm(`Supprimer ${selectedComplaintIds.length} plainte(s) sélectionnée(s) ?`)) return;
                const next = {
                  ...data,
                  complaints: data.complaints.filter((x) => !selectedComplaintIds.includes(x.id)),
                };
                void persistData(next, `${selectedComplaintIds.length} plainte(s) supprimée(s)`);
                setSelectedComplaintIds([]);
              }}
            />
          )}

          {filteredComplaints.length === 0 ? (
            <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-8 text-center text-sm text-[#E8D8B8]/45">
              Aucune plainte dans cette catégorie.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredComplaints.map((c) => {
                const assigned = c.workerId ? workerById.get(c.workerId) : undefined;
                const isChecked = selectedComplaintIds.includes(c.id);
                return (
                  <div
                    key={c.id}
                    className={`bg-[#1a1614] border rounded-2xl p-4 space-y-3 ${
                      isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        {isAdmin && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              setSelectedComplaintIds((prev) =>
                                prev.includes(c.id)
                                  ? prev.filter((id) => id !== c.id)
                                  : [...prev, c.id],
                              )
                            }
                            aria-label={`Sélectionner la plainte ${c.title}`}
                            className="mt-1 accent-[#C59A4A] shrink-0 cursor-pointer"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-base font-semibold text-[#E8D8B8]">{c.title}</h4>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-950/60 text-amber-300 border border-amber-700/40">
                              {c.severity}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4A2C20]/60 text-[#C59A4A]">
                              {c.status}
                            </span>
                            <ModerationBadges flags={c} />
                          </div>
                          <p className="text-xs text-[#E8D8B8]/60 mt-1">
                            Client : <strong className="text-[#E8D8B8]">{c.clientName}</strong> — {c.description}
                          </p>
                        </div>
                      </div>

                      {isAdmin && (
                        <ModerationActionMenu
                          flags={c}
                          onView={() =>
                            alert(
                              `Plainte : ${c.title}\nClient : ${c.clientName}\nGravité : ${c.severity}\nStatut : ${c.status}\n\n${c.description}`,
                            )
                          }
                          onEdit={() => handleEditComplaint(c)}
                          onDelete={() => handleDeleteComplaint(c)}
                          onToggleBlock={() => handleToggleComplaintFlag(c, "blocked")}
                          onToggleLock={() => handleToggleComplaintFlag(c, "locked")}
                          onToggleBan={() => handleToggleComplaintFlag(c, "banned")}
                        />
                      )}

                      {c.status !== "résolue" && (
                        <button
                          type="button"
                          onClick={() => handleResolveComplaint(c.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/35"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Marquer résolue
                        </button>
                      )}
                      {c.pendingAdminApproval && (
                        isAdmin ? (
                          <button
                            type="button"
                            onClick={() => handleApproveComplaint(c.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs bg-emerald-600/25 text-emerald-300 border border-emerald-500/40"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Valider ({c.proposedBy ?? "Staff"})
                          </button>
                        ) : (
                          <span className="text-[10px] px-2 py-1 rounded-lg bg-amber-950/60 text-amber-300 border border-amber-700/40">
                            Attente validation Admin
                          </span>
                        )
                      )}
                    </div>

                    {/* Barre d'assignation rapide en 1 clic */}
                    <div className="pt-2 border-t border-[#4A2C20]/40 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#E8D8B8]/50 mr-1">
                        Assigner en 1 clic :
                      </span>
                      {data.workers.map((w) => {
                        const isAssigned = c.workerId === w.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() =>
                              isAssigned
                                ? setSelectedWorkerId(w.id)
                                : handleAssignComplaint(c.id, w.id)
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs transition-colors ${
                              isAssigned
                                ? "bg-[#C59A4A] text-[#171310] font-bold"
                                : "bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/75 hover:border-[#C59A4A]"
                            }`}
                          >
                            {isAssigned ? `✓ ${w.name}` : `+ ${w.name}`}
                          </button>
                        );
                      })}
                      {assigned && (
                        <button
                          type="button"
                          onClick={() => setSelectedWorkerId(assigned.id)}
                          className="ml-auto text-xs text-[#C59A4A] hover:underline"
                        >
                          Voir fiche {assigned.name} →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 5 : AVIS CLIENTS ── */}
      {activeTab === "reviews" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {isAdmin && selectedReviewIds.length > 0 && (
            <div className="md:col-span-2">
              <BulkSelectionBar
                count={selectedReviewIds.length}
                label="avis"
                onClear={() => setSelectedReviewIds([])}
                onBlock={() => {
                  void persistData(
                    {
                      ...data,
                      reviews: data.reviews.map((x) =>
                        selectedReviewIds.includes(x.id) ? { ...x, blocked: true } : x,
                      ),
                    },
                    `${selectedReviewIds.length} avis bloqué(s)`,
                  );
                  setSelectedReviewIds([]);
                }}
                onLock={() => {
                  void persistData(
                    {
                      ...data,
                      reviews: data.reviews.map((x) =>
                        selectedReviewIds.includes(x.id) ? { ...x, locked: true } : x,
                      ),
                    },
                    `${selectedReviewIds.length} avis verrouillé(s)`,
                  );
                  setSelectedReviewIds([]);
                }}
                onBan={() => {
                  void persistData(
                    {
                      ...data,
                      reviews: data.reviews.map((x) =>
                        selectedReviewIds.includes(x.id) ? { ...x, banned: true } : x,
                      ),
                    },
                    `${selectedReviewIds.length} avis banni(s)`,
                  );
                  setSelectedReviewIds([]);
                }}
                onRestore={() => {
                  void persistData(
                    {
                      ...data,
                      reviews: data.reviews.map((x) =>
                        selectedReviewIds.includes(x.id)
                          ? { ...x, blocked: false, locked: false, banned: false }
                          : x,
                      ),
                    },
                    `${selectedReviewIds.length} avis réactivé(s)`,
                  );
                  setSelectedReviewIds([]);
                }}
                onDelete={() => {
                  if (!confirm(`Supprimer ${selectedReviewIds.length} avis sélectionné(s) ?`)) return;
                  void persistData(
                    {
                      ...data,
                      reviews: data.reviews.filter((x) => !selectedReviewIds.includes(x.id)),
                    },
                    `${selectedReviewIds.length} avis supprimé(s)`,
                  );
                  setSelectedReviewIds([]);
                }}
              />
            </div>
          )}

          {filteredReviews.length === 0 ? (
            <div className="md:col-span-2 bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-8 text-center text-sm text-[#E8D8B8]/45">
              Aucun avis client. Cliquez sur un équipier pour lui ajouter un avis.
            </div>
          ) : (
            filteredReviews.map((rev) => {
              const w = workerById.get(rev.workerId);
              const t = teamById.get(rev.teamId);
              const isChecked = selectedReviewIds.includes(rev.id);
              return (
                <div
                  key={rev.id}
                  className={`bg-[#1a1614] border rounded-2xl p-4 space-y-2 ${
                    isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/60"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isAdmin && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setSelectedReviewIds((prev) =>
                              prev.includes(rev.id)
                                ? prev.filter((id) => id !== rev.id)
                                : [...prev, rev.id],
                            )
                          }
                          aria-label={`Sélectionner l'avis de ${rev.author}`}
                          className="accent-[#C59A4A] shrink-0 cursor-pointer"
                        />
                      )}
                      <span className="font-semibold text-[#E8D8B8] truncate">{rev.author}</span>
                      <span className="text-xs text-[#C59A4A] shrink-0">
                        {"★".repeat(rev.rating)}
                        {"☆".repeat(Math.max(0, 5 - rev.rating))}
                      </span>
                      <ModerationBadges flags={rev} />
                    </div>
                    {isAdmin && (
                      <ModerationActionMenu
                        flags={rev}
                        onView={() =>
                          alert(`Avis de ${rev.author} (${rev.rating}/5)\n\n${rev.comment}`)
                        }
                        onEdit={() => handleEditReview(rev)}
                        onDelete={() => handleDeleteReview(rev)}
                        onToggleBlock={() => handleToggleReviewFlag(rev, "blocked")}
                        onToggleLock={() => handleToggleReviewFlag(rev, "locked")}
                        onToggleBan={() => handleToggleReviewFlag(rev, "banned")}
                      />
                    )}
                  </div>
                  <p className="text-sm text-[#E8D8B8]/75">{rev.comment}</p>
                  <div className="flex items-center gap-2 text-xs pt-1">
                    {w && (
                      <button
                        type="button"
                        onClick={() => setSelectedWorkerId(w.id)}
                        className="text-[#C59A4A] hover:underline"
                      >
                        {w.name}
                      </button>
                    )}
                    {t && <span className="text-[#E8D8B8]/40">· {t.name}</span>}
                  </div>
                  {rev.adminReply && (
                    <div className="bg-[#0F0D0A] border border-[#C59A4A]/30 rounded-xl p-2.5 text-xs">
                      <span className="text-[#C59A4A] font-semibold">
                        Réponse ({rev.repliedBy ?? "Équipe"}) :
                      </span>{" "}
                      <span className="text-[#E8D8B8]/80">{rev.adminReply}</span>
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Répondre à cet avis..."
                      value={reviewReplyDraft[rev.id] ?? ""}
                      onChange={(e) =>
                        setReviewReplyDraft((prev) => ({ ...prev, [rev.id]: e.target.value }))
                      }
                      className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-1.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyReview(rev.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold"
                    >
                      Répondre
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ── TAB 6 : CHAT STAFF ── */}
      {activeTab === "chat" && (
        <PublicWorkerChat
          initialMessages={data.chatMessages}
          initialWorkers={data.workers}
          isAdmin={isAdmin}
          initialTeams={data.teams}
          showPublicLink
          onMessagesChange={(msgs) => setData((prev) => ({ ...prev, chatMessages: msgs }))}
        />
      )}

      {/* ── TAB 7 : MESSAGES PRIVÉS AUX MEMBRES DU STAFF ── */}
      {activeTab === "staff_messages" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                Messages reçus depuis /equipe
              </h3>
              <p className="text-xs text-[#E8D8B8]/50">
                Consultables par l&apos;administration et par chaque membre du staff concerné.
              </p>
            </div>
            <select
              value={staffMsgFilterWorkerId}
              onChange={(e) => setStaffMsgFilterWorkerId(e.target.value)}
              className="bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8]"
            >
              <option value="">Tous les membres</option>
              {data.workers.map((w) => (
                <option key={w.id} value={w.id}>
                  Vue membre : {w.name}
                </option>
              ))}
            </select>
          </div>

          {data.staffMessages.filter(
            (m) => !staffMsgFilterWorkerId || m.workerId === staffMsgFilterWorkerId,
          ).length === 0 ? (
            <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-8 text-center text-sm text-[#E8D8B8]/45">
              Aucun message laissé aux membres pour le moment.
            </div>
          ) : (
            <div className="space-y-3">
              {data.staffMessages
                .filter((m) => !staffMsgFilterWorkerId || m.workerId === staffMsgFilterWorkerId)
                .map((m) => {
                  const target = workerById.get(m.workerId);
                  return (
                    <div
                      key={m.id}
                      className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[#E8D8B8]">
                            De : {m.authorName}
                          </span>
                          {m.authorContact && (
                            <span className="text-xs text-[#E8D8B8]/50">({m.authorContact})</span>
                          )}
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#C59A4A]/20 text-[#C59A4A]">
                            Pour : {target?.name ?? "Membre"}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#E8D8B8]/40">
                          {new Date(m.createdAt).toLocaleString("fr-FR")}
                        </span>
                      </div>
                      <p className="text-sm text-[#E8D8B8]/85">{m.text}</p>
                      {m.staffReply && (
                        <div className="bg-[#0F0D0A] border border-[#C59A4A]/30 rounded-xl p-2.5 text-xs">
                          <span className="text-[#C59A4A] font-semibold">
                            Réponse ({m.repliedBy ?? "Staff"}) :
                          </span>{" "}
                          <span className="text-[#E8D8B8]/85">{m.staffReply}</span>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Répondre à ce message..."
                          value={staffMsgReplyDraft[m.id] ?? ""}
                          onChange={(e) =>
                            setStaffMsgReplyDraft((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-1.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                        />
                        <button
                          type="button"
                          onClick={() => handleReplyStaffMessage(m.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold"
                        >
                          Répondre
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#4A2C20]/40 text-xs">
                        <button
                          type="button"
                          onClick={() => void handleMarkStaffMessageRead(m.id, "admin")}
                          disabled={m.readByAdmin}
                          className={`px-2.5 py-1 rounded-lg border ${
                            m.readByAdmin
                              ? "bg-emerald-950/50 border-emerald-700/40 text-emerald-300"
                              : "bg-[#0F0D0A] border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:border-[#C59A4A]"
                          }`}
                        >
                          {m.readByAdmin ? "✓ Lu par Admin" : "Marquer lu (Admin)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMarkStaffMessageRead(m.id, "staff")}
                          disabled={m.readByStaff}
                          className={`px-2.5 py-1 rounded-lg border ${
                            m.readByStaff
                              ? "bg-emerald-950/50 border-emerald-700/40 text-emerald-300"
                              : "bg-[#0F0D0A] border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:border-[#C59A4A]"
                          }`}
                        >
                          {m.readByStaff ? "✓ Lu par Membre" : "Marquer lu (Membre)"}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 8 : FIDÉLITÉ & COMMANDES ── */}
      {activeTab === "loyalty" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-3">
            <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
              Commandes Clients ({data.loyaltyOrders.length})
            </h3>
            {isAdmin && (
              <BulkSelectionBar
                count={selectedCrmOrderIds.length}
                label="commande(s)"
                onClear={() => setSelectedCrmOrderIds([])}
                onBlock={() => {
                  void persistData(
                    {
                      ...data,
                      loyaltyOrders: data.loyaltyOrders.map((x) =>
                        selectedCrmOrderIds.includes(x.id) ? { ...x, blocked: true } : x,
                      ),
                    },
                    `${selectedCrmOrderIds.length} commande(s) bloquée(s)`,
                  );
                  setSelectedCrmOrderIds([]);
                }}
                onLock={() => {
                  void persistData(
                    {
                      ...data,
                      loyaltyOrders: data.loyaltyOrders.map((x) =>
                        selectedCrmOrderIds.includes(x.id) ? { ...x, locked: true } : x,
                      ),
                    },
                    `${selectedCrmOrderIds.length} commande(s) verrouillée(s)`,
                  );
                  setSelectedCrmOrderIds([]);
                }}
                onBan={() => {
                  void persistData(
                    {
                      ...data,
                      loyaltyOrders: data.loyaltyOrders.map((x) =>
                        selectedCrmOrderIds.includes(x.id) ? { ...x, banned: true } : x,
                      ),
                    },
                    `${selectedCrmOrderIds.length} commande(s) bannie(s)`,
                  );
                  setSelectedCrmOrderIds([]);
                }}
                onRestore={() => {
                  void persistData(
                    {
                      ...data,
                      loyaltyOrders: data.loyaltyOrders.map((x) =>
                        selectedCrmOrderIds.includes(x.id)
                          ? { ...x, blocked: false, locked: false, banned: false }
                          : x,
                      ),
                    },
                    `${selectedCrmOrderIds.length} commande(s) réactivée(s)`,
                  );
                  setSelectedCrmOrderIds([]);
                }}
                onDelete={() => {
                  if (!confirm(`Supprimer ${selectedCrmOrderIds.length} commande(s) sélectionnée(s) ?`)) return;
                  void persistData(
                    {
                      ...data,
                      loyaltyOrders: data.loyaltyOrders.filter(
                        (x) => !selectedCrmOrderIds.includes(x.id),
                      ),
                    },
                    `${selectedCrmOrderIds.length} commande(s) supprimée(s)`,
                  );
                  setSelectedCrmOrderIds([]);
                }}
              />
            )}
            {data.loyaltyOrders.length === 0 ? (
              <p className="text-sm text-[#E8D8B8]/45">Aucune commande passée depuis /fidelite.</p>
            ) : (
              <div className="space-y-2.5">
                {data.loyaltyOrders.map((o) => {
                  const isChecked = selectedCrmOrderIds.includes(o.id);
                  return (
                    <div
                      key={o.id}
                      className={`bg-[#0F0D0A] border rounded-xl p-3.5 space-y-2 ${
                        isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          {isAdmin && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setSelectedCrmOrderIds((prev) =>
                                  prev.includes(o.id)
                                    ? prev.filter((id) => id !== o.id)
                                    : [...prev, o.id],
                                )
                              }
                              aria-label={`Sélectionner commande ${o.id}`}
                              className="mt-1 accent-[#C59A4A] shrink-0 cursor-pointer"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-semibold text-[#E8D8B8]">
                                {o.customerName} · {o.amountFcfa.toLocaleString("fr-FR")} FCFA
                              </p>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full ${
                                  o.status === "payée"
                                    ? "bg-emerald-950/60 text-emerald-300"
                                    : "bg-amber-950/60 text-amber-300"
                                }`}
                              >
                                {o.status}
                              </span>
                              <ModerationBadges flags={o} />
                            </div>
                            <p className="text-xs text-[#E8D8B8]/60 break-words">{o.itemsSummary}</p>
                            {o.rewardCodeUsed && (
                              <p className="text-[11px] text-[#C59A4A] mt-0.5">
                                Cadeau utilisé : {o.rewardCodeUsed}
                              </p>
                            )}
                          </div>
                        </div>
                        {isAdmin && (
                          <ModerationActionMenu
                            flags={o}
                            onView={() =>
                              alert(
                                `Commande #${o.id}\nClient : ${o.customerName}\nMontant : ${o.amountFcfa.toLocaleString("fr-FR")} FCFA (+${o.pointsEarned} pts)\nStatut : ${o.status}\nPaiement : ${o.paymentMethod ?? "—"}\nLivraison : ${o.deliveryMode ?? "—"}\n\n${o.itemsSummary}`,
                              )
                            }
                            onEdit={() => {
                              const nextSummary = prompt("Modifier le résumé de la commande :", o.itemsSummary);
                              if (nextSummary === null) return;
                              void persistData(
                                {
                                  ...data,
                                  loyaltyOrders: data.loyaltyOrders.map((x) =>
                                    x.id === o.id
                                      ? { ...x, itemsSummary: nextSummary.trim() || x.itemsSummary }
                                      : x,
                                  ),
                                },
                                "Commande modifiée",
                              );
                            }}
                            onDelete={() => {
                              if (!confirm(`Supprimer la commande de ${o.customerName} ?`)) return;
                              void persistData(
                                {
                                  ...data,
                                  loyaltyOrders: data.loyaltyOrders.filter((x) => x.id !== o.id),
                                },
                                "Commande supprimée",
                              );
                            }}
                            onToggleBlock={() =>
                              void persistData(
                                {
                                  ...data,
                                  loyaltyOrders: data.loyaltyOrders.map((x) =>
                                    x.id === o.id ? { ...x, blocked: !x.blocked } : x,
                                  ),
                                },
                                o.blocked ? "Commande débloquée" : "Commande bloquée",
                              )
                            }
                            onToggleLock={() =>
                              void persistData(
                                {
                                  ...data,
                                  loyaltyOrders: data.loyaltyOrders.map((x) =>
                                    x.id === o.id ? { ...x, locked: !x.locked } : x,
                                  ),
                                },
                                o.locked ? "Commande déverrouillée" : "Commande verrouillée",
                              )
                            }
                            onToggleBan={() =>
                              void persistData(
                                {
                                  ...data,
                                  loyaltyOrders: data.loyaltyOrders.map((x) =>
                                    x.id === o.id ? { ...x, banned: !x.banned } : x,
                                  ),
                                },
                                o.banned ? "Commande débannie" : "Commande bannie",
                              )
                            }
                          />
                        )}
                      </div>
                      {o.status === "en_attente" && (
                        <button
                          type="button"
                          onClick={() => void handleMarkOrderPaid(o.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Marquer payée (+{o.pointsEarned} pts)
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-3">
            <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
              Clients Fidélité ({data.customers.length})
            </h3>
            {isAdmin && (
              <BulkSelectionBar
                count={selectedCrmCustomerIds.length}
                label="client(s)"
                onClear={() => setSelectedCrmCustomerIds([])}
                onBlock={() => {
                  void persistData(
                    {
                      ...data,
                      customers: data.customers.map((x) =>
                        selectedCrmCustomerIds.includes(x.id) ? { ...x, blocked: true } : x,
                      ),
                    },
                    `${selectedCrmCustomerIds.length} client(s) bloqué(s)`,
                  );
                  setSelectedCrmCustomerIds([]);
                }}
                onLock={() => {
                  void persistData(
                    {
                      ...data,
                      customers: data.customers.map((x) =>
                        selectedCrmCustomerIds.includes(x.id) ? { ...x, locked: true } : x,
                      ),
                    },
                    `${selectedCrmCustomerIds.length} client(s) verrouillé(s)`,
                  );
                  setSelectedCrmCustomerIds([]);
                }}
                onBan={() => {
                  void persistData(
                    {
                      ...data,
                      customers: data.customers.map((x) =>
                        selectedCrmCustomerIds.includes(x.id) ? { ...x, banned: true } : x,
                      ),
                    },
                    `${selectedCrmCustomerIds.length} client(s) banni(s)`,
                  );
                  setSelectedCrmCustomerIds([]);
                }}
                onRestore={() => {
                  void persistData(
                    {
                      ...data,
                      customers: data.customers.map((x) =>
                        selectedCrmCustomerIds.includes(x.id)
                          ? { ...x, blocked: false, locked: false, banned: false }
                          : x,
                      ),
                    },
                    `${selectedCrmCustomerIds.length} client(s) réactivé(s)`,
                  );
                  setSelectedCrmCustomerIds([]);
                }}
                onDelete={() => {
                  if (!confirm(`Supprimer ${selectedCrmCustomerIds.length} client(s) sélectionné(s) ?`)) return;
                  void persistData(
                    {
                      ...data,
                      customers: data.customers.filter(
                        (x) => !selectedCrmCustomerIds.includes(x.id),
                      ),
                    },
                    `${selectedCrmCustomerIds.length} client(s) supprimé(s)`,
                  );
                  setSelectedCrmCustomerIds([]);
                }}
              />
            )}
            {data.customers.length === 0 ? (
              <p className="text-sm text-[#E8D8B8]/45">Aucun compte client créé sur /fidelite.</p>
            ) : (
              <div className="space-y-2.5">
                {data.customers.map((c) => {
                  const isChecked = selectedCrmCustomerIds.includes(c.id);
                  return (
                    <div
                      key={c.id}
                      className={`bg-[#0F0D0A] border rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 ${
                        isChecked ? "border-[#C59A4A]" : "border-[#4A2C20]/60"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        {isAdmin && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              setSelectedCrmCustomerIds((prev) =>
                                prev.includes(c.id)
                                  ? prev.filter((id) => id !== c.id)
                                  : [...prev, c.id],
                              )
                            }
                            aria-label={`Sélectionner client ${c.name}`}
                            className="mt-1 accent-[#C59A4A] shrink-0 cursor-pointer"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-semibold text-[#E8D8B8] truncate">{c.name}</p>
                            <ModerationBadges flags={c} />
                          </div>
                          <p className="text-xs text-[#E8D8B8]/50 truncate">
                            {c.phone} · {c.email}
                          </p>
                          <p className="text-[11px] text-[#C59A4A] mt-0.5 truncate">
                            QR : {c.qrCodeToken} · {c.points} pts · {c.totalSpentFcfa.toLocaleString("fr-FR")} FCFA · {c.rewardsClaimed.length} cadeau(x)
                          </p>
                        </div>
                      </div>
                      {isAdmin && (
                        <ModerationActionMenu
                          flags={c}
                          onView={() =>
                            alert(
                              `Client : ${c.name}\nTél : ${c.phone}\nEmail : ${c.email}\nQR : ${c.qrCodeToken}\nPoints : ${c.points} pts\nDépensé : ${c.totalSpentFcfa.toLocaleString("fr-FR")} FCFA\nCadeaux : ${c.rewardsClaimed.length}`,
                            )
                          }
                          onEdit={() => {
                            const nextName = prompt("Modifier le nom :", c.name);
                            if (nextName === null) return;
                            const nextPts = prompt("Ajuster les points fidélité :", String(c.points));
                            if (nextPts === null) return;
                            const ptsNum = Number(nextPts);
                            void persistData(
                              {
                                ...data,
                                customers: data.customers.map((x) =>
                                  x.id === c.id
                                    ? {
                                        ...x,
                                        name: nextName.trim() || x.name,
                                        points: Number.isFinite(ptsNum) ? Math.max(0, Math.round(ptsNum)) : x.points,
                                      }
                                    : x,
                                ),
                              },
                              "Client mis à jour",
                            );
                          }}
                          onDelete={() => {
                            if (!confirm(`Supprimer le client ${c.name} ?`)) return;
                            void persistData(
                              {
                                ...data,
                                customers: data.customers.filter((x) => x.id !== c.id),
                              },
                              "Client supprimé",
                            );
                          }}
                          onToggleBlock={() =>
                            void persistData(
                              {
                                ...data,
                                customers: data.customers.map((x) =>
                                  x.id === c.id ? { ...x, blocked: !x.blocked } : x,
                                ),
                              },
                              c.blocked ? "Client débloqué" : "Client bloqué",
                            )
                          }
                          onToggleLock={() =>
                            void persistData(
                              {
                                ...data,
                                customers: data.customers.map((x) =>
                                  x.id === c.id ? { ...x, locked: !x.locked } : x,
                                ),
                              },
                              c.locked ? "Client déverrouillé" : "Client verrouillé",
                            )
                          }
                          onToggleBan={() =>
                            void persistData(
                              {
                                ...data,
                                customers: data.customers.map((x) =>
                                  x.id === c.id ? { ...x, banned: !x.banned } : x,
                                ),
                              },
                              c.banned ? "Client débanni" : "Client banni",
                            )
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL FICHE COMBO 360° TRAVAILLEUR ── */}
      <WorkerDetailModal
        worker={selectedWorker}
        team={selectedWorker ? teamById.get(selectedWorker.teamId) : undefined}
        teamWorkers={
          selectedWorker ? data.workers.filter((w) => w.teamId === selectedWorker.teamId) : []
        }
        shifts={data.shifts}
        reviews={data.reviews}
        complaints={data.complaints}
        onClose={() => setSelectedWorkerId(null)}
        onEditWorker={
          isAdmin
            ? (w) => {
                setSelectedWorkerId(null);
                openEditWorker(w);
              }
            : undefined
        }
        onResolveComplaint={handleResolveComplaint}
        onAddReview={(rev) => {
          const newRev = {
            ...rev,
            id: `rev-${crypto.randomUUID().slice(0, 6)}`,
            createdAt: new Date().toISOString(),
          };
          void persistData({ ...data, reviews: [newRev, ...data.reviews] }, "Avis client ajouté.");
        }}
      />

      {/* ── MODAL AJOUT ÉQUIPE ── */}
      {teamModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddTeam}
            className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/40 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                Nouvelle équipe
              </h3>
              <button type="button" onClick={() => setTeamModalOpen(false)} className="text-[#E8D8B8]/50">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Nom de l'équipe (ex: Cuisine, Bar)"
              value={teamForm.name}
              onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <div className="flex items-center gap-3">
              <label className="text-xs text-[#E8D8B8]/60">Couleur badge :</label>
              <input
                type="color"
                value={teamForm.color}
                onChange={(e) => setTeamForm({ ...teamForm, color: e.target.value })}
                className="w-10 h-8 rounded cursor-pointer bg-transparent"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] font-bold text-sm"
            >
              Créer l&apos;équipe
            </button>
          </form>
        </div>
      )}

      {/* ── MODAL AJOUT / ÉDITION ÉQUIPIER ── */}
      {workerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveWorker}
            className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/40 rounded-2xl p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                {editingWorker ? `Modifier ${editingWorker.name}` : "Nouvel équipier"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setWorkerModalOpen(false);
                  setEditingWorker(null);
                }}
                className="text-[#E8D8B8]/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Nom complet"
              value={workerForm.name}
              onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <div className="space-y-1.5">
              <input
                type="text"
                required
                placeholder="Poste / Rôle (ex: Chef d'équipe, Chef cuisinier…)"
                value={workerForm.role}
                onChange={(e) => setWorkerForm({ ...workerForm, role: e.target.value })}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Chef d'équipe",
                  "Chef cuisinier",
                  "Chef nettoyage",
                  "Chef barman",
                  "Serveur",
                  "Barman",
                  "Cuisinier",
                  "Plongeur",
                  "Hôtesse",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWorkerForm({ ...workerForm, role: preset })}
                    className={`px-2 py-1 rounded-lg text-[10px] border transition-colors ${
                      workerForm.role === preset
                        ? "bg-[#C59A4A] text-[#171310] border-[#C59A4A] font-bold"
                        : "bg-[#0F0D0A] text-[#E8D8B8]/65 border-[#4A2C20]/60 hover:border-[#C59A4A]/50"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={workerForm.teamId}
                onChange={(e) => setWorkerForm({ ...workerForm, teamId: e.target.value })}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8]"
              >
                <option value="">Sélectionner une équipe…</option>
                {data.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                value={workerForm.status}
                onChange={(e) =>
                  setWorkerForm({ ...workerForm, status: e.target.value as WorkerStatus })
                }
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8]"
              >
                <option value="actif">Statut : actif</option>
                <option value="repos">Statut : repos</option>
                <option value="absent">Statut : absent</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Téléphone (+237...)"
              value={workerForm.phone}
              onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-[#E8D8B8]/50 mb-1">Score %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={workerForm.performanceScore}
                  onChange={(e) =>
                    setWorkerForm({ ...workerForm, performanceScore: Number(e.target.value) })
                  }
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-sm text-[#E8D8B8]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#E8D8B8]/50 mb-1">Ponctualité %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={workerForm.onTimeRate}
                  onChange={(e) =>
                    setWorkerForm({ ...workerForm, onTimeRate: Number(e.target.value) })
                  }
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-sm text-[#E8D8B8]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#E8D8B8]/50 mb-1">Tâches</label>
                <input
                  type="number"
                  min={0}
                  value={workerForm.completedTasks}
                  onChange={(e) =>
                    setWorkerForm({ ...workerForm, completedTasks: Number(e.target.value) })
                  }
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-sm text-[#E8D8B8]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] font-bold text-sm"
            >
              {editingWorker ? "Enregistrer les modifications" : "Ajouter l'équipier"}
            </button>
          </form>
        </div>
      )}

      {/* ── MODAL AJOUT / ÉDITION SHIFT ── */}
      {shiftModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveShift}
            className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/40 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                {editingShift ? "Modifier le shift" : "Planifier un shift"}
              </h3>
              <button type="button" onClick={() => setShiftModalOpen(false)} className="text-[#E8D8B8]/50">
                <X className="w-5 h-5" />
              </button>
            </div>
            <select
              required
              value={shiftForm.workerId}
              onChange={(e) => setShiftForm({ ...shiftForm, workerId: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            >
              {data.workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.role})
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={shiftForm.day}
              onChange={(e) => setShiftForm({ ...shiftForm, day: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                required
                value={shiftForm.start}
                onChange={(e) => setShiftForm({ ...shiftForm, start: e.target.value })}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8]"
              />
              <input
                type="time"
                required
                value={shiftForm.end}
                onChange={(e) => setShiftForm({ ...shiftForm, end: e.target.value })}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8]"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Poste / Station"
              value={shiftForm.station}
              onChange={(e) => setShiftForm({ ...shiftForm, station: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <select
              value={shiftForm.status}
              onChange={(e) => setShiftForm({ ...shiftForm, status: e.target.value as ShiftStatus })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            >
              <option value="planifié">planifié</option>
              <option value="en_cours">en_cours</option>
              <option value="modifié">modifié</option>
              <option value="terminé">terminé</option>
            </select>
            <input
              type="text"
              placeholder="Note optionnelle"
              value={shiftForm.note}
              onChange={(e) => setShiftForm({ ...shiftForm, note: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] font-bold text-sm"
            >
              {editingShift ? "Enregistrer les modifications" : "Créer le shift"}
            </button>
          </form>
        </div>
      )}

      {/* ── MODAL NOUVELLE PLAINTE ── */}
      {complaintModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddComplaint}
            className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/40 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                Nouvelle plainte
              </h3>
              <button type="button" onClick={() => setComplaintModalOpen(false)} className="text-[#E8D8B8]/50">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Titre de la plainte"
              value={complaintForm.title}
              onChange={(e) => setComplaintForm({ ...complaintForm, title: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <input
              type="text"
              placeholder="Nom du client"
              value={complaintForm.clientName}
              onChange={(e) => setComplaintForm({ ...complaintForm, clientName: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <textarea
              rows={3}
              placeholder="Description..."
              value={complaintForm.description}
              onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-2.5 text-sm text-[#E8D8B8]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={complaintForm.severity}
                onChange={(e) =>
                  setComplaintForm({ ...complaintForm, severity: e.target.value as ComplaintSeverity })
                }
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8]"
              >
                <option value="faible">Sévérité : faible</option>
                <option value="moyenne">Sévérité : moyenne</option>
                <option value="urgente">Sévérité : urgente</option>
              </select>
              <select
                value={complaintForm.workerId}
                onChange={(e) => setComplaintForm({ ...complaintForm, workerId: e.target.value })}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-sm text-[#E8D8B8]"
              >
                <option value="">Non assignée</option>
                {data.workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] font-bold text-sm"
            >
              Enregistrer la plainte
            </button>
          </form>
        </div>
      )}

      {/* ── TOAST AVEC BOUTON ANNULER / UNDO ── */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#130f0d] border border-[#C59A4A]/60 text-[#E8D8B8] rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-3 max-w-sm">
          <span className="text-sm flex-1">{toast.message}</span>
          {toast.previousData && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Annuler
            </button>
          )}
          <button type="button" onClick={() => setToast(null)} className="text-[#E8D8B8]/40 hover:text-[#E8D8B8]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
