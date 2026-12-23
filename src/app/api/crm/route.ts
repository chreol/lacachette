import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getCrmData, saveCrmData } from "@/lib/crm-store";
import { EMPTY_CRM_DATA } from "@/lib/crm-types";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  try {
    const data = await getCrmData();
    return NextResponse.json({ data });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Erreur serveur";
    return NextResponse.json(
      { error: "Impossible de charger le CRM", detail, data: EMPTY_CRM_DATA },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  const incoming =
    body && typeof body === "object" && "data" in body
      ? (body as { data?: unknown }).data
      : body;

  if (!incoming || typeof incoming !== "object") {
    return NextResponse.json({ error: "Données CRM invalides" }, { status: 400 });
  }

  try {
    const data = await saveCrmData(incoming);
    return NextResponse.json({ data });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Erreur serveur";
    return NextResponse.json({ error: "Enregistrement CRM impossible", detail }, { status: 500 });
  }
}
