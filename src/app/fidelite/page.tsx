import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CustomerLoyaltyPortal from "@/components/loyalty/CustomerLoyaltyPortal";
import { getPublicMenu } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Carte Fidélité VIP & Commandes · La Cachette",
  description:
    "Créez votre compte client, accédez à votre carte QR de fidélité et cumulez des points à chaque commande.",
};

export default async function LoyaltyPage() {
  const menuItems = await getPublicMenu();

  return (
    <div className="min-h-screen bg-[#171310] text-[#E8D8B8] flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-20 pb-10 space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h1 className="font-[family-name:var(--font-playfair)] text-lg sm:text-2xl text-[#E8D8B8]">
            Espace Fidélité &amp; Commande
          </h1>
          <span className="text-[10px] uppercase tracking-widest text-[#C59A4A]">
            Programme VIP
          </span>
        </div>
        <CustomerLoyaltyPortal menuItems={menuItems} />
      </main>
      <Footer />
    </div>
  );
}
