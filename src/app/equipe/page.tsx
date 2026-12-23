import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import TeamShowcaseClient from "@/components/TeamShowcaseClient";
import { getCrmData } from "@/lib/crm-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Notre Équipe & Performances · La Cachette",
  description:
    "Découvrez les statistiques de notre équipe et laissez un message directement à nos membres.",
};

export default async function PublicTeamPage() {
  const data = await getCrmData();
  const visibleWorkers = data.workers
    .filter((w) => !w.archived)
    .map((w) => ({
      id: w.id,
      name: w.name,
      role: w.role,
      teamId: w.teamId,
      performanceScore: w.performanceScore,
      onTimeRate: w.onTimeRate,
      completedTasks: w.completedTasks,
      status: w.status,
      archivedStatsSnapshot: w.archivedStatsSnapshot ?? [],
    }));

  return (
    <div className="min-h-screen bg-[#171310] text-[#E8D8B8] flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-28 pb-16 space-y-8">
        <div className="text-center space-y-2">
          <p className="text-xs uppercase tracking-[0.25em] text-[#C59A4A]">
            Les visages de La Cachette
          </p>
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl sm:text-4xl text-[#E8D8B8]">
            Notre Équipe &amp; Performances
          </h1>
          <p className="text-sm text-[#E8D8B8]/60 max-w-2xl mx-auto">
            Consultez les performances de nos équipiers et laissez-leur un message personnel directement depuis cette page.
          </p>
        </div>

        <TeamShowcaseClient
          workers={visibleWorkers}
          teams={data.teams}
          reviews={data.reviews}
        />
      </main>
      <Footer />
    </div>
  );
}
