import { prisma } from "@/lib/prisma";
import type { ReservationPolicyMeta } from "@/lib/reservation-policy";

const SETTING_ID = "reservation_reminders";
const POLICY_SETTING_ID = "reservation_policies";

export interface ReminderPreference {
  optIn: boolean;
  sentAt?: string;
}

type ReminderMap = Record<string, ReminderPreference>;

export async function getReminderPrefs(): Promise<ReminderMap> {
  try {
    const rows = await prisma.$queryRaw<{ payload: unknown }[]>`
      SELECT payload FROM "SiteSetting" WHERE id = ${SETTING_ID} LIMIT 1
    `;
    const payload = rows[0]?.payload;
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      return payload as ReminderMap;
    }
    return {};
  } catch {
    return {};
  }
}

export async function saveReminderPrefs(map: ReminderMap): Promise<void> {
  const json = JSON.stringify(map);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "SiteSetting" (id, payload, "updatedAt")
     VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, "updatedAt" = CURRENT_TIMESTAMP`,
    SETTING_ID,
    json,
  );
}

export async function setReservationReminderOptIn(
  reservationId: string,
  optIn: boolean,
): Promise<void> {
  try {
    const current = await getReminderPrefs();
    current[reservationId] = {
      ...(current[reservationId] ?? {}),
      optIn,
    };
    await saveReminderPrefs(current);
  } catch (err) {
    console.error("[reminders] impossible d'enregistrer l'opt-in", err);
  }
}

export async function markReservationReminderSent(reservationId: string): Promise<void> {
  try {
    const current = await getReminderPrefs();
    current[reservationId] = {
      optIn: current[reservationId]?.optIn ?? true,
      sentAt: new Date().toISOString(),
    };
    await saveReminderPrefs(current);
  } catch (err) {
    console.error("[reminders] impossible de marquer le rappel envoyé", err);
  }
}

type PolicyMap = Record<string, ReservationPolicyMeta>;

export async function getReservationPolicies(): Promise<PolicyMap> {
  try {
    const rows = await prisma.$queryRaw<{ payload: unknown }[]>`
      SELECT payload FROM "SiteSetting" WHERE id = ${POLICY_SETTING_ID} LIMIT 1
    `;
    const payload = rows[0]?.payload;
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      return payload as PolicyMap;
    }
    return {};
  } catch {
    return {};
  }
}

export async function saveReservationPolicyMeta(
  reservationId: string,
  meta: ReservationPolicyMeta,
): Promise<void> {
  try {
    const current = await getReservationPolicies();
    current[reservationId] = {
      ...(current[reservationId] ?? {}),
      ...meta,
    };
    const json = JSON.stringify(current);
    await prisma.$executeRawUnsafe(
      `INSERT INTO "SiteSetting" (id, payload, "updatedAt")
       VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, "updatedAt" = CURRENT_TIMESTAMP`,
      POLICY_SETTING_ID,
      json,
    );
  } catch (err) {
    console.error("[policy] impossible d'enregistrer les métadonnées", err);
  }
}
