import Link from "next/link";
import { MessageCircle, Star } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { getCrmData } from "@/lib/crm-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Avis Clients · La Cachette",
  description:
    "Découvrez les avis authentiques des visiteurs de La Cachette, issus en direct de notre chat public.",
};

export default async function PublicReviewsPage() {
  const data = await getCrmData();
  const reviews = data.reviews.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const workerById = new Map(data.workers.map((w) => [w.id, w]));

  const avg = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : "5.0";

  return (
    <div className="min-h-screen bg-[#171310] text-[#E8D8B8] flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-28 pb-16 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#4A2C20]/60 pb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-[#C59A4A]">
              Retours vérifiés
            </p>
            <h1 className="font-[family-name:var(--font-playfair)] text-3xl sm:text-4xl text-[#E8D8B8] mt-1">
              Avis de nos Visiteurs
            </h1>
            <p className="text-sm text-[#E8D8B8]/60 mt-1">
              Note moyenne : <strong className="text-[#C59A4A]">{avg}/5</strong> ({reviews.length} avis)
            </p>
          </div>

          <Link
            href="/avis-chat"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm hover:opacity-90 transition-opacity self-start sm:self-auto"
          >
            <MessageCircle className="w-4 h-4" />
            Laisser un avis sur le Chat Public
          </Link>
        </div>

        {reviews.length === 0 ? (
          <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-3xl p-10 text-center space-y-4">
            <Star className="w-8 h-8 text-[#C59A4A] mx-auto" />
            <p className="text-[#E8D8B8]/70">Aucun avis publié pour le moment.</p>
            <Link
              href="/avis-chat"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] text-sm font-bold"
            >
              Écrire le premier avis
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((rev) => {
              const worker = rev.workerId ? workerById.get(rev.workerId) : undefined;
              return (
                <article
                  key={rev.id}
                  className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold text-[#E8D8B8]">{rev.author}</h2>
                    <span className="text-sm text-[#C59A4A]">
                      {"★".repeat(rev.rating)}
                      {"☆".repeat(Math.max(0, 5 - rev.rating))}
                    </span>
                  </div>
                  <p className="text-sm text-[#E8D8B8]/80 leading-relaxed">{rev.comment}</p>
                  <div className="flex items-center justify-between text-xs text-[#E8D8B8]/40 pt-2 border-t border-[#4A2C20]/40">
                    <span>{worker ? `Équipier : ${worker.name}` : "La Cachette"}</span>
                    <span>
                      {new Date(rev.createdAt).toLocaleDateString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
