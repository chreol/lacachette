import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import PublicWorkerChat from "@/components/chat/PublicWorkerChat";

export const metadata = {
  title: "Chat Équipe · La Cachette",
  description: "Espace de discussion mobile et web pour toute l'équipe de La Cachette.",
};

export default function PublicChatPage() {
  return (
    <div className="min-h-screen bg-[#171310] text-[#E8D8B8] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[#4A2C20]/50 bg-[#0F0D0A]/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full overflow-hidden border border-[#C59A4A]/40">
              <Image
                src="/api/media/logo.webp"
                alt="La Cachette"
                width={32}
                height={32}
                className="object-cover"
              />
            </div>
            <div>
              <p className="font-[family-name:var(--font-playfair)] text-sm text-[#C59A4A] tracking-widest leading-none">
                LA CACHETTE
              </p>
              <p className="text-[10px] text-[#E8D8B8]/45 leading-tight">
                Chat Public Équipe
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#E8D8B8]/60 hover:text-[#C59A4A] transition-colors px-3 py-1.5 rounded-lg border border-[#4A2C20]/50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Site
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <PublicWorkerChat />
      </main>
    </div>
  );
}
