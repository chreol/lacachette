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
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-28 pb-16 space-y-8">
        <div className="text-center space-y-2">
          <p className="text-xs uppercase tracking-[0.25em] text-[#C59A4A]">
            Programme Privilège
          </p>
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl sm:text-4xl text-[#E8D8B8]">
            Espace Fidélité &amp; Carte QR
          </h1>
          <p className="text-sm text-[#E8D8B8]/60 max-w-xl mx-auto">
            Cumulez des points à chaque commande marquée payée et débloquez des cocktails, entrées, menus offerts et accès VIP.
          </p>
        </div>
        <CustomerLoyaltyPortal menuItems={menuItems} />
      </main>
      <Footer />
    </div>
  );
}
