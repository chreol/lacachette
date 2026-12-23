import { prisma } from "@/lib/prisma";
import { EMPTY_CRM_DATA, normalizeCrmData, type CrmData } from "@/lib/crm-types";

const CRM_SETTING_ID = "crm";
let cache: { at: number; value: CrmData } | null = null;

export async function getCrmData(): Promise<CrmData> {
  if (cache && Date.now() - cache.at < 5_000) {
    return cache.value;
  }
  try {
    const rows = await prisma.$queryRaw<{ payload: unknown }[]>`
      SELECT payload FROM "SiteSetting" WHERE id = ${CRM_SETTING_ID} LIMIT 1
    `;
    const value = normalizeCrmData(rows[0]?.payload);
    cache = { at: Date.now(), value };
    return value;
  } catch {
    return { ...EMPTY_CRM_DATA };
  }
}

export async function saveCrmData(payload: unknown): Promise<CrmData> {
  const value = normalizeCrmData(payload);
  const json = JSON.stringify(value);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "SiteSetting" (id, payload, "updatedAt")
     VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, "updatedAt" = CURRENT_TIMESTAMP`,
    CRM_SETTING_ID,
    json,
  );
  cache = { at: Date.now(), value };
  return value;
}
