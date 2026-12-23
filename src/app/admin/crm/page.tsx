import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import AdminNav from "@/components/admin/AdminNav";
import CrmDashboard from "@/components/admin/CrmDashboard";

export default async function AdminCrmPage() {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  return (
    <>
      <AdminNav name={session.name} role={session.role} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-8">
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl text-[#E8D8B8] mb-1">
            CRM Restaurant &amp; Équipes
          </h1>
          <p className="text-[#E8D8B8]/45 text-sm">
            Pilotage des équipes, planning des shifts, suivi des plaintes, avis et chat public.
          </p>
        </div>
        <CrmDashboard role={session.role} staffName={session.name} />
      </main>
    </>
  );
}
