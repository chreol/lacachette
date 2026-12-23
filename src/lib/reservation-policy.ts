export const RESERVATION_POLICY_VERSION = "2026-12-v1";
export const RESERVATION_DURATION_HOURS = 4;
export const RESERVATION_FREE_MODIFICATION_HOURS = 4;
export const RESERVATION_MAX_RESCHEDULES = 1;
export const RESERVATION_TOLERANCE_MINUTES = 30;
export const RESERVATION_HALF_DEPOSIT_MAX_MINUTES = 60;

export const SPACE_DEPOSIT_FCFA: Record<string, number> = {
  salle: 10000,
  terrasse: 15000,
  vip: 25000,
  "privatisation-vip": 50000,
};

export const DEPOSIT_PAYMENT_METHODS = [
  "À régler sur confirmation",
  "Orange Money",
  "MTN Mobile Money",
  "IWOPAY",
] as const;

export type DepositPaymentMethod = (typeof DEPOSIT_PAYMENT_METHODS)[number];

export interface ReservationPolicyMeta {
  depositAmountFcfa: number;
  depositPaymentMethod?: string;
  depositProofUrl?: string;
  iwopayOrderNumber?: string;
  conditionsAcceptedAt?: string;
  policyVersion?: string;
  endTime?: string;
  rescheduleCount?: number;
  lastRemindedAt?: string;
}

export function getSpaceDeposit(space: string): number {
  return SPACE_DEPOSIT_FCFA[space] ?? 10000;
}

/**
 * Calcule l'heure de fin (HH:MM) à partir d'une heure de début HH:MM et d'une durée en heures.
 */
export function computeEndTime(startTime: string, durationHours = RESERVATION_DURATION_HOURS): string {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((startTime || "").trim());
  if (!match) return "";
  const h = Number(match[1]);
  const m = Number(match[2]);
  const totalMinutes = (h * 60 + m + durationHours * 60) % (24 * 60);
  const endH = Math.floor(totalMinutes / 60);
  const endM = totalMinutes % 60;
  return `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
}

/**
 * Convertit date YYYY-MM-DD + heure HH:MM (Yaoundé UTC+1) en timestamp ms.
 */
export function parseYaoundeDateTimeMs(dateYmd: string, timeHm: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) return null;
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(timeHm)) return null;
  const [hh, mm] = timeHm.split(":").map((v) => v.padStart(2, "0"));
  const ts = Date.parse(`${dateYmd}T${hh}:${mm}:00+01:00`);
  return Number.isNaN(ts) ? null : ts;
}

export interface PolicyRuleLine {
  title: string;
  detail: string;
  important?: boolean;
}

export const RESERVATION_POLICY_RULES: PolicyRuleLine[] = [
  {
    title: "Acompte obligatoire par salon",
    detail:
      "Salle principale : 10 000 FCFA · Terrasse : 15 000 FCFA · VIP Lounge : 25 000 FCFA · Privatisation VIP : 50 000 FCFA. Déductible de l'addition selon les délais ci-dessous.",
    important: true,
  },
  {
    title: "Durée incluse : 4 heures (extensible)",
    detail:
      "Chaque réservation dure 4 heures à compter de l'heure réservée. Elle peut être prolongée sur place sous condition de consommation continue.",
    important: true,
  },
  {
    title: "Tolérance d'arrivée : +30 minutes maximum",
    detail:
      "Vous pouvez décaler votre arrivée jusqu'à 30 minutes après l'heure prévue (en prévenant l'équipe). L'acompte reste conservé à 100 %.",
    important: true,
  },
  {
    title: "Retard de +31 min à +60 min",
    detail:
      "Au-delà de 30 minutes de retard, l'acompte est divisé de moitié (50 %) et devient uniquement consommable sur place.",
    important: true,
  },
  {
    title: "Retard > +60 min",
    detail:
      "Passé 30 minutes au-delà du maximum autorisé (+60 min au total), l'acompte est réinitialisé (perdu) et l'espace peut être remis en disponibilité.",
    important: true,
  },
  {
    title: "Modification jusqu'à 4h avant (1 report gratuit)",
    detail:
      "En contactant le staff au moins 4 heures avant l'échéance, vous pouvez demander 1 changement de date ou d'heure (même plus tôt), uniquement sous réserve de disponibilité.",
  },
  {
    title: "Politique de non-remboursement",
    detail:
      "Une fois l'acompte déposé, aucun remboursement n'est possible en cas d'annulation ou de no-show à moins de 4 heures du rendez-vous.",
  },
  {
    title: "Contact & assistance",
    detail:
      "Notre équipe reste joignable sur WhatsApp au +237 693 547 268 et peut vous contacter avant votre visite pour confirmer ces conditions.",
  },
];

export function buildStaffConditionsReminderMessage(params: {
  name: string;
  date: string;
  time: string;
  spaceLabel: string;
  depositAmountFcfa: number;
}): string {
  const endTime = computeEndTime(params.time);
  return [
    `Bonjour ${params.name} 👋`,
    `Rappel important pour votre réservation à *LA CACHETTE* (${params.spaceLabel}) :`,
    `📅 ${params.date} à ${params.time}${endTime ? ` → ${endTime}` : ""} (durée 4h, extensible sous conso).`,
    `💳 Acompte requis : *${params.depositAmountFcfa.toLocaleString("fr-FR")} FCFA* (non remboursable).`,
    `⏰ Tolérance : *+30 min max* (100 % conservé). Entre +31 et +60 min : *50 % sur place uniquement*. Au-delà de +60 min : *acompte réinitialisé*.`,
    `🔄 1 modification de date/heure possible en nous contactant *au moins 4h avant* (selon disponibilité).`,
    `La charte complète vous a été envoyée par email (PDF). À très bientôt !`,
  ].join("\n");
}
