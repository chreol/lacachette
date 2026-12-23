"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import Image from "next/image";

type DialCountry = {
  id: string;
  iso: string;
  name: string;
  dial: string;
  hint: string;
};

const COUNTRIES: DialCountry[] = [
  { id: "CM", iso: "CM", name: "Cameroun", dial: "237", hint: "6XX XXX XXX" },
  { id: "FR", iso: "FR", name: "France", dial: "33", hint: "6 12 34 56 78" },
  { id: "BE", iso: "BE", name: "Belgique", dial: "32", hint: "470 12 34 56" },
  { id: "CH", iso: "CH", name: "Suisse", dial: "41", hint: "79 123 45 67" },
  { id: "CA", iso: "CA", name: "Canada", dial: "1", hint: "514 555 0199" },
  { id: "US", iso: "US", name: "États-Unis", dial: "1", hint: "202 555 0199" },
  { id: "GB", iso: "GB", name: "Royaume-Uni", dial: "44", hint: "7400 123456" },
  { id: "DE", iso: "DE", name: "Allemagne", dial: "49", hint: "151 23456789" },
  { id: "IT", iso: "IT", name: "Italie", dial: "39", hint: "312 345 6789" },
  { id: "ES", iso: "ES", name: "Espagne", dial: "34", hint: "612 345 678" },
  { id: "CI", iso: "CI", name: "Côte d'Ivoire", dial: "225", hint: "07 12 34 56 78" },
  { id: "SN", iso: "SN", name: "Sénégal", dial: "221", hint: "77 123 45 67" },
  { id: "GA", iso: "GA", name: "Gabon", dial: "241", hint: "06 12 34 56" },
  { id: "CG", iso: "CG", name: "Congo", dial: "242", hint: "06 123 4567" },
  { id: "CD", iso: "CD", name: "RD Congo", dial: "243", hint: "81 234 5678" },
  { id: "NG", iso: "NG", name: "Nigeria", dial: "234", hint: "802 123 4567" },
  { id: "GH", iso: "GH", name: "Ghana", dial: "233", hint: "24 123 4567" },
  { id: "TD", iso: "TD", name: "Tchad", dial: "235", hint: "63 12 34 56" },
  { id: "CF", iso: "CF", name: "Centrafrique", dial: "236", hint: "70 12 34 56" },
  { id: "GQ", iso: "GQ", name: "Guinée équatoriale", dial: "240", hint: "222 123 456" },
  { id: "BJ", iso: "BJ", name: "Bénin", dial: "229", hint: "90 12 34 56" },
  { id: "TG", iso: "TG", name: "Togo", dial: "228", hint: "90 12 34 56" },
  { id: "ML", iso: "ML", name: "Mali", dial: "223", hint: "65 12 34 56" },
  { id: "BF", iso: "BF", name: "Burkina Faso", dial: "226", hint: "70 12 34 56" },
  { id: "MA", iso: "MA", name: "Maroc", dial: "212", hint: "612 345 678" },
  { id: "DZ", iso: "DZ", name: "Algérie", dial: "213", hint: "551 23 45 67" },
  { id: "TN", iso: "TN", name: "Tunisie", dial: "216", hint: "20 123 456" },
];

function composePhone(dial: string, national: string): string {
  const local = national.replace(/\D/g, "").replace(/^0+/, "");
  if (!dial || !local) return "";
  return `+${dial}${local}`;
}

export default function WhatsAppPhoneField({
  onChange,
}: {
  onChange: (phone: string) => void;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [dial, setDial] = useState("237");
  const [selectedId, setSelectedId] = useState("CM");
  const [national, setNational] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = COUNTRIES.find((country) => country.id === selectedId) ?? null;
  const iso = selected && selected.dial === dial ? selected.iso : null;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^\+/, "");
    if (!needle) return COUNTRIES;
    return COUNTRIES.filter((country) => {
      return (
        country.name.toLowerCase().includes(needle) ||
        country.iso.toLowerCase().includes(needle) ||
        country.dial.startsWith(needle)
      );
    });
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const applyDial = (nextDial: string, nextId: string) => {
    setDial(nextDial);
    setSelectedId(nextId);
    onChange(composePhone(nextDial, national));
  };

  const onDialInput = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    const current = COUNTRIES.find((country) => country.id === selectedId);
    let nextId = "";
    if (current && current.dial === digits) {
      nextId = current.id;
    } else {
      const matches = COUNTRIES.filter((country) => country.dial === digits);
      nextId = matches.length === 1 ? matches[0].id : "";
    }
    applyDial(digits, nextId);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div ref={rootRef} className="relative">
        <div className="flex items-stretch bg-[#171310] border border-[#4A2C20] rounded-lg focus-within:border-[#C59A4A] focus-within:ring-1 focus-within:ring-[#C59A4A] transition-all duration-300">
          <span className="pl-4 flex items-center shrink-0">
            <Image
              src="/api/media/whatsapp-official.webp"
              alt=""
              width={20}
              height={20}
            />
          </span>

          <div className="flex items-center shrink-0 pl-2">
            {iso ? (
              <span className="text-[10px] font-semibold tracking-wider text-[#C59A4A] w-6">
                {iso}
              </span>
            ) : (
              <span className="text-[10px] font-semibold tracking-wider text-[#E8D8B8]/35 w-6">
                ··
              </span>
            )}
            <span className="text-[#C59A4A] text-sm" aria-hidden>
              +
            </span>
            <input
              type="text"
              inputMode="numeric"
              aria-label="Indicatif pays"
              required
              value={dial}
              onChange={(event) => onDialInput(event.target.value)}
              className="w-14 bg-transparent text-[#E8D8B8] text-sm outline-none placeholder:text-[#E8D8B8]/30"
              placeholder="237"
            />
            <button
              type="button"
              aria-label="Choisir un indicatif"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((value) => !value)}
              className="pr-2 text-[#C59A4A] hover:text-[#E8D8B8] transition-colors"
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          </div>

          <span className="w-px my-2.5 bg-[#4A2C20]" />

          <input
            type="tel"
            required
            inputMode="tel"
            autoComplete="tel-national"
            aria-label="Numéro WhatsApp"
            placeholder={selected?.hint ?? "6XX XXX XXX"}
            value={national}
            maxLength={16}
            onChange={(event) => {
              const next = event.target.value.replace(/[^\d\s]/g, "").slice(0, 16);
              setNational(next);
              onChange(composePhone(dial, next));
            }}
            className="min-w-0 flex-1 bg-transparent px-3 py-3 text-[#E8D8B8] outline-none placeholder:text-[#E8D8B8]/30"
          />
        </div>

        {open && (
          <div className="absolute z-40 mt-2 w-full overflow-hidden rounded-xl border border-[#4A2C20] bg-[#1a1614] shadow-xl">
            <div className="p-2 border-b border-[#4A2C20]/80">
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const first = filtered[0];
                    if (first) {
                      applyDial(first.dial, first.id);
                      setOpen(false);
                      setQuery("");
                    }
                  }
                }}
                placeholder="Pays ou indicatif"
                className="w-full bg-[#171310] border border-[#4A2C20] rounded-lg px-3 py-2 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A] placeholder:text-[#E8D8B8]/30"
              />
            </div>
            <ul id={listId} role="listbox" className="max-h-60 overflow-y-auto py-1">
              {filtered.length === 0 ? (
                <li className="px-4 py-3 text-sm text-[#E8D8B8]/50">
                  Aucun pays. Écrivez l&apos;indicatif dans le champ +.
                </li>
              ) : (
                filtered.map((country) => {
                  const active = country.id === selectedId && country.dial === dial;
                  return (
                    <li key={country.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          applyDial(country.dial, country.id);
                          setOpen(false);
                          setQuery("");
                        }}
                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors ${
                          active
                            ? "bg-[#C59A4A]/15 text-[#E8D8B8]"
                            : "text-[#E8D8B8]/80 hover:bg-[#4A2C20]/40"
                        }`}
                      >
                        <span className="w-8 text-xs font-semibold tracking-wider text-[#C59A4A]">
                          {country.iso}
                        </span>
                        <span className="flex-1">{country.name}</span>
                        <span className="text-[#C59A4A]">+{country.dial}</span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
      <span className="block w-full text-xs text-[#E8D8B8]/40 pl-1">
        Cameroun (+237) par défaut. Choisissez un pays, ou écrivez un autre indicatif. Ce numéro doit être actif sur WhatsApp.
      </span>
    </div>
  );
}
