import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import VisitorChatBoard from "@/components/chat/VisitorChatBoard";

export const metadata = {
  title: "Chat Public & Avis · La Cachette",
  description:
    "Discutez et laissez votre avis en direct sur La Cachette. Chaque message est publié automatiquement sur notre page Avis.",
};

export default function VisitorChatPage() {
  return (
    <div className="min-h-screen bg-[#171310] text-[#E8D8B8] flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-28 pb-16">
        <div className="text-center mb-8 space-y-2">
          <p className="text-xs uppercase tracking-[0.25em] text-[#C59A4A]">
            La Cachette · Ékié, Yaoundé
          </p>
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl sm:text-4xl text-[#E8D8B8]">
            Chat Public des Visiteurs
          </h1>
          <p className="text-sm text-[#E8D8B8]/60 max-w-xl mx-auto">
            Partagez votre ressenti en direct : chaque message est enregistré en base de données et transformé automatiquement en avis client.
          </p>
        </div>
        <VisitorChatBoard />
      </main>
      <Footer />
    </div>
  );
}
