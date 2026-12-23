import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CustomerLoyaltyPortal from "@/components/loyalty/CustomerLoyaltyPortal";
import { getPublicMenu } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Espace Client · La Cachette",
  description:
    "Espace personnel client : carte fidélité QR, commande en ligne, réservation de table ou salon.",
};

export default async function ClientPortalPage() {
  const menuItems = await getPublicMenu();

  return (
    <div className="min-h-screen bg-[#171310] text-[#E8D8B8] flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-20 pb-10 space-y-3">
        <CustomerLoyaltyPortal menuItems={menuItems} />
      </main>
      <Footer />
    </div>
  );
}
