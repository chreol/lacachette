export type WorkerStatus = "actif" | "repos" | "absent";
export type ShiftStatus = "planifié" | "en_cours" | "modifié" | "terminé";
export type ComplaintSeverity = "faible" | "moyenne" | "urgente";
export type ComplaintStatus = "nouvelle" | "en_cours" | "résolue";

export interface Team {
  id: string;
  name: string;
  color: string;
}

export interface ArchivedStatsSnapshot {
  archivedAt: string;
  performanceScore: number;
  onTimeRate: number;
  completedTasks: number;
}

export interface ModerationFlags {
  blocked?: boolean;
  locked?: boolean;
  banned?: boolean;
}

export interface Worker extends ModerationFlags {
  id: string;
  name: string;
  role: string;
  teamId: string;
  phone: string;
  performanceScore: number;
  onTimeRate: number;
  completedTasks: number;
  status: WorkerStatus;
  archived?: boolean;
  archivedStatsSnapshot?: ArchivedStatsSnapshot[];
}

export interface Shift {
  id: string;
  workerId: string;
  day: string;
  start: string;
  end: string;
  station: string;
  status: ShiftStatus;
  note: string;
  pendingAdminApproval?: boolean;
  proposedBy?: string;
  proposedChangeSummary?: string;
}

export interface Complaint extends ModerationFlags {
  id: string;
  title: string;
  clientName: string;
  description: string;
  severity: ComplaintSeverity;
  status: ComplaintStatus;
  workerId: string;
  createdAt: string;
  pendingAdminApproval?: boolean;
  proposedBy?: string;
  proposedChangeSummary?: string;
}

export interface Review extends ModerationFlags {
  id: string;
  author: string;
  rating: number;
  comment: string;
  workerId: string;
  teamId: string;
  createdAt: string;
  adminReply?: string;
  repliedBy?: string;
  repliedAt?: string;
}

export interface ChatMessage extends ModerationFlags {
  id: string;
  senderName: string;
  senderRole: string;
  workerId: string;
  text: string;
  createdAt: string;
  pinned: boolean;
}

export interface VisitorChatMessage {
  id: string;
  author: string;
  rating: number;
  comment: string;
  space?: string;
  workerId?: string;
  teamId?: string;
  createdAt: string;
  reviewId: string;
}

export interface StaffMessage {
  id: string;
  workerId: string;
  authorName: string;
  authorContact?: string;
  text: string;
  createdAt: string;
  readByAdmin: boolean;
  readByStaff: boolean;
  staffReply?: string;
  repliedBy?: string;
  repliedAt?: string;
}

export type OtpChannel = "email" | "telegram";

export interface StaffAuthPreference {
  channel: OtpChannel;
  telegramChatId?: string;
}

export interface LoyaltyTier {
  id: string;
  pointsRequired: number;
  title: string;
  description: string;
  options: string[];
}

export const LOYALTY_TIERS: LoyaltyTier[] = [
  {
    id: "tier-50",
    pointsRequired: 50,
    title: "Boisson Offerte",
    description: "Un rafraîchissement ou cocktail signature offert",
    options: ["Cocktail Signature offert", "2 Boissons Softs offertes"],
  },
  {
    id: "tier-100",
    pointsRequired: 100,
    title: "Entrée Offerte",
    description: "Une entrée au choix offerte sur votre commande",
    options: ["Assiette de Brochettes offerte", "Pastels Maison offerts"],
  },
  {
    id: "tier-200",
    pointsRequired: 200,
    title: "Menu / Plat Offert",
    description: "Un plat principal ou menu complet offert",
    options: ["Plat Principal au choix offert", "Menu Complet La Cachette offert"],
  },
  {
    id: "tier-350",
    pointsRequired: 350,
    title: "Avantage Privilège",
    description: "Bouteille sélectionnée ou remise immédiate",
    options: ["Réduction -20% sur l'addition", "Bouteille Vin Maison offerte"],
  },
  {
    id: "tier-500",
    pointsRequired: 500,
    title: "Expérience VIP Lounge",
    description: "Accès VIP prioritaire et plateau dégustation",
    options: ["Plateau Dégustation VIP offert", "Table VIP réservée + Cocktail duo"],
  },
];

export interface CustomerReward {
  id: string;
  tierId: string;
  label: string;
  code: string;
  status: "disponible" | "utilisé";
  claimedAt: string;
  usedAt?: string;
}

export interface CustomerAccount extends ModerationFlags {
  id: string;
  uuid?: string;
  memberNumber?: number;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  qrCodeToken: string;
  points: number;
  totalPointsEarned?: number;
  totalSpentFcfa: number;
  createdAt: string;
  rewardsClaimed: CustomerReward[];
  referredByCode?: string;
  referredByCustomerId?: string;
  referralRewarded?: boolean;
  referralPointsEarned?: number;
  referralsCount?: number;
  resetOtpHash?: string;
  resetOtpExpiresAt?: string;
}

/**
 * Formate le numéro unique client au format #011020260001, #011020260002...
 */
export function formatMemberNumber(memberNumber?: number, fallbackSeq = 1): string {
  const n = typeof memberNumber === "number" && memberNumber > 0 ? memberNumber : fallbackSeq;
  if (n >= 1_000_000_000) {
    return `#${String(n).padStart(12, "0")}`;
  }
  return `#01102026${String(n).padStart(4, "0")}`;
}

export type OrderStatus =
  | "en_attente"
  | "en_préparation"
  | "prête"
  | "livrée"
  | "payée"
  | "annulée";

export type DeliveryMode = "Sur place" | "À emporter" | "Livraison";
export type PaymentMethod = "Orange Money" | "MTN Mobile Money" | "Espèces en caisse" | "IWOPAY";

export interface OrderSupportNote {
  id: string;
  author: string;
  role: string;
  text: string;
  createdAt: string;
}

export interface LoyaltyOrder extends ModerationFlags {
  id: string;
  customerId: string;
  customerName: string;
  customerFirstName?: string;
  customerLastName?: string;
  customerPhone?: string;
  deliveryMode?: DeliveryMode;
  deliveryAddress?: string;
  deliveryLandmark?: string;
  deliveryRecipientPhone?: string;
  paymentMethod?: PaymentMethod;
  paymentProofUrl?: string;
  iwopayOrderNumber?: string;
  extraNotes?: string;
  items?: { id: string; name: string; price: number; quantity: number }[];
  amountFcfa: number;
  itemsSummary: string;
  rewardCodeUsed?: string;
  promoCode?: string;
  pointsEarned: number;
  status: OrderStatus;
  createdAt: string;
  paidAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  pointsCreditedAt?: string;
  receiptRef?: string;
  attachedManually?: boolean;
  supportNotes?: OrderSupportNote[];
}

export interface CrmData {
  teams: Team[];
  workers: Worker[];
  shifts: Shift[];
  complaints: Complaint[];
  reviews: Review[];
  chatMessages: ChatMessage[];
  visitorChatMessages: VisitorChatMessage[];
  staffMessages: StaffMessage[];
  staffAuthPrefs: Record<string, StaffAuthPreference>;
  customers: CustomerAccount[];
  loyaltyOrders: LoyaltyOrder[];
}

export const EMPTY_CRM_DATA: CrmData = {
  teams: [],
  workers: [],
  shifts: [],
  complaints: [],
  reviews: [],
  chatMessages: [],
  visitorChatMessages: [],
  staffMessages: [],
  staffAuthPrefs: {},
  customers: [],
  loyaltyOrders: [],
};

export const CRM_LOCAL_STORAGE_KEY = "lacachette_crm_v1";

/**
 * Normalise de façon rétrocompatible n'importe quel payload CRM
 * en initialisant les tableaux manquants à `[]`.
 */
export function normalizeCrmData(raw: unknown): CrmData {
  if (!raw || typeof raw !== "object") {
    return { ...EMPTY_CRM_DATA };
  }
  const src = raw as Record<string, unknown>;
  return {
    teams: Array.isArray(src.teams) ? (src.teams as Team[]) : [],
    workers: Array.isArray(src.workers) ? (src.workers as Worker[]) : [],
    shifts: Array.isArray(src.shifts) ? (src.shifts as Shift[]) : [],
    complaints: Array.isArray(src.complaints) ? (src.complaints as Complaint[]) : [],
    reviews: Array.isArray(src.reviews) ? (src.reviews as Review[]) : [],
    chatMessages: Array.isArray(src.chatMessages) ? (src.chatMessages as ChatMessage[]) : [],
    visitorChatMessages: Array.isArray(src.visitorChatMessages)
      ? (src.visitorChatMessages as VisitorChatMessage[])
      : [],
    staffMessages: Array.isArray(src.staffMessages) ? (src.staffMessages as StaffMessage[]) : [],
    staffAuthPrefs:
      src.staffAuthPrefs && typeof src.staffAuthPrefs === "object" && !Array.isArray(src.staffAuthPrefs)
        ? (src.staffAuthPrefs as Record<string, StaffAuthPreference>)
        : {},
    customers: Array.isArray(src.customers) ? (src.customers as CustomerAccount[]) : [],
    loyaltyOrders: Array.isArray(src.loyaltyOrders) ? (src.loyaltyOrders as LoyaltyOrder[]) : [],
  };
}

export function createSampleCrmData(): CrmData {
  const now = new Date();
  const iso = (offsetMinutes: number) =>
    new Date(now.getTime() - offsetMinutes * 60_000).toISOString();
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);

  return {
    teams: [
      { id: "team-cuisine", name: "Cuisine", color: "#B86B32" },
      { id: "team-salle", name: "Salle & Bar", color: "#C59A4A" },
      { id: "team-vip", name: "Lounge VIP", color: "#596044" },
    ],
    workers: [
      {
        id: "w-1",
        name: "Chef Rodrigue",
        role: "Chef de cuisine",
        teamId: "team-cuisine",
        phone: "+237 690 11 22 33",
        performanceScore: 95,
        onTimeRate: 98,
        completedTasks: 142,
        status: "actif",
      },
      {
        id: "w-2",
        name: "Clarisse M.",
        role: "Sous-chef grillades",
        teamId: "team-cuisine",
        phone: "+237 691 22 33 44",
        performanceScore: 89,
        onTimeRate: 92,
        completedTasks: 98,
        status: "actif",
      },
      {
        id: "w-3",
        name: "Samuel N.",
        role: "Maître d'hôtel",
        teamId: "team-salle",
        phone: "+237 694 33 44 55",
        performanceScore: 93,
        onTimeRate: 96,
        completedTasks: 165,
        status: "actif",
      },
      {
        id: "w-4",
        name: "Nadine B.",
        role: "Barmaid signature",
        teamId: "team-salle",
        phone: "+237 695 44 55 66",
        performanceScore: 91,
        onTimeRate: 90,
        completedTasks: 121,
        status: "actif",
      },
      {
        id: "w-5",
        name: "Franck T.",
        role: "Hôte Lounge VIP",
        teamId: "team-vip",
        phone: "+237 699 55 66 77",
        performanceScore: 87,
        onTimeRate: 88,
        completedTasks: 76,
        status: "repos",
      },
    ],
    shifts: [
      {
        id: "sh-1",
        workerId: "w-1",
        day: today,
        start: "11:00",
        end: "19:00",
        station: "Passe Cuisine",
        status: "en_cours",
        note: "Préparation carte du week-end",
      },
      {
        id: "sh-2",
        workerId: "w-3",
        day: today,
        start: "17:00",
        end: "00:00",
        station: "Terrasse & Salle",
        status: "planifié",
        note: "Accueil groupes soirées live",
      },
      {
        id: "sh-3",
        workerId: "w-4",
        day: today,
        start: "18:00",
        end: "01:00",
        station: "Bar Cocktails",
        status: "planifié",
        note: "Mise en place cocktails signature",
      },
      {
        id: "sh-4",
        workerId: "w-5",
        day: tomorrow,
        start: "18:00",
        end: "00:30",
        station: "VIP Lounge",
        status: "planifié",
        note: "Privatisation VIP confirmée",
      },
    ],
    complaints: [
      {
        id: "cmp-1",
        title: "Attente entrée un peu longue",
        clientName: "M. Kamga",
        description: "Table 7 a attendu 25 minutes pour les brochettes.",
        severity: "moyenne",
        status: "en_cours",
        workerId: "w-2",
        createdAt: iso(180),
      },
      {
        id: "cmp-2",
        title: "Cocktail servi sans glace pilée",
        clientName: "Mme Ndongo",
        description: "Demande de remplacement rapide au bar.",
        severity: "faible",
        status: "nouvelle",
        workerId: "",
        createdAt: iso(45),
      },
    ],
    reviews: [
      {
        id: "rev-1",
        author: "Jean-Paul E.",
        rating: 5,
        comment: "Service impeccable de Samuel, ambiance vintage incroyable.",
        workerId: "w-3",
        teamId: "team-salle",
        createdAt: iso(1440),
      },
      {
        id: "rev-2",
        author: "Sandrine K.",
        rating: 5,
        comment: "Le ndolé revisité du Chef Rodrigue est exceptionnel !",
        workerId: "w-1",
        teamId: "team-cuisine",
        createdAt: iso(720),
      },
    ],
    chatMessages: [
      {
        id: "msg-1",
        senderName: "Chef Rodrigue",
        senderRole: "Chef de cuisine",
        workerId: "w-1",
        text: "Briefing 17h30 en cuisine avant l'arrivée des réservations du soir.",
        createdAt: iso(90),
        pinned: true,
      },
      {
        id: "msg-2",
        senderName: "Samuel N.",
        senderRole: "Maître d'hôtel",
        workerId: "w-3",
        text: "Terrasse prête pour 15 couverts, bougies allumées.",
        createdAt: iso(25),
        pinned: false,
      },
    ],
    visitorChatMessages: [
      {
        id: "vmsg-1",
        author: "Jean-Paul E.",
        rating: 5,
        comment: "Service impeccable de Samuel, ambiance vintage incroyable.",
        space: "Terrasse",
        workerId: "w-3",
        teamId: "team-salle",
        createdAt: iso(1440),
        reviewId: "rev-1",
      },
    ],
    staffMessages: [],
    staffAuthPrefs: {},
    customers: [],
    loyaltyOrders: [],
  };
}
