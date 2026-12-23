import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import AdminNav from "@/components/admin/AdminNav";
import ReservationsAdmin from "@/components/admin/ReservationsAdmin";

export default async function AdminDashboardPage() {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  return (
    <>
      <AdminNav name={session.name} role={session.role} />
      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Page header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-[family-name:var(--font-playfair)] text-3xl text-[#E8D8B8] mb-1">
              Réservations
            </h1>
            <p className="text-[#E8D8B8]/40 text-sm">
              Gérez les demandes de réservation en temps réel
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/crm"
              className="px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90 transition-opacity"
            >
              Ouvrir CRM Équipes
            </Link>
            <Link
              href="/chat"
              target="_blank"
              className="px-4 py-2 rounded-xl bg-[#1a1614] border border-[#4A2C20]/60 text-[#E8D8B8] text-xs font-medium hover:border-[#C59A4A]/50 transition-colors"
            >
              Chat Public
            </Link>
          </div>
        </div>
        <ReservationsAdmin />
      </main>
    </>
  );
}
