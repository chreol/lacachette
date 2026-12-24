import { NextRequest, NextResponse } from "next/server";
import { getCrmData, saveCrmData } from "@/lib/crm-store";

export async function POST(request: NextRequest) {
  const expectedToken =
    process.env.IWOPAY_CALLBACK_TOKEN?.trim() || process.env.IWOMIPAY_CALLBACK_TOKEN?.trim() || "";
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (expectedToken && token !== expectedToken) {
    return NextResponse.json({ error: "Token invalide" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  const externalId = String(body.external_id ?? body.externalId ?? "").trim();
  const status = String(body.status ?? "");
  const isPaid = status === "01" || status === "1";

  if (!externalId) {
    return NextResponse.json({ error: "external_id manquant" }, { status: 400 });
  }

  if (isPaid) {
    const crm = await getCrmData();
    const order = crm.loyaltyOrders.find((o) => o.iwopayOrderNumber === externalId);
    // Idempotence stricte : ne créditer les points qu'une seule fois
    if (order && !order.pointsCreditedAt) {
      const now = new Date().toISOString();
      const nextOrders = crm.loyaltyOrders.map((o) =>
        o.id === order.id
          ? {
              ...o,
              status: "payée" as const,
              paidAt: o.paidAt ?? now,
              verifiedBy: o.verifiedBy ?? "IWOPAY",
              verifiedAt: o.verifiedAt ?? now,
              pointsCreditedAt: now,
            }
          : o,
      );
      const nextCustomers = crm.customers.map((c) => {
        if (c.id !== order.customerId) return c;
        const nextRewards = order.rewardCodeUsed
          ? c.rewardsClaimed.map((r) =>
              r.code === order.rewardCodeUsed && r.status === "disponible"
                ? { ...r, status: "utilisé" as const, usedAt: now }
                : r,
            )
          : c.rewardsClaimed;
        return {
          ...c,
          points: c.points + order.pointsEarned,
          totalPointsEarned: (c.totalPointsEarned ?? c.points) + order.pointsEarned,
          totalSpentFcfa: c.totalSpentFcfa + order.amountFcfa,
          rewardsClaimed: nextRewards,
        };
      });
      await saveCrmData({ ...crm, loyaltyOrders: nextOrders, customers: nextCustomers });
    }
  }

  return NextResponse.json({ received: true, externalId, isPaid });
}
