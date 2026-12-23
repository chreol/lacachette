import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import AdminNav from "@/components/admin/AdminNav";
import OrdersAdmin from "@/components/admin/OrdersAdmin";

export default async function AdminOrdersPage() {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  return (
    <>
      <AdminNav name={session.name} role={session.role} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-8">
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl text-[#E8D8B8] mb-1">
            Commandes Clients
          </h1>
          <p className="text-[#E8D8B8]/45 text-sm">
            Réception des commandes, vérification des paiements (capture / IWOPAY), statuts et soutien client.
          </p>
        </div>
        <OrdersAdmin />
      </main>
    </>
  );
}
