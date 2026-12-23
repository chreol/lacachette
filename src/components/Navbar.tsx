"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import Image from "next/image";

const navLinks = [
  { label: "Le Concept", href: "/#concept" },
  { label: "Nos Espaces", href: "/#spaces" },
  { label: "La Carte", href: "/carte" },
  { label: "Événements", href: "/soirees" },
  { label: "Équipe", href: "/equipe" },
  { label: "Avis & Chat", href: "/avis-chat" },
  { label: "Fidélité", href: "/fidelite" },
  { label: "Contact", href: "/#contact" },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [lastScrollY, setLastScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY;
      setScrolled(currentY > 50);
      setHidden(currentY > lastScrollY && currentY > 300);
      setLastScrollY(currentY);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [lastScrollY]);

  const handleLinkClick = () => setIsOpen(false);

  return (
    <>
      <nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          hidden ? "-translate-y-full" : "translate-y-0"
        } ${
          scrolled
            ? "bg-[#171310]/95 backdrop-blur-xl border-b border-[#C59A4A]/10 shadow-lg shadow-black/20"
            : "bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-10 py-2 flex items-center justify-between gap-2">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 sm:gap-3 group shrink-0 min-w-0">
            <Image
              src="/api/media/logo.webp"
              alt="LA CACHETTE"
              width={50}
              height={50}
              loading="eager"   // ← force le chargement immédiat (pas de lazy loading)
              priority          // ← indique que c'est une image critique pour le LCP
              className="w-10 h-10 sm:w-[50px] sm:h-[50px] shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="text-lg sm:text-xl md:text-2xl font-bold tracking-wider font-[family-name:var(--font-playfair)] text-[#C59A4A] group-hover:text-[#B86B32] transition-colors duration-300 whitespace-nowrap">
                LA CACHETTE
              </span>
              <span className="text-[8px] sm:text-[9px] tracking-[0.2em] sm:tracking-[0.25em] text-[#E8D8B8]/40 uppercase whitespace-nowrap">
                Ékié · Yaoundé
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-8">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium tracking-wide text-[#E8D8B8]/70 hover:text-[#C59A4A] transition-colors duration-300 relative after:content-[''] after:absolute after:-bottom-1 after:left-0 after:w-0 after:h-px after:bg-[#C59A4A] hover:after:w-full after:transition-all after:duration-300"
              >
                {link.label}
              </a>
            ))}
            <a
              href="/reserver"
              className="ml-4 px-6 py-2.5 bg-[#C59A4A] text-[#171310] text-sm font-bold rounded-lg hover:bg-[#B86B32] transition-all duration-300 hover:shadow-lg hover:shadow-[#C59A4A]/20"
            >
              Réserver une table
            </a>
          </div>

          {/* Mobile Toggle */}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="lg:hidden text-[#E8D8B8] hover:text-[#C59A4A] transition-colors p-2"
            aria-label="Menu"
          >
            {isOpen ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </nav>

      {/* Mobile Overlay */}
      <div
        className={`fixed inset-0 z-40 bg-[#171310]/98 backdrop-blur-2xl flex flex-col items-center justify-center transition-all duration-500 lg:hidden ${
          isOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex flex-col items-center gap-8">
          {navLinks.map((link, i) => (
            <a
              key={link.href}
              href={link.href}
              onClick={handleLinkClick}
              className="text-2xl font-[family-name:var(--font-playfair)] text-[#E8D8B8] hover:text-[#C59A4A] transition-colors duration-300"
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              {link.label}
            </a>
          ))}
          <a
            href="/reserver"
            onClick={handleLinkClick}
            className="mt-4 px-10 py-4 bg-[#C59A4A] text-[#171310] text-lg font-bold rounded-xl hover:bg-[#B86B32] transition-all duration-300"
          >
            Réserver une table
          </a>
        </div>
      </div>
    </>
  );
}
