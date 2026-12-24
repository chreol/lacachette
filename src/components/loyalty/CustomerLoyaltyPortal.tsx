"use client";

import { useEffect, useMemo, useState, FormEvent } from "react";
import Link from "next/link";
import {
  Gift,
  LogOut,
  QrCode,
  ShoppingBag,
  Sparkles,
  CheckCircle2,
  Award,
  UserPlus,
  LogIn,
  Plus,
  Minus,
  Trash2,
  UtensilsCrossed,
  Users,
  Star,
  History,
  X,
  Info,
  Tag,
  Maximize2,
  Zap,
  ChevronDown,
  CalendarDays,
  User,
  Copy,
  Check,
  Share2,
  Eye,
} from "lucide-react";
import PasswordInput from "@/components/ui/PasswordInput";
import ReservationPolicyCard from "@/components/ReservationPolicyCard";
import ErrorModal from "@/components/ui/ErrorModal";
import InactivityAutoRefresh from "@/components/InactivityAutoRefresh";
import VipNextRewardBar from "@/components/loyalty/VipNextRewardBar";
import {
  formatMemberNumber,
  type CustomerReward,
  type DeliveryMode,
  type LoyaltyOrder,
  type LoyaltyTier,
  type PaymentMethod,
} from "@/lib/crm-types";
import type { MenuItem } from "@/types/restaurant";

interface PublicCustomer {
  id: string;
  uuid?: string;
  memberNumber?: number;
  name: string;
  email: string;
  phone: string;
  qrCodeToken: string;
  points: number;
  totalPointsEarned?: number;
  totalSpentFcfa: number;
  createdAt: string;
  rewardsClaimed: CustomerReward[];
  referralsCount?: number;
  referralPointsEarned?: number;
  referredByCode?: string;
}

interface ClientReservation {
  id: string;
  date: string;
  time: string;
  endTime?: string;
  guests: number;
  space: string;
  status: string;
  statusNote?: string | null;
  depositAmountFcfa?: number;
  createdAt: string;
}

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

const COUNTRY_CODES = ["+237", "+33", "+1", "+241", "+225", "+236", "+242", "+243", "+221", "+32", "+41", "+44", "+234", "Autre"];

const DIAL_DIGIT_LENGTHS: Record<string, number> = {
  "+237": 9,  // Cameroun
  "+33": 9,   // France
  "+1": 10,   // USA / Canada
  "+241": 8,  // Gabon
  "+225": 10, // Côte d'Ivoire
  "+236": 8,  // Centrafrique
  "+242": 9,  // Congo
  "+243": 9,  // RD Congo
  "+221": 9,  // Sénégal
  "+32": 9,   // Belgique
  "+41": 9,   // Suisse
  "+44": 10,  // Royaume-Uni
  "+234": 10, // Nigeria
};

function normalizeDial(selectedDial: string, customDial: string): string {
  if (selectedDial !== "Autre") return selectedDial;
  const raw = customDial.replace(/[^\d+]/g, "");
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits ? `+${digits}` : "";
}

function getPhoneConstraint(dial: string): { min: number; max: number; placeholder: string } {
  const exact = DIAL_DIGIT_LENGTHS[dial];
  if (exact) {
    return {
      min: exact,
      max: exact,
      placeholder: dial === "+237" ? "6XXXXXXXX (9 chiffres) *" : `Numéro (${exact} chiffres) *`,
    };
  }
  return {
    min: 6,
    max: 15,
    placeholder: "Numéro (6 à 15 chiffres) *",
  };
}

function validatePhoneForDial(dial: string, rawDigits: string): string | null {
  if (!/^\+\d{1,4}$/.test(dial)) {
    return "Indicatif invalide (ex: +237, +33, +49…).";
  }
  const digits = rawDigits.replace(/\D/g, "");
  const rule = getPhoneConstraint(dial);
  if (rule.min === rule.max) {
    if (digits.length !== rule.min) {
      return `Pour l'indicatif ${dial}, veuillez saisir exactement ${rule.min} chiffres.`;
    }
    return null;
  }
  if (digits.length < rule.min || digits.length > rule.max) {
    return `Pour l'indicatif ${dial}, veuillez saisir entre ${rule.min} et ${rule.max} chiffres.`;
  }
  return null;
}

const TRANSPORT_ZONES = [
  { id: "ekie", label: "Ékié / Proximité (0 FCFA)", fee: 0, outOfService: false },
  { id: "mvan", label: "Mvan / Nsam / Efoulan (1 000 FCFA)", fee: 1000, outOfService: false },
  { id: "centre", label: "Centre-ville / Bastos / Tsinga (1 500 FCFA)", fee: 1500, outOfService: false },
  { id: "odza", label: "Odza / Simbock / Etoudi (2 000 FCFA)", fee: 2000, outOfService: false },
  { id: "hors_zone", label: "Hors zone de service (retrait au restaurant)", fee: 0, outOfService: true },
] as const;

function detectCameroonOperator(digits: string): "om" | "momo" {
  const clean = digits.replace(/\D/g, "").slice(-9);
  const p3 = Number(clean.slice(0, 3));
  // MTN Cameroun : 650-654, 670-679, 680-684
  if ((p3 >= 650 && p3 <= 654) || (p3 >= 670 && p3 <= 679) || (p3 >= 680 && p3 <= 684)) {
    return "momo";
  }
  // Orange Cameroun : 655-659, 685-689, 690-699
  return "om";
}

function splitPhone(full: string): { dial: string; customDial: string; num: string } {
  const clean = (full || "").trim();
  const known = COUNTRY_CODES.filter((c) => c !== "Autre").sort((a, b) => b.length - a.length);
  for (const code of known) {
    if (clean.startsWith(code)) {
      return { dial: code, customDial: "+", num: clean.slice(code.length).replace(/\D/g, "") };
    }
  }
  const genericMatch = /^(\+\d{1,4})(\d{6,15})$/.exec(clean.replace(/\s+/g, ""));
  if (genericMatch) {
    return { dial: "Autre", customDial: genericMatch[1], num: genericMatch[2] };
  }
  return { dial: "+237", customDial: "+", num: clean.replace(/\D/g, "").slice(-9) };
}

export default function CustomerLoyaltyPortal({
  menuItems = [],
}: {
  menuItems?: MenuItem[];
}) {
  const [mode, setMode] = useState<"login" | "register" | "forgot_request" | "forgot_reset">("login");
  const [customer, setCustomer] = useState<PublicCustomer | null>(null);
  const [orders, setOrders] = useState<LoyaltyOrder[]>([]);
  const [clientReservations, setClientReservations] = useState<ClientReservation[]>([]);
  const [tiers, setTiers] = useState<LoyaltyTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Auth form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [regDial, setRegDial] = useState("+237");
  const [regCustomDial, setRegCustomDial] = useState("+");
  const [regPhone, setRegPhone] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");

  // Profile edit form
  const [profFirstName, setProfFirstName] = useState("");
  const [profLastName, setProfLastName] = useState("");
  const [profEmail, setProfEmail] = useState("");
  const [profDial, setProfDial] = useState("+237");
  const [profCustomDial, setProfCustomDial] = useState("+");
  const [profPhone, setProfPhone] = useState("");
  const [profCurrentPw, setProfCurrentPw] = useState("");
  const [profNewPw, setProfNewPw] = useState("");
  const [profSaving, setProfSaving] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  // Cart & Order form
  const [selectedMenuId, setSelectedMenuId] = useState<string>(menuItems[0]?.id ?? "");
  const [selectedQty, setSelectedQty] = useState<number>(1);
  const [cart, setCart] = useState<CartItem[]>([]);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [orderDial, setOrderDial] = useState("+237");
  const [orderCustomDial, setOrderCustomDial] = useState("+");
  const [orderPhone, setOrderPhone] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("Sur place");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryLandmark, setDeliveryLandmark] = useState("");
  const [deliveryRecipientPhone, setDeliveryRecipientPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Orange Money");
  const [paymentGuideOpen, setPaymentGuideOpen] = useState(false);
  const [iwopayPopupOpen, setIwopayPopupOpen] = useState(false);
  const [qrZoomed, setQrZoomed] = useState(false);
  const [vipQrZoomed, setVipQrZoomed] = useState(false);
  const [tiersOpen, setTiersOpen] = useState(false);
  const [portalTab, setPortalTab] = useState<"order" | "reserve" | "profile">("order");
  const [resDate, setResDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [resTime, setResTime] = useState("19:00");
  const [resGuests, setResGuests] = useState(2);
  const [resSpace, setResSpace] = useState<"terrasse" | "salle" | "vip" | "privatisation-vip">("salle");
  const [resMessage, setResMessage] = useState("");
  const [resRemind2h, setResRemind2h] = useState(true);
  const [resConditionsAccepted, setResConditionsAccepted] = useState(false);
  const [resDepositMethod, setResDepositMethod] = useState("À régler sur confirmation");
  const [resDepositProof, setResDepositProof] = useState("");
  const [resIwopayRef, setResIwopayRef] = useState("");
  const [resSlots, setResSlots] = useState<
    { time: string; status: "available" | "limited" | "full"; remainingCapacity: number; totalCapacity: number }[]
  >([]);
  const [resSlotsLoading, setResSlotsLoading] = useState(false);
  const [resSlotsRefreshKey, setResSlotsRefreshKey] = useState(0);
  const [resSubmitting, setResSubmitting] = useState(false);
  const [transportZoneId, setTransportZoneId] = useState<string>("ekie");
  const [iwopayOperator, setIwopayOperator] = useState<"om" | "momo">("om");
  const [iwopayPhone, setIwopayPhone] = useState<string>("");
  const [iwopayLoading, setIwopayLoading] = useState(false);
  const [paymentProofUrl, setPaymentProofUrl] = useState("");
  const [iwopayOrderNumber, setIwopayOrderNumber] = useState("");
  const [extraNotes, setExtraNotes] = useState("");
  const [rewardCodeUsed, setRewardCodeUsed] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [completedOrder, setCompletedOrder] = useState<LoyaltyOrder | null>(null);
  const [completedReservation, setCompletedReservation] = useState<{
    id: string;
    date: string;
    time: string;
    space: string;
    guests: number;
    depositMethod: string;
    clientWhatsApp?: string;
  } | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<LoyaltyOrder | null>(null);

  const prefillFromCustomer = (c: PublicCustomer) => {
    const parts = c.name.trim().split(/\s+/).filter(Boolean);
    setFirstName(parts[0] ?? "");
    setLastName(parts.slice(1).join(" "));
    setProfFirstName(parts[0] ?? "");
    setProfLastName(parts.slice(1).join(" "));
    const { dial, customDial, num } = splitPhone(c.phone);
    setOrderDial(dial);
    setOrderCustomDial(customDial);
    setOrderPhone(num);
    setProfEmail(c.email);
    setProfDial(dial);
    setProfCustomDial(customDial);
    setProfPhone(num);
  };

  useEffect(() => {
    try {
      const refParam = new URLSearchParams(window.location.search).get("ref");
      if (refParam) {
        const raf = requestAnimationFrame(() => {
          setReferralCode(refParam.trim());
          setMode("register");
        });
        return () => cancelAnimationFrame(raf);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/loyalty", { cache: "no-store" })
      .then((r) => r.json())
      .then(
        (json: {
          customer?: PublicCustomer | null;
          orders?: LoyaltyOrder[];
          reservations?: ClientReservation[];
          tiers?: LoyaltyTier[];
        }) => {
          if (!active) return;
          const c = json.customer ?? null;
          setCustomer(c);
          if (c) prefillFromCustomer(c);
          setOrders(Array.isArray(json.orders) ? json.orders : []);
          setClientReservations(Array.isArray(json.reservations) ? json.reservations : []);
          setTiers(Array.isArray(json.tiers) ? json.tiers : []);
        },
      )
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const activeDial = normalizeDial(regDial, regCustomDial);
    const cleanRegDigits = regPhone.replace(/\D/g, "");
    if (mode === "register") {
      const phoneError = validatePhoneForDial(activeDial, cleanRegDigits);
      if (phoneError) {
        setError(phoneError);
        return;
      }
    }
    const fullRegPhone = `${activeDial}${cleanRegDigits}`;

    const payload =
      mode === "register"
        ? {
            action: "register",
            name,
            email,
            phone: fullRegPhone,
            password,
            referralCode: referralCode.trim(),
          }
        : { action: "login", email, password };

    const res = await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as {
      customer?: PublicCustomer;
      orders?: LoyaltyOrder[];
      tiers?: LoyaltyTier[];
      error?: string;
    };
    if (!res.ok) {
      setError(json.error ?? "Erreur d'authentification");
      return;
    }
    const c = json.customer ?? null;
    setCustomer(c);
    if (c) prefillFromCustomer(c);
    setOrders(json.orders ?? []);
    if (json.tiers) setTiers(json.tiers);
    setPassword("");
    if (mode === "register") {
      setNotice("Compte créé ! Un email de confirmation vous a été envoyé.");
    }
  };

  const handleForgotRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "forgot_request", email }),
    });
    const json = (await res.json()) as { message?: string; error?: string };
    if (!res.ok) {
      setError(json.error ?? "Impossible d'envoyer le code.");
      return;
    }
    setNotice(json.message ?? "Code envoyé par email !");
    setMode("forgot_reset");
  };

  const handleForgotReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "forgot_reset",
        email,
        code: resetCode,
        newPassword: resetNewPassword,
      }),
    });
    const json = (await res.json()) as { message?: string; error?: string };
    if (!res.ok) {
      setError(json.error ?? "Code invalide ou expiré.");
      return;
    }
    setNotice(json.message ?? "Mot de passe réinitialisé !");
    setResetCode("");
    setResetNewPassword("");
    setMode("login");
  };

  const handleUpdateProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    setNotice(null);
    setProfSaving(true);
    try {
      const activeProfDial = normalizeDial(profDial, profCustomDial);
      const cleanDigits = profPhone.replace(/\D/g, "");
      const phoneError = validatePhoneForDial(activeProfDial, cleanDigits);
      if (phoneError) {
        setError(phoneError);
        return;
      }
      const fullName = `${profFirstName.trim()} ${profLastName.trim()}`.trim();
      if (fullName.length < 2) {
        setError("Veuillez renseigner votre prénom et votre nom.");
        return;
      }
      const res = await fetch("/api/loyalty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_profile",
          name: fullName,
          email: profEmail.trim(),
          phone: `${activeProfDial}${cleanDigits}`,
          currentPassword: profCurrentPw || undefined,
          newPassword: profNewPw || undefined,
        }),
      });
      const json = (await res.json()) as {
        customer?: PublicCustomer;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Impossible de mettre à jour le profil.");
        return;
      }
      if (json.customer) {
        setCustomer(json.customer);
        prefillFromCustomer(json.customer);
      }
      setProfCurrentPw("");
      setProfNewPw("");
      setNotice(json.message ?? "Profil mis à jour !");
    } finally {
      setProfSaving(false);
    }
  };

  const handleCopyReferral = async () => {
    if (!customer) return;
    const link = `${window.location.origin}/client?ref=${encodeURIComponent(customer.qrCodeToken)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2500);
      setNotice("Lien d'invitation copié ! Partagez-le pour gagner +10 pts par ami.");
    } catch {
      setError("Copie impossible.");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setCustomer(null);
    setOrders([]);
  };

  const handleClaimReward = async (tierId: string, optionLabel: string) => {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "claim_reward", tierId, optionLabel }),
    });
    const json = (await res.json()) as {
      customer?: PublicCustomer;
      reward?: CustomerReward;
      error?: string;
    };
    if (!res.ok) {
      setError(json.error ?? "Impossible de réclamer ce cadeau.");
      return;
    }
    if (json.customer) setCustomer(json.customer);
    if (json.reward) {
      setNotice(`Cadeau débloqué : ${json.reward.label} (Code : ${json.reward.code}) !`);
    }
  };

  const handleAddToCart = () => {
    const item = menuItems.find((m) => m.id === selectedMenuId) ?? menuItems[0];
    if (!item) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.id === item.id ? { ...c, quantity: c.quantity + selectedQty } : c,
        );
      }
      return [...prev, { id: item.id, name: item.name, price: item.price, quantity: selectedQty }];
    });
    setSelectedQty(1);
  };

  const handleRemoveFromCart = (id: string) => {
    setCart((prev) => prev.filter((c) => c.id !== id));
  };

  const handleUpdateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart],
  );
  const selectedZone = useMemo(
    () => TRANSPORT_ZONES.find((z) => z.id === transportZoneId) ?? TRANSPORT_ZONES[0],
    [transportZoneId],
  );
  const transportFee =
    deliveryMode === "Sur place" || selectedZone.outOfService ? 0 : selectedZone.fee;
  const finalTotal = cartTotal + (cartTotal > 0 ? transportFee : 0);
  // Somme exacte des points par rapport aux menus sélectionnés dans le panier
  const estimatedPoints = useMemo(
    () =>
      cart.reduce(
        (sum, c) => sum + Math.max(1, Math.floor((c.price * c.quantity) / 1000)),
        0,
      ),
    [cart],
  );

  const handleInitiateIwopay = async () => {
    setError(null);
    setNotice(null);
    if (finalTotal < 500) {
      setError("Ajoutez d'abord des plats au panier.");
      return;
    }
    const digits = (iwopayPhone || orderPhone).replace(/\D/g, "").slice(-9);
    if (digits.length !== 9) {
      setError("Saisissez un numéro à 9 chiffres pour le paiement IWOPAY.");
      return;
    }
    setIwopayLoading(true);
    try {
      const res = await fetch("/api/payments/iwopay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operator: iwopayOperator,
          phone9Digits: digits,
          amount: finalTotal,
        }),
      });
      const json = (await res.json()) as {
        externalId?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.externalId) {
        setError(json.error ?? "Impossible de démarrer le paiement IWOPAY.");
        return;
      }
      setIwopayOrderNumber(json.externalId);
      setNotice(
        `Paiement IWOPAY lancé (${json.externalId}). ${json.message ?? "Validez sur votre téléphone puis soumettez votre commande."}`,
      );
    } catch {
      setError("Erreur réseau lors de l'appel IWOPAY.");
    } finally {
      setIwopayLoading(false);
    }
  };

  const handleProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setError("La capture ne doit pas dépasser 1 Mo.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPaymentProofUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePaymentMethodChange = (next: PaymentMethod) => {
    setPaymentMethod(next);
    if (next === "Orange Money" || next === "MTN Mobile Money") {
      setPaymentGuideOpen(true);
      setIwopayPopupOpen(false);
    } else if (next === "IWOPAY") {
      const digits = orderPhone.replace(/\D/g, "").slice(-9);
      setIwopayPhone(digits);
      const detected = detectCameroonOperator(digits);
      setIwopayOperator(detected);
      setIwopayPopupOpen(true);
      setPaymentGuideOpen(false);
    } else {
      setPaymentGuideOpen(false);
      setIwopayPopupOpen(false);
    }
  };

  useEffect(() => {
    if (portalTab !== "reserve" || !resDate) return;
    let active = true;
    const loadSlots = async () => {
      try {
        const res = await fetch(
          `/api/availability?date=${encodeURIComponent(resDate)}&space=${encodeURIComponent(resSpace)}`,
          { cache: "no-store" },
        );
        if (!res.ok) {
          if (active) setResSlots([]);
          return;
        }
        const json = (await res.json()) as {
          slots?: {
            time: string;
            status: "available" | "limited" | "full";
            remainingCapacity: number;
            totalCapacity: number;
          }[];
        };
        if (!active) return;
        const nextSlots = Array.isArray(json.slots) ? json.slots : [];
        setResSlots(nextSlots);
        const firstOpen = nextSlots.find(
          (s) => s.status !== "full" && s.remainingCapacity >= resGuests,
        );
        if (firstOpen) {
          setResTime((prev) =>
            nextSlots.some((s) => s.time === prev && s.status !== "full" && s.remainingCapacity >= resGuests)
              ? prev
              : firstOpen.time,
          );
        }
      } catch {
        if (active) setResSlots([]);
      } finally {
        if (active) setResSlotsLoading(false);
      }
    };
    const raf = requestAnimationFrame(() => {
      if (active) setResSlotsLoading(true);
    });
    void loadSlots();
    return () => {
      active = false;
      cancelAnimationFrame(raf);
    };
  }, [portalTab, resDate, resSpace, resGuests, resSlotsRefreshKey]);

  const handleClientReservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setError(null);
    setNotice(null);
    if (!resConditionsAccepted) {
      setError("Veuillez accepter la charte de réservation et d'acompte pour continuer.");
      return;
    }
    if (
      (resDepositMethod === "Orange Money" || resDepositMethod === "MTN Mobile Money") &&
      !resDepositProof
    ) {
      setError(
        `Veuillez joindre la preuve de paiement (capture d'écran) pour l'acompte par ${resDepositMethod}.`,
      );
      return;
    }
    if (resDepositMethod === "IWOPAY" && !resIwopayRef.trim()) {
      setError(
        "Veuillez d'abord initier et confirmer le paiement de l'acompte via le pop-up IWOPAY.",
      );
      return;
    }
    setResSubmitting(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${firstName} ${lastName}`.trim() || customer.name,
          phone: customer.phone,
          email: customer.email,
          date: resDate,
          time: resTime,
          guests: resGuests,
          space: resSpace,
          message: resMessage.trim() || undefined,
          remindEmail2h: resRemind2h,
          conditionsAccepted: resConditionsAccepted,
          depositPaymentMethod: resDepositMethod,
          depositProofUrl: resDepositProof || undefined,
          iwopayOrderNumber: resIwopayRef || undefined,
        }),
      });
      const json = (await res.json()) as {
        id?: string;
        clientWhatsApp?: string;
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        setError(json.error ?? "Impossible d'enregistrer la réservation.");
        if (typeof json.retryAfterSeconds === "number" && json.retryAfterSeconds > 0) {
          setRetryAfterSeconds(json.retryAfterSeconds);
        }
        return;
      }
      setCompletedReservation({
        id: json.id ?? "",
        date: resDate,
        time: resTime,
        space: resSpace,
        guests: resGuests,
        depositMethod: resDepositMethod,
        clientWhatsApp: json.clientWhatsApp,
      });
      setNotice(
        resRemind2h
          ? "Réservation enregistrée ! Un email de confirmation (avec la charte PDF) et un rappel 2h avant vous seront envoyés."
          : "Réservation enregistrée ! Un email de confirmation avec la charte PDF vous a été envoyé.",
      );
      setResMessage("");
      setResDepositProof("");
      setResIwopayRef("");
      setResConditionsAccepted(false);
      setResSlotsRefreshKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      // Recharge l'historique des réservations du client
      fetch("/api/loyalty", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: { reservations?: ClientReservation[] }) => {
          if (Array.isArray(d.reservations)) setClientReservations(d.reservations);
        })
        .catch(() => {});
    } catch {
      setError("Erreur réseau lors de la réservation.");
    } finally {
      setResSubmitting(false);
    }
  };

  const handleOrder = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (cart.length === 0) {
      setError("Ajoutez au moins un plat du menu au panier avant de commander.");
      return;
    }

    const activeDial = normalizeDial(orderDial, orderCustomDial);
    const digits = orderPhone.replace(/\D/g, "");
    const phoneError = validatePhoneForDial(activeDial, digits);
    if (phoneError) {
      setError(phoneError);
      return;
    }
    const fullPhone = `${activeDial}${digits}`;

    const isManualPayment =
      paymentMethod === "Orange Money" || paymentMethod === "MTN Mobile Money";
    if (isManualPayment && !paymentProofUrl) {
      setPaymentGuideOpen(true);
      setError("La capture de paiement est obligatoire pour valider et soumettre votre commande.");
      return;
    }
    if (paymentMethod === "IWOPAY" && !iwopayOrderNumber.trim()) {
      setError("Veuillez indiquer le numéro de commande enregistré sur IWOPAY.");
      return;
    }

    const itemsSummary =
      cart.map((c) => `${c.quantity}x ${c.name}`).join(", ") +
      (transportFee > 0 ? ` (+ Transport ${transportFee.toLocaleString("fr-FR")} FCFA)` : "");
    const res = await fetch("/api/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_order",
        amountFcfa: finalTotal,
        itemsSummary,
        items: cart,
        rewardCodeUsed,
        promoCode: promoCode.trim(),
        customerFirstName: firstName,
        customerLastName: lastName,
        customerPhone: fullPhone,
        deliveryMode,
        deliveryAddress,
        deliveryLandmark,
        deliveryRecipientPhone,
        paymentMethod,
        paymentProofUrl,
        iwopayOrderNumber: iwopayOrderNumber.trim(),
        extraNotes: extraNotes.trim(),
      }),
    });
    const json = (await res.json()) as {
      orders?: LoyaltyOrder[];
      order?: LoyaltyOrder;
      error?: string;
    };
    if (!res.ok) {
      setError(json.error ?? "Erreur commande.");
      return;
    }
    if (json.orders) setOrders(json.orders);
    if (json.order) setCompletedOrder(json.order);
    setCart([]);
    setRewardCodeUsed("");
    setPromoCode("");
    setPaymentProofUrl("");
    setIwopayOrderNumber("");
    setExtraNotes("");
  };

  const unlockedTiers = useMemo(() => {
    if (!customer) return [];
    return tiers.filter((t) => customer.points >= t.pointsRequired);
  }, [customer, tiers]);

  const availableRewards = useMemo(
    () => customer?.rewardsClaimed.filter((r) => r.status === "disponible") ?? [],
    [customer],
  );

  if (loading) {
    return <div className="py-16 text-center text-sm text-[#E8D8B8]/50">Chargement de votre espace…</div>;
  }

  if (!customer) {
    return (
      <div className="max-w-md mx-auto bg-[#1a1614] border border-[#4A2C20]/60 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="grid grid-cols-2 gap-2 bg-[#0F0D0A] p-1 rounded-xl border border-[#4A2C20]/50">
          <button
            type="button"
            onClick={() => { setMode("login"); setError(null); }}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
              mode === "login" ? "bg-[#C59A4A] text-[#171310]" : "text-[#E8D8B8]/60"
            }`}
          >
            <LogIn className="w-3.5 h-3.5" /> Connexion
          </button>
          <button
            type="button"
            onClick={() => { setMode("register"); setError(null); }}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
              mode === "register" ? "bg-[#C59A4A] text-[#171310]" : "text-[#E8D8B8]/60"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" /> Créer un compte
          </button>
        </div>

        {notice && (
          <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-700/50 rounded-xl px-3.5 py-2.5">
            {notice}
          </div>
        )}
        {error && (
          <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/50 rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}

        {(mode === "login" || mode === "register") && (
          <form onSubmit={handleAuth} className="space-y-3">
            {mode === "register" && (
              <>
                <input
                  type="text"
                  required
                  placeholder="Nom & Prénom *"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
                <div className="flex gap-2">
                  <select
                    value={regDial}
                    onChange={(e) => setRegDial(e.target.value)}
                    className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-3 text-sm text-[#C59A4A] font-semibold outline-none"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  {regDial === "Autre" && (
                    <input
                      type="tel"
                      inputMode="tel"
                      placeholder="+49"
                      maxLength={5}
                      value={regCustomDial}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                        setRegCustomDial(digits ? `+${digits}` : "+");
                      }}
                      className="w-20 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-3 text-sm text-[#C59A4A] font-semibold outline-none focus:border-[#C59A4A]"
                    />
                  )}
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={getPhoneConstraint(normalizeDial(regDial, regCustomDial)).max}
                    placeholder={getPhoneConstraint(normalizeDial(regDial, regCustomDial)).placeholder}
                    value={regPhone}
                    onChange={(e) =>
                      setRegPhone(
                        e.target.value
                          .replace(/\D/g, "")
                          .slice(0, getPhoneConstraint(normalizeDial(regDial, regCustomDial)).max),
                      )
                    }
                    className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Code de parrainage (optionnel — +10 pts pour votre ami)"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-xs text-[#C59A4A] placeholder:text-[#E8D8B8]/35 outline-none focus:border-[#C59A4A]"
                />
              </>
            )}
            <input
              type="email"
              required
              placeholder="Adresse email *"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
            <PasswordInput
              required
              minLength={6}
              placeholder="Mot de passe (6+ caractères) *"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl py-3 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm hover:opacity-90"
            >
              {mode === "register" ? "Créer ma carte de fidélité QR" : "Accéder à ma carte"}
            </button>
            {mode === "login" && (
              <button
                type="button"
                onClick={() => {
                  setMode("forgot_request");
                  setError(null);
                  setNotice(null);
                }}
                className="w-full text-center text-xs text-[#C59A4A]/80 hover:text-[#C59A4A] hover:underline pt-1"
              >
                Mot de passe oublié ?
              </button>
            )}
          </form>
        )}

        {mode === "forgot_request" && (
          <form onSubmit={handleForgotRequest} className="space-y-3">
            <p className="text-xs text-[#E8D8B8]/65 text-center">
              Saisissez votre email pour recevoir un code à 6 chiffres et réinitialiser votre mot de passe.
            </p>
            <input
              type="email"
              required
              placeholder="Votre adresse email *"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm"
            >
              Envoyer le code par email
            </button>
            <button
              type="button"
              onClick={() => setMode("login")}
              className="w-full text-center text-xs text-[#E8D8B8]/50 hover:text-[#E8D8B8]"
            >
              ← Retour à la connexion
            </button>
          </form>
        )}

        {mode === "forgot_reset" && (
          <form onSubmit={handleForgotReset} className="space-y-3">
            <input
              type="text"
              required
              maxLength={6}
              placeholder="Code à 6 chiffres reçu *"
              value={resetCode}
              onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-4 py-3 text-center font-mono text-lg tracking-[0.4em] text-[#C59A4A] outline-none focus:border-[#C59A4A]"
            />
            <PasswordInput
              required
              minLength={6}
              placeholder="Nouveau mot de passe (6+ car.) *"
              value={resetNewPassword}
              onChange={(e) => setResetNewPassword(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl py-3 text-sm text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm"
            >
              Réinitialiser le mot de passe
            </button>
            <button
              type="button"
              onClick={() => setMode("login")}
              className="w-full text-center text-xs text-[#E8D8B8]/50 hover:text-[#E8D8B8]"
            >
              ← Retour à la connexion
            </button>
          </form>
        )}
      </div>
    );
  }

  const qrPayload = JSON.stringify({
    token: customer.qrCodeToken,
    uuid: customer.uuid ?? customer.id,
    memberNumber: customer.memberNumber,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    points: customer.points,
  });
  // QR haute lisibilité (fond blanc / modules sombres) pour un scan instantané sur tous les appareils
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&bgcolor=FFFFFF&color=171310&margin=6&data=${encodeURIComponent(qrPayload)}`;
  const qrUrlLarge = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&bgcolor=FFFFFF&color=171310&margin=10&data=${encodeURIComponent(qrPayload)}`;

  return (
    <div className="space-y-3">
      {/* Carte de fidélité ultra-compacte : 3 cases points à gauche + QR tout en haut à droite */}
      <div className="bg-gradient-to-br from-[#1f1813] to-[#130f0d] border border-[#C59A4A]/45 rounded-2xl p-3 sm:p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-[#C59A4A] font-semibold truncate">
                  {customer.name} · {formatMemberNumber(customer.memberNumber)}
                </p>
                <p className="text-[10px] text-[#E8D8B8]/50 truncate">{customer.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1 text-[10px] text-[#E8D8B8]/50 hover:text-red-400 flex-shrink-0"
              >
                <LogOut className="w-3 h-3" /> Sortir
              </button>
            </div>

            {/* 3 cases de points à gauche du QR */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="bg-[#0F0D0A] border border-[#C59A4A]/40 rounded-lg px-2 py-1.5 text-center">
                <p className="text-[9px] text-[#E8D8B8]/50 leading-none">Dispo</p>
                <p className="text-xs sm:text-sm font-bold text-[#C59A4A] mt-0.5">{customer.points} pts</p>
              </div>
              <div className="bg-[#0F0D0A] border border-emerald-700/40 rounded-lg px-2 py-1.5 text-center">
                <p className="text-[9px] text-[#E8D8B8]/50 leading-none">Collectés</p>
                <p className="text-xs sm:text-sm font-bold text-emerald-400 mt-0.5">
                  {customer.totalPointsEarned ?? customer.points} pts
                </p>
              </div>
              <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-lg px-2 py-1.5 text-center">
                <p className="text-[9px] text-[#E8D8B8]/50 leading-none">Dépensé</p>
                <p className="text-xs sm:text-sm font-bold text-[#E8D8B8] mt-0.5">
                  {customer.totalSpentFcfa.toLocaleString("fr-FR")} F
                </p>
              </div>
            </div>
          </div>

          {/* QR Code compact tout en haut à droite (cliquable pour agrandir) */}
          <button
            type="button"
            onClick={() => setVipQrZoomed(true)}
            title="Cliquer pour afficher le QR Code en grand"
            aria-label="Afficher ma carte QR VIP en grand"
            className="bg-[#171310] border border-[#C59A4A]/40 hover:border-[#C59A4A] rounded-xl p-1.5 text-center flex-shrink-0 cursor-zoom-in transition-colors"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrUrl} alt="QR Code Fidélité" width={68} height={68} className="rounded-lg w-16 h-16 sm:w-[72px] sm:h-[72px]" />
            <p className="text-[8px] text-[#C59A4A] flex items-center justify-center gap-0.5 mt-0.5">
              <Maximize2 className="w-2.5 h-2.5" /> Agrandir
            </p>
          </button>
        </div>
      </div>

      {/* Barre de progression vers le prochain avantage VIP */}
      {tiers.length > 0 && <VipNextRewardBar points={customer.points} tiers={tiers} />}

      {/* Messages juste après la carte */}
      {notice && (
        <div className="bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {notice}
        </div>
      )}
      {error && (
        <div className="bg-red-950/50 border border-red-800/50 text-red-300 rounded-xl px-3.5 py-2.5 text-xs">
          {error}
        </div>
      )}

      {/* Écran de confirmation après soumission d'une réservation */}
      {completedReservation && (
        <div className="bg-gradient-to-br from-[#1f1813] to-[#130f0d] border border-emerald-500/45 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 text-emerald-400">
              <CheckCircle2 className="w-7 h-7 flex-shrink-0" />
              <div>
                <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8]">
                  Réservation transmise avec succès !
                </h3>
                <p className="text-xs text-[#E8D8B8]/70 mt-0.5">
                  {completedReservation.date} à {completedReservation.time} · {completedReservation.space} ·{" "}
                  {completedReservation.guests} pers. · Acompte : {completedReservation.depositMethod}
                </p>
                <p className="text-[11px] text-[#C59A4A] mt-1">
                  La charte de réservation (PDF) vous a été envoyée par email.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCompletedReservation(null)}
              aria-label="Fermer"
              className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/60 hover:text-[#E8D8B8]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {completedReservation.clientWhatsApp && (
              <a
                href={completedReservation.clientWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                <Check className="w-3.5 h-3.5" /> WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setCompletedReservation(null);
                setPortalTab("reserve");
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold"
            >
              <History className="w-3.5 h-3.5" /> Mes réservations
            </button>
            <button
              type="button"
              onClick={() => {
                setCompletedReservation(null);
                setPortalTab("order");
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-xs font-semibold text-[#E8D8B8]"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#C59A4A]" /> Commander
            </button>
            <Link
              href={`/reservation/${completedReservation.id}`}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-xs font-semibold text-[#E8D8B8]"
            >
              <Eye className="w-3.5 h-3.5 text-[#C59A4A]" /> Suivi en direct
            </Link>
          </div>
        </div>
      )}

      {/* Écran de confirmation & redirection post-commande */}
      {completedOrder && (
        <div className="bg-gradient-to-br from-[#1f1813] to-[#130f0d] border border-emerald-500/45 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3 text-emerald-400">
            <CheckCircle2 className="w-7 h-7 flex-shrink-0" />
            <div>
              <h3 className="font-[family-name:var(--font-playfair)] text-2xl text-[#E8D8B8]">
                Commande transmise avec succès !
              </h3>
              <p className="text-xs text-[#E8D8B8]/65">
                Montant : {completedOrder.amountFcfa.toLocaleString("fr-FR")} FCFA · +{completedOrder.pointsEarned} pts crédités dès validation paiement. Une copie email vous a été envoyée.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedOrder(completedOrder)}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold"
            >
              <Eye className="w-3.5 h-3.5" /> Récapitulatif
            </button>
            <button
              type="button"
              onClick={() => {
                setCompletedOrder(null);
                setPortalTab("order");
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 hover:border-[#C59A4A] text-xs font-semibold text-[#E8D8B8]"
            >
              <History className="w-3.5 h-3.5 text-[#C59A4A]" /> Historique commandes
            </button>
            <button
              type="button"
              onClick={() => {
                setCompletedOrder(null);
                setPortalTab("profile");
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 hover:border-[#C59A4A] text-xs font-semibold text-[#E8D8B8]"
            >
              <User className="w-3.5 h-3.5 text-[#C59A4A]" /> Mon profil
            </button>
            <button
              type="button"
              onClick={() => {
                setCompletedOrder(null);
                setPortalTab("reserve");
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 hover:border-[#C59A4A] text-xs font-semibold text-[#E8D8B8]"
            >
              <CalendarDays className="w-3.5 h-3.5 text-[#C59A4A]" /> Réserver une table
            </button>
            <Link
              href="/carte"
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 hover:border-[#C59A4A] text-xs font-semibold text-[#E8D8B8]"
            >
              <UtensilsCrossed className="w-3.5 h-3.5 text-[#C59A4A]" /> Autres services &amp; Menu
            </Link>
            <Link
              href="/"
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 hover:border-[#C59A4A] text-xs font-semibold text-[#E8D8B8]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C59A4A]" /> Visite guidée du site
            </Link>
            <Link
              href="/avis-chat"
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#C59A4A]/50 hover:bg-[#C59A4A] hover:text-[#171310] text-xs font-semibold text-[#C59A4A]"
            >
              <Star className="w-3.5 h-3.5" /> Laisser un avis
            </Link>
            <Link
              href="/equipe"
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 hover:border-[#C59A4A] text-xs font-semibold text-[#E8D8B8]"
            >
              <Users className="w-3.5 h-3.5 text-[#C59A4A]" /> Contacter le Staff
            </Link>
          </div>
        </div>
      )}

      {/* Paliers de fidélité en menu déroulant (replié par défaut pour gain d'espace mobile) */}
      <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setTiersOpen((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#4A2C20]/20 transition-colors"
        >
          <span className="text-sm font-semibold text-[#E8D8B8] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#C59A4A]" />
            Paliers de fidélité &amp; Cadeaux ({tiers.length})
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#C59A4A] transition-transform ${tiersOpen ? "rotate-180" : ""}`}
          />
        </button>

        {tiersOpen && (
          <div className="p-4 pt-1 border-t border-[#4A2C20]/40 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {tiers.map((tier) => {
                const pct = Math.min(100, Math.round((customer.points / tier.pointsRequired) * 100));
                return (
                  <div key={tier.id} className="bg-[#0F0D0A] border border-[#4A2C20]/50 rounded-xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#E8D8B8]">{tier.title}</span>
                      <span className="text-[#C59A4A] font-bold">{tier.pointsRequired} pts</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#1a1614] overflow-hidden">
                      <div className="h-full bg-[#C59A4A] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[11px] text-[#E8D8B8]/50">{tier.options.join(" · ")}</p>
                  </div>
                );
              })}
            </div>

            {customer.rewardsClaimed.length > 0 && (
              <div className="pt-2 border-t border-[#4A2C20]/50 space-y-1.5">
                <p className="text-xs font-semibold text-[#C59A4A] flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5" /> Mes cadeaux réclamés
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {customer.rewardsClaimed.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between text-xs bg-[#0F0D0A] border border-[#4A2C20]/50 rounded-xl px-3 py-2"
                    >
                      <span>
                        <strong className="text-[#C59A4A]">{r.code}</strong> · {r.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] ${
                          r.status === "disponible"
                            ? "bg-emerald-950/60 text-emerald-300"
                            : "bg-[#4A2C20]/60 text-[#E8D8B8]/50"
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Paliers débloqués */}
      {unlockedTiers.length > 0 && (
        <div className="bg-[#C59A4A]/10 border border-[#C59A4A]/45 rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#C59A4A]">
            <Sparkles className="w-5 h-5" />
            <h3 className="font-[family-name:var(--font-playfair)] text-xl">
              Félicitations ! Choisissez votre récompense débloquée
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {unlockedTiers.map((tier) => (
              <div
                key={tier.id}
                className="bg-[#130f0d] border border-[#C59A4A]/30 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#E8D8B8]">{tier.title}</span>
                  <span className="text-xs font-bold text-[#C59A4A]">-{tier.pointsRequired} pts</span>
                </div>
                <p className="text-xs text-[#E8D8B8]/60">{tier.description}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {tier.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => void handleClaimReward(tier.id, opt)}
                      className="px-3 py-1.5 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold hover:opacity-90"
                    >
                      Choisir : {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Switch Commander | Réserver | Profil & Inviter */}
      <div className="grid grid-cols-3 gap-1.5 bg-[#1a1614] p-1.5 rounded-2xl border border-[#4A2C20]/60">
        <button
          type="button"
          onClick={() => setPortalTab("order")}
          className={`py-2 px-2 rounded-xl text-[11px] sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors ${
            portalTab === "order" ? "bg-[#C59A4A] text-[#171310]" : "text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
          }`}
        >
          <ShoppingBag className="w-4 h-4 flex-shrink-0" /> <span className="truncate">Commander</span>
        </button>
        <button
          type="button"
          onClick={() => setPortalTab("reserve")}
          className={`py-2 px-2 rounded-xl text-[11px] sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors ${
            portalTab === "reserve" ? "bg-[#C59A4A] text-[#171310]" : "text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
          }`}
        >
          <CalendarDays className="w-4 h-4 flex-shrink-0" /> <span className="truncate">Réserver</span>
        </button>
        <button
          type="button"
          onClick={() => setPortalTab("profile")}
          className={`py-2 px-2 rounded-xl text-[11px] sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors ${
            portalTab === "profile" ? "bg-[#C59A4A] text-[#171310]" : "text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
          }`}
        >
          <User className="w-4 h-4 flex-shrink-0" /> <span className="truncate">Profil</span>
        </button>
      </div>

      {/* Onglet Profil & Parrainage (+10 pts par ami invité qui paie une commande) */}
      {portalTab === "profile" && (
        <div className="space-y-4">
          {/* Parrainage */}
          <div className="bg-gradient-to-br from-[#1f1813] to-[#130f0d] border border-[#C59A4A]/45 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#C59A4A] flex items-center gap-2">
                <Share2 className="w-4 h-4" /> Inviter des amis (+10 pts / ami)
              </h3>
              <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 font-semibold">
                {customer.referralsCount ?? 0} invité(s) · +{customer.referralPointsEarned ?? 0} pts gagnés
              </span>
            </div>
            <p className="text-xs text-[#E8D8B8]/70">
              Partagez votre lien d&apos;invitation. Dès qu&apos;un ami inscrit passe une commande et qu&apos;elle est marquée payée, vous gagnez automatiquement <strong>+10 points de fidélité</strong> utilisables sur tout le menu !
            </p>
            <div className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-[#C59A4A] truncate">
                {customer.qrCodeToken}
              </span>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyReferral()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C59A4A] text-[#171310] text-xs font-bold"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedRef ? "Copié" : "Copier lien"}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Rejoins La Cachette et gagne des récompenses ! Utilise mon lien d'invitation : https://resto.chreolempire.com/client?ref=${customer.qrCodeToken}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-700/40 border border-emerald-500/40 text-emerald-200 text-xs font-semibold"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          </div>

          {/* Modifier mes informations de profil */}
          <form
            onSubmit={handleUpdateProfile}
            className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-3"
          >
            <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#E8D8B8]">
              Mon profil client ({formatMemberNumber(customer.memberNumber)})
            </h3>
            <p className="text-[11px] text-[#E8D8B8]/45 font-mono break-all">
              UUID : {customer.uuid ?? customer.id}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Prénom</label>
                <input
                  type="text"
                  required
                  value={profFirstName}
                  onChange={(e) => setProfFirstName(e.target.value)}
                  placeholder="Votre prénom"
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Nom</label>
                <input
                  type="text"
                  required
                  value={profLastName}
                  onChange={(e) => setProfLastName(e.target.value)}
                  placeholder="Votre nom"
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Adresse email</label>
              <input
                type="email"
                required
                value={profEmail}
                onChange={(e) => setProfEmail(e.target.value)}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Téléphone</label>
              <div className="flex gap-2">
                <select
                  value={profDial}
                  onChange={(e) => setProfDial(e.target.value)}
                  className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-2.5 text-xs text-[#C59A4A] font-semibold outline-none"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {profDial === "Autre" && (
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="+49"
                    maxLength={5}
                    value={profCustomDial}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                      setProfCustomDial(digits ? `+${digits}` : "+");
                    }}
                    className="w-20 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-2.5 text-xs text-[#C59A4A] font-semibold outline-none focus:border-[#C59A4A]"
                  />
                )}
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={getPhoneConstraint(normalizeDial(profDial, profCustomDial)).max}
                  placeholder={getPhoneConstraint(normalizeDial(profDial, profCustomDial)).placeholder}
                  value={profPhone}
                  onChange={(e) =>
                    setProfPhone(
                      e.target.value
                        .replace(/\D/g, "")
                        .slice(0, getPhoneConstraint(normalizeDial(profDial, profCustomDial)).max),
                    )
                  }
                  className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
              </div>
            </div>
            <div className="pt-2 border-t border-[#4A2C20]/40 space-y-2">
              <p className="text-[11px] text-[#C59A4A] font-semibold">
                Changer le mot de passe (optionnel)
              </p>
              <PasswordInput
                placeholder="Mot de passe actuel"
                value={profCurrentPw}
                onChange={(e) => setProfCurrentPw(e.target.value)}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
              <PasswordInput
                minLength={6}
                placeholder="Nouveau mot de passe (6+ car.)"
                value={profNewPw}
                onChange={(e) => setProfNewPw(e.target.value)}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
            </div>
            <button
              type="submit"
              disabled={profSaving}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm disabled:opacity-50"
            >
              {profSaving ? "Enregistrement…" : "Enregistrer mon profil"}
            </button>
            <div className="pt-2 border-t border-[#4A2C20]/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#E8D8B8]/60">
              <span>QR Code compromis ? Révoquez-le en 1 clic :</span>
              <button
                type="button"
                onClick={async () => {
                  if (!confirm("Révoquer l'ancien QR Code VIP et en générer un nouveau ?")) return;
                  const res = await fetch("/api/loyalty", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "rotate_qr_token" }),
                  });
                  const json = (await res.json().catch(() => ({}))) as {
                    customer?: PublicCustomer;
                    message?: string;
                    error?: string;
                  };
                  if (!res.ok) {
                    setError(json.error ?? "Impossible de régénérer le QR Code.");
                    return;
                  }
                  if (json.customer) setCustomer(json.customer);
                  setNotice(json.message ?? "Nouveau QR Code VIP généré !");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F0D0A] border border-[#C59A4A]/40 text-[#C59A4A] hover:bg-[#C59A4A] hover:text-[#171310] font-semibold transition-colors"
              >
                <QrCode className="w-3.5 h-3.5" /> Régénérer mon QR
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Réservation table ou salon depuis l'espace client */}
      {portalTab === "reserve" && (
        <form
          onSubmit={handleClientReservation}
          className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-5 space-y-4"
        >
          <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8] flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#C59A4A]" /> Réserver une table ou un salon VIP
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Date</label>
              <input
                type="date"
                required
                min={new Date().toISOString().slice(0, 10)}
                value={resDate}
                onChange={(e) => setResDate(e.target.value)}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Espace / Salon</label>
              <select
                value={resSpace}
                onChange={(e) => {
                  const next = e.target.value as "terrasse" | "salle" | "vip" | "privatisation-vip";
                  const maxMap = { salle: 20, terrasse: 15, vip: 4, "privatisation-vip": 2 };
                  setResSpace(next);
                  setResGuests((g) => Math.min(g, maxMap[next]));
                }}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8]"
              >
                <option value="salle">Salle Principale (max 20 pers.)</option>
                <option value="terrasse">Terrasse (max 15 pers.)</option>
                <option value="vip">Salon VIP Lounge (max 4 pers.)</option>
                <option value="privatisation-vip">Privatisation VIP (2 pers.)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Nombre de convives</label>
              <input
                type="number"
                min={1}
                max={resSpace === "salle" ? 20 : resSpace === "terrasse" ? 15 : resSpace === "vip" ? 4 : 2}
                required
                value={resGuests}
                onChange={(e) => {
                  const max =
                    resSpace === "salle" ? 20 : resSpace === "terrasse" ? 15 : resSpace === "vip" ? 4 : 2;
                  setResGuests(Math.max(1, Math.min(max, Number(e.target.value) || 1)));
                }}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#E8D8B8]/55 mb-1">Heure souhaitée</label>
              <input
                type="time"
                required
                value={resTime}
                onChange={(e) => setResTime(e.target.value)}
                className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8]"
              />
            </div>
          </div>

          {/* Créneaux synchronisés en temps réel */}
          <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                Créneaux disponibles ({resDate})
              </span>
              {resSlotsLoading && (
                <span className="text-[10px] text-[#E8D8B8]/50">Synchronisation…</span>
              )}
            </div>
            {resSlots.length === 0 ? (
              <p className="text-xs text-[#E8D8B8]/50">
                {resSlotsLoading
                  ? "Chargement des créneaux…"
                  : "Aucun créneau renvoyé — choisissez votre heure ci-dessus (la disponibilité et les doublons seront vérifiés à l'envoi)."}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {resSlots.map((slot) => {
                  const disabled = slot.status === "full" || slot.remainingCapacity < resGuests;
                  const selected = resTime === slot.time;
                  return (
                    <button
                      key={slot.time}
                      type="button"
                      disabled={disabled}
                      onClick={() => setResTime(slot.time)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        selected
                          ? "bg-[#C59A4A] text-[#171310] border-[#C59A4A]"
                          : disabled
                            ? "bg-[#1a1614] text-[#E8D8B8]/25 border-[#4A2C20]/30 cursor-not-allowed line-through"
                            : slot.status === "limited"
                              ? "bg-amber-950/40 text-amber-200 border-amber-700/50 hover:border-[#C59A4A]"
                              : "bg-[#1a1614] text-[#E8D8B8] border-[#4A2C20]/70 hover:border-[#C59A4A]"
                      }`}
                    >
                      {slot.time}
                      <span className="ml-1 text-[10px] opacity-75">
                        ({slot.remainingCapacity} pl.)
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <textarea
            rows={2}
            placeholder="Demande spéciale (anniversaire, table calme...)"
            value={resMessage}
            onChange={(e) => setResMessage(e.target.value)}
            className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2 text-xs text-[#E8D8B8]"
          />

          {/* Opt-in alerte email 2h avant */}
          <label className="flex items-start gap-2.5 bg-[#0F0D0A] border border-[#C59A4A]/35 rounded-xl px-3.5 py-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={resRemind2h}
              onChange={(e) => setResRemind2h(e.target.checked)}
              className="mt-0.5 accent-[#C59A4A]"
            />
            <span className="text-xs text-[#E8D8B8]/85">
              Oui, je souhaite être <strong>alerté par email 2 heures avant</strong> l&apos;heure de ma réservation ({customer.email}).
            </span>
          </label>
          {/* Charte d'acompte & conditions VIP obligatoires */}
          <ReservationPolicyCard
            space={resSpace}
            time={resTime}
            initialPhone={customer.phone}
            accepted={resConditionsAccepted}
            onAcceptedChange={setResConditionsAccepted}
            depositPaymentMethod={resDepositMethod}
            onDepositPaymentMethodChange={setResDepositMethod}
            depositProofUrl={resDepositProof}
            onDepositProofChange={setResDepositProof}
            iwopayOrderNumber={resIwopayRef}
            onIwopayOrderNumberChange={setResIwopayRef}
          />

          <button
            type="submit"
            disabled={resSubmitting || !resConditionsAccepted}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm disabled:opacity-50"
          >
            {resSubmitting ? "Envoi…" : "Confirmer ma réservation"}
          </button>

          {/* Historique des réservations du client */}
          <div className="pt-4 mt-2 border-t border-[#4A2C20]/50 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#C59A4A] flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" /> Historique de mes réservations ({clientReservations.length})
            </h4>
            {clientReservations.length === 0 ? (
              <p className="text-xs text-[#E8D8B8]/45">Aucune réservation enregistrée pour ce compte.</p>
            ) : (
              <div className="space-y-2">
                {clientReservations.map((r) => (
                  <div
                    key={r.id}
                    className="bg-[#0F0D0A] border border-[#4A2C20]/55 rounded-xl px-3.5 py-2.5 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#E8D8B8]">
                        {r.date} · {r.time}{r.endTime ? ` → ${r.endTime}` : ""} ({r.guests} pers.)
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#4A2C20]/65 text-[#C59A4A]">
                        {r.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#E8D8B8]/60">
                      Espace : <strong>{r.space}</strong>
                      {typeof r.depositAmountFcfa === "number"
                        ? ` · Acompte : ${r.depositAmountFcfa.toLocaleString("fr-FR")} FCFA`
                        : ""}
                    </p>
                    {r.statusNote && (
                      <p className="text-[11px] text-[#C59A4A]/85 italic">Note : {r.statusNote}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      )}

      {/* Formulaire complet de commande directement visible */}
      {portalTab === "order" && (
        <div className="bg-[#1a1614] border border-[#4A2C20]/60 rounded-2xl p-4 sm:p-5 space-y-4">
          <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#E8D8B8] flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#C59A4A]" /> Passer commande &amp; gagner des points
          </h3>

          {/* Sélecteur menu du jour -> Ajouter au panier */}
          <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 space-y-3">
            <p className="text-xs text-[#C59A4A] font-semibold">1. Menu disponible du jour</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedMenuId}
                onChange={(e) => setSelectedMenuId(e.target.value)}
                className="flex-1 bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none"
              >
                {menuItems.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.price.toLocaleString("fr-FR")} FCFA (+{Math.max(1, Math.floor(m.price / 1000))} pts)
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-[#4A2C20]/70 bg-[#1a1614] overflow-hidden">
                  <button
                    type="button"
                    aria-label="Diminuer la quantité"
                    onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                    disabled={selectedQty <= 1}
                    className="px-3 py-2 text-[#E8D8B8] hover:bg-[#4A2C20]/40 disabled:opacity-35 transition"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="min-w-8 text-center text-xs font-bold text-[#C59A4A] tabular-nums">
                    {selectedQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Augmenter la quantité"
                    onClick={() => setSelectedQty((q) => Math.min(20, q + 1))}
                    disabled={selectedQty >= 20}
                    className="px-3 py-2 text-[#E8D8B8] hover:bg-[#4A2C20]/40 disabled:opacity-35 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Panier
                </button>
              </div>
            </div>

            {cart.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#4A2C20]/40">
                {cart.map((c) => {
                  const lineTotal = c.price * c.quantity;
                  const linePts = Math.max(1, Math.floor(lineTotal / 1000));
                  return (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="inline-flex items-center rounded-lg border border-[#4A2C20]/60 bg-[#1a1614] overflow-hidden shrink-0">
                          <button
                            type="button"
                            aria-label={`Retirer 1 ${c.name}`}
                            onClick={() => handleUpdateCartQty(c.id, -1)}
                            className="px-2 py-1 text-[#E8D8B8] hover:bg-[#4A2C20]/40"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="min-w-6 text-center text-[11px] font-bold text-[#C59A4A] tabular-nums">
                            {c.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Ajouter 1 ${c.name}`}
                            onClick={() => handleUpdateCartQty(c.id, 1)}
                            className="px-2 py-1 text-[#E8D8B8] hover:bg-[#4A2C20]/40"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-[#E8D8B8] break-words min-w-0">{c.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-auto">
                        <span className="text-[#C59A4A] font-semibold">
                          {lineTotal.toLocaleString("fr-FR")} FCFA{" "}
                          <span className="text-emerald-400 text-[11px]">(+{linePts} pts)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromCart(c.id)}
                          className="text-red-400 hover:text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className="flex justify-between pt-2 border-t border-[#4A2C20]/40 text-sm font-bold text-[#C59A4A]">
                  <span>
                    Total à régler{transportFee > 0 ? ` (incl. ${transportFee} FCFA transport)` : ""}
                  </span>
                  <span>
                    {finalTotal.toLocaleString("fr-FR")} FCFA{" "}
                    <span className="text-emerald-400 text-xs">(+{estimatedPoints} pts)</span>
                  </span>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleOrder} className="space-y-3">
            {/* Coordonnées client pré-remplies */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder="Prénom *"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
              <input
                type="text"
                required
                placeholder="Nom *"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
            </div>

            {/* Indicatif +237 par défaut + 9 chiffres */}
            <div className="flex gap-2">
              <select
                value={orderDial}
                onChange={(e) => setOrderDial(e.target.value)}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-2.5 text-xs text-[#C59A4A] font-semibold outline-none"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              {orderDial === "Autre" && (
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="+49"
                  maxLength={5}
                  value={orderCustomDial}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                    setOrderCustomDial(digits ? `+${digits}` : "+");
                  }}
                  className="w-20 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-2.5 py-2.5 text-xs text-[#C59A4A] font-semibold outline-none focus:border-[#C59A4A]"
                />
              )}
              <input
                type="tel"
                inputMode="numeric"
                required
                maxLength={getPhoneConstraint(normalizeDial(orderDial, orderCustomDial)).max}
                placeholder={getPhoneConstraint(normalizeDial(orderDial, orderCustomDial)).placeholder}
                value={orderPhone}
                onChange={(e) =>
                  setOrderPhone(
                    e.target.value
                      .replace(/\D/g, "")
                      .slice(0, getPhoneConstraint(normalizeDial(orderDial, orderCustomDial)).max),
                  )
                }
                className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={deliveryMode}
                onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8] outline-none"
              >
                <option value="Sur place">Mode : Sur place</option>
                <option value="À emporter">Mode : À emporter</option>
                <option value="Livraison">Mode : Livraison à domicile</option>
              </select>

              <div className="flex gap-1.5">
                <select
                  value={paymentMethod}
                  onChange={(e) => handlePaymentMethodChange(e.target.value as PaymentMethod)}
                  className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8] outline-none"
                >
                  <option value="Orange Money">Paiement : Orange Money</option>
                  <option value="MTN Mobile Money">Paiement : MTN Mobile Money</option>
                  <option value="Espèces en caisse">Paiement : Espèces en caisse</option>
                  <option value="IWOPAY">Paiement instantané : IWOPAY</option>
                </select>
                {(paymentMethod === "Orange Money" || paymentMethod === "MTN Mobile Money") && (
                  <button
                    type="button"
                    onClick={() => setPaymentGuideOpen(true)}
                    title="Voir la procédure de paiement"
                    className="px-2.5 rounded-xl bg-[#C59A4A]/20 border border-[#C59A4A]/40 text-[#C59A4A]"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Zone & frais de transport pour À emporter ou Livraison */}
            {(deliveryMode === "À emporter" || deliveryMode === "Livraison") && (
              <div className="bg-[#0F0D0A] border border-[#C59A4A]/35 rounded-xl p-3 space-y-2">
                <label className="block text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                  Zone &amp; Frais de transport ({deliveryMode})
                </label>
                <select
                  value={transportZoneId}
                  onChange={(e) => setTransportZoneId(e.target.value)}
                  className="w-full bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none"
                >
                  {TRANSPORT_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.label}
                    </option>
                  ))}
                </select>
                {selectedZone.outOfService && (
                  <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-700/50 rounded-xl px-3 py-2">
                    ⚠️ Votre zone est hors de notre service de transport : merci de vous rapprocher du restaurant <strong>La Cachette (Ékié, Yaoundé)</strong> pour récupérer votre commande.
                  </p>
                )}
              </div>
            )}

            {/* Formulaire complet de livraison si Livraison */}
            {deliveryMode === "Livraison" && (
              <div className="bg-[#0F0D0A] border border-[#C59A4A]/35 rounded-xl p-3 space-y-2.5">
                <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                  Informations de livraison
                </p>
                <input
                  type="text"
                  required
                  placeholder="Quartier & Adresse exacte à Yaoundé *"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Point de repère (ex: face pharmacie...)"
                    value={deliveryLandmark}
                    onChange={(e) => setDeliveryLandmark(e.target.value)}
                    className="bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                  />
                  <input
                    type="tel"
                    placeholder="Tél. destinataire (si différent)"
                    value={deliveryRecipientPhone}
                    onChange={(e) => setDeliveryRecipientPhone(e.target.value)}
                    className="bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                  />
                </div>
              </div>
            )}

            {(paymentMethod === "Orange Money" || paymentMethod === "MTN Mobile Money") && (
              <div className="bg-[#0F0D0A] border border-[#C59A4A]/40 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[#C59A4A]">
                    Preuve de paiement {paymentMethod} (obligatoire pour valider) :
                  </p>
                  <button
                    type="button"
                    onClick={() => setPaymentGuideOpen(true)}
                    className="text-[11px] underline text-[#C59A4A]"
                  >
                    Procédure pas à pas
                  </button>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleProofUpload}
                  className="text-xs text-[#E8D8B8]/70"
                />
                {paymentProofUrl && (
                  <p className="text-[11px] text-emerald-400">✓ Capture prête à l&apos;envoi</p>
                )}
              </div>
            )}

            {paymentMethod === "Espèces en caisse" && (
              <div className="bg-[#0F0D0A] border border-[#C59A4A]/35 rounded-xl px-3.5 py-2.5 text-xs text-[#E8D8B8]/80">
                💵 <strong>Paiement en caisse :</strong> les informations pour le règlement en caisse vous seront communiquées une fois votre commande prête.
              </div>
            )}

            {paymentMethod === "IWOPAY" && (
              <div className="bg-[#0F0D0A] border border-[#C59A4A]/40 rounded-xl p-3 space-y-2.5">
                <p className="text-xs text-[#C59A4A] font-semibold">
                  Tunnel de paiement automatique IWOPAY (Chreol Empire API)
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={iwopayOperator}
                    onChange={(e) => setIwopayOperator(e.target.value as "om" | "momo")}
                    className="bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none"
                  >
                    <option value="om">Orange Money (OM)</option>
                    <option value="momo">MTN Mobile Money (MoMo)</option>
                  </select>
                  <button
                    type="button"
                    disabled={iwopayLoading || cart.length === 0}
                    onClick={() => void handleInitiateIwopay()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59A4A] text-[#171310] text-xs font-bold disabled:opacity-40"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {iwopayLoading
                      ? "Lancement…"
                      : `Lancer paiement IWOPAY (${finalTotal.toLocaleString("fr-FR")} FCFA)`}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Numéro de commande enregistré sur IWOPAY *"
                  value={iwopayOrderNumber}
                  onChange={(e) => setIwopayOrderNumber(e.target.value)}
                  className="w-full bg-[#1a1614] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
              </div>
            )}

            {/* Carte cadeau + Code promo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={rewardCodeUsed}
                onChange={(e) => setRewardCodeUsed(e.target.value)}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2.5 text-xs text-[#E8D8B8] outline-none"
              >
                <option value="">Carte cadeau fidélité (optionnel)</option>
                {availableRewards.map((r) => (
                  <option key={r.id} value={r.code}>
                    {r.code} — {r.label}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Tag className="w-3.5 h-3.5 text-[#C59A4A]/60 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Code promo (optionnel)"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl pl-8 pr-3 py-2.5 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
              </div>
            </div>

            <textarea
              rows={2}
              placeholder="Informations complémentaires (allergies, cuisson, instructions...)..."
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              className="w-full bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3.5 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
            />

            <button
              type="submit"
              disabled={cart.length === 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm disabled:opacity-40"
            >
              Valider ma commande ({finalTotal.toLocaleString("fr-FR")} FCFA · +{estimatedPoints} pts)
            </button>
          </form>

          {orders.length > 0 && (
            <div className="pt-3 border-t border-[#4A2C20]/50 space-y-2">
              <p className="text-xs font-semibold text-[#E8D8B8]/70">
                Historique &amp; suivi commandes ({orders.length})
              </p>
              {orders.map((o) => (
                <div
                  key={o.id}
                  onClick={() => setSelectedOrder(o)}
                  className="bg-[#0F0D0A] border border-[#4A2C20]/50 hover:border-[#C59A4A]/50 rounded-xl px-3 py-2.5 space-y-1.5 cursor-pointer transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between text-xs gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-[#E8D8B8] break-words">
                        {o.itemsSummary}
                      </p>
                      <p className="text-[11px] text-[#E8D8B8]/55 mt-0.5">
                        {new Date(o.createdAt).toLocaleString("fr-FR")} ·{" "}
                        <span className="text-[#C59A4A] font-semibold">
                          {o.amountFcfa.toLocaleString("fr-FR")} FCFA
                        </span>{" "}
                        <span className="text-emerald-400">(+{o.pointsEarned} pts)</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#4A2C20]/60 text-[#C59A4A]">
                        {o.status}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOrder(o);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#C59A4A]/15 border border-[#C59A4A]/35 text-[10px] font-semibold text-[#C59A4A] hover:bg-[#C59A4A] hover:text-[#171310] transition-colors"
                      >
                        <Eye className="w-3 h-3" /> Détails
                      </button>
                    </div>
                  </div>
                  {o.supportNotes && o.supportNotes.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-[#4A2C20]/40">
                      {o.supportNotes.map((n) => (
                        <p key={n.id} className="text-[11px] text-[#E8D8B8]/75 break-words">
                          <strong className="text-[#C59A4A]">{n.author} :</strong> {n.text}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── POP-UP DIRECTIVES DE PAIEMENT ORANGE MONEY / MTN MOMO ── */}
      {paymentGuideOpen &&
        (paymentMethod === "Orange Money" || paymentMethod === "MTN Mobile Money") && (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPaymentGuideOpen(false)}
          >
            <InactivityAutoRefresh />
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#1a1614] border border-[#C59A4A]/50 rounded-3xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#C59A4A]">
                  Procédure de paiement · {paymentMethod}
                </h3>
                <button
                  type="button"
                  onClick={() => setPaymentGuideOpen(false)}
                  aria-label="Fermer"
                  className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Montant total à régler */}
              <div className="bg-[#0F0D0A] border border-[#C59A4A]/50 rounded-2xl p-3.5 text-center">
                <p className="text-[11px] uppercase tracking-wider text-[#E8D8B8]/60">
                  Montant total à régler pour la commande
                </p>
                <p className="text-2xl font-bold text-[#C59A4A] mt-0.5">
                  {finalTotal.toLocaleString("fr-FR")} FCFA
                </p>
              </div>

              {/* Visuel officiel du marchand + zoom 1 clic */}
              <div className="relative rounded-2xl overflow-hidden border border-[#4A2C20]/60 bg-[#0F0D0A] group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    paymentMethod === "MTN Mobile Money"
                      ? "/images/payments/mtn-momo.jpg"
                      : "/images/payments/orange-money.jpg"
                  }
                  alt={paymentMethod}
                  onClick={() => setQrZoomed(true)}
                  className="w-full max-h-64 object-contain mx-auto cursor-zoom-in"
                />
                <button
                  type="button"
                  onClick={() => setQrZoomed(true)}
                  className="mt-2 mb-2 mx-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C59A4A]/20 border border-[#C59A4A]/40 text-xs font-semibold text-[#C59A4A] hover:bg-[#C59A4A] hover:text-[#171310] transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Voir le QR Code marchand en grand
                </button>
              </div>

              {/* Étapes pas à pas */}
              <ol className="space-y-2 text-xs text-[#E8D8B8]/85 bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-4 list-decimal list-inside">
                {paymentMethod === "MTN Mobile Money" ? (
                  <>
                    <li>
                      Composez <strong className="text-[#C59A4A]">*126*4*25262507*{finalTotal || "Montant"}#</strong> (ou scannez le QR MoMo Pay) — Marchand : <strong>CHREOL EMPIRE SARL</strong>.
                    </li>
                    <li>
                      Vérifiez le montant exact (<strong className="text-[#C59A4A]">{finalTotal.toLocaleString("fr-FR")} FCFA</strong>) et confirmez avec votre code PIN.
                    </li>
                    <li>
                      Faites une <strong>capture d&apos;écran</strong> du SMS / reçu de confirmation.
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      Composez <strong className="text-[#C59A4A]">#150*47#</strong> avec le code marchand <strong className="text-[#C59A4A]">1052061</strong> (ou scannez le QR via <strong>Max it CM</strong>) — Marchand : <strong>CHREOL EMPIRE SARL</strong>.
                    </li>
                    <li>
                      Entrez le montant exact (<strong className="text-[#C59A4A]">{finalTotal.toLocaleString("fr-FR")} FCFA</strong>) et validez avec votre code secret.
                    </li>
                    <li>
                      Faites une <strong>capture d&apos;écran</strong> du reçu de confirmation.
                    </li>
                  </>
                )}
              </ol>

              <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-700/50 rounded-xl px-3.5 py-2.5">
                ⚠️ <strong>Obligatoire :</strong> la preuve de paiement (capture d&apos;écran) est nécessaire pour valider et soumettre votre commande.
              </p>

              {/* Changer de mode de paiement */}
              <div className="space-y-2">
                <p className="text-[11px] text-[#E8D8B8]/50">Changer de mode de paiement :</p>
                <div className="grid grid-cols-2 gap-2">
                  {(["Orange Money", "MTN Mobile Money", "Espèces en caisse", "IWOPAY"] as PaymentMethod[]).map(
                    (pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => handlePaymentMethodChange(pm)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border ${
                          paymentMethod === pm
                            ? "bg-[#C59A4A] text-[#171310] border-[#C59A4A]"
                            : "bg-[#0F0D0A] text-[#E8D8B8]/70 border-[#4A2C20]/70"
                        }`}
                      >
                        {pm}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPaymentGuideOpen(false)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm"
              >
                J&apos;ai compris — Joindre ma capture
              </button>
            </div>
          </div>
        )}

      {/* ── POP-UP PROCÉDURE IWOPAY (AUTO-RÉSEAU + NUMÉRO CLIENT) ── */}
      {iwopayPopupOpen && paymentMethod === "IWOPAY" && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIwopayPopupOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/50 rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-playfair)] text-xl text-[#C59A4A]">
                Paiement instantané IWOPAY
              </h3>
              <button
                type="button"
                onClick={() => setIwopayPopupOpen(false)}
                aria-label="Fermer"
                className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#0F0D0A] border border-[#C59A4A]/40 rounded-2xl p-3.5 text-center space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-[#E8D8B8]/60">
                Montant total à payer
              </p>
              <p className="text-2xl font-bold text-[#C59A4A]">
                {finalTotal.toLocaleString("fr-FR")} FCFA
              </p>
              <p className="text-xs text-[#E8D8B8]/75">
                Numéro : <strong>+237 {(iwopayPhone || orderPhone) || "—"}</strong> · Réseau :{" "}
                <strong className="text-emerald-400">
                  {iwopayOperator === "om" ? "Orange Money" : "MTN Mobile Money"}
                </strong>
              </p>
            </div>

            <ol className="space-y-1.5 text-xs text-[#E8D8B8]/85 bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 list-decimal list-inside">
              <li>Vérifiez ou saisissez le numéro Mobile Money à débiter (9 chiffres).</li>
              <li>Cliquez sur <strong>Lancer le paiement IWOPAY</strong>.</li>
              <li>Validez la demande Push USSD reçue sur ce téléphone avec le code PIN.</li>
              <li>Fermez cette fenêtre et cliquez sur <strong>Valider ma commande</strong>.</li>
            </ol>

            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <span className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#C59A4A] font-semibold">
                  +237
                </span>
                <input
                  type="tel"
                  maxLength={9}
                  placeholder="Numéro payeur (9 chiffres)"
                  value={iwopayPhone}
                  onChange={(e) => {
                    const d = e.target.value.replace(/\D/g, "").slice(0, 9);
                    setIwopayPhone(d);
                    if (d.length >= 3) setIwopayOperator(detectCameroonOperator(d));
                  }}
                  className="flex-1 bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8] outline-none focus:border-[#C59A4A]"
                />
              </div>
              <select
                value={iwopayOperator}
                onChange={(e) => setIwopayOperator(e.target.value as "om" | "momo")}
                className="bg-[#0F0D0A] border border-[#4A2C20]/70 rounded-xl px-3 py-2 text-xs text-[#E8D8B8]"
              >
                <option value="om">Réseau : Orange Money (OM)</option>
                <option value="momo">Réseau : MTN Mobile Money (MoMo)</option>
              </select>
              <button
                type="button"
                disabled={iwopayLoading || cart.length === 0}
                onClick={() => void handleInitiateIwopay()}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#C59A4A] to-[#B86B32] text-[#171310] font-bold text-sm disabled:opacity-40"
              >
                {iwopayLoading ? "Lancement…" : "Lancer le paiement IWOPAY"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ZOOM PLEIN ÉCRAN QR CODE FIDÉLITÉ VIP ── */}
      {vipQrZoomed && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setVipQrZoomed(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-sm w-full bg-[#171310] border border-[#C59A4A]/60 rounded-3xl p-5 space-y-4 shadow-2xl text-center"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-left min-w-0">
                <p className="text-sm font-bold text-[#C59A4A] flex items-center gap-1.5">
                  <QrCode className="w-4 h-4" /> Carte Fidélité VIP
                </p>
                <p className="text-[11px] text-[#E8D8B8]/70 truncate">
                  {customer.name} · {formatMemberNumber(customer.memberNumber)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVipQrZoomed(false)}
                aria-label="Fermer le QR Code VIP"
                className="p-2 rounded-xl bg-[#0F0D0A] border border-[#4A2C20] text-[#E8D8B8] hover:text-[#C59A4A] transition-colors flex-shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#0F0D0A] border border-[#C59A4A]/35 rounded-2xl p-4 inline-flex items-center justify-center mx-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrlLarge}
                alt="QR Code Fidélité VIP en grand"
                width={260}
                height={260}
                className="rounded-xl w-64 h-64 sm:w-72 sm:h-72 object-contain"
              />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-mono text-[#C59A4A]">{customer.qrCodeToken}</p>
              <p className="text-[11px] text-[#E8D8B8]/60">
                {customer.points} pts disponibles · À présenter en caisse
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── ZOOM PLEIN ÉCRAN QR CODE MARCHAND ── */}
      {qrZoomed && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrZoomed(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full bg-[#171310] border border-[#C59A4A]/60 rounded-3xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#C59A4A]">
                QR Code Marchand · {paymentMethod} ({finalTotal.toLocaleString("fr-FR")} FCFA)
              </span>
              <button
                type="button"
                onClick={() => setQrZoomed(false)}
                aria-label="Fermer le zoom QR"
                className="p-2 rounded-xl bg-[#0F0D0A] border border-[#4A2C20] text-[#E8D8B8] hover:text-[#C59A4A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                paymentMethod === "MTN Mobile Money"
                  ? "/images/payments/mtn-momo.jpg"
                  : "/images/payments/orange-money.jpg"
              }
              alt={`QR Code ${paymentMethod} en grand`}
              className="w-full max-h-[80vh] object-contain rounded-2xl mx-auto"
            />
          </div>
        </div>
      )}

      {/* ── MODAL DÉTAILS COMPLETS DE LA COMMANDE ── */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-[65] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#1a1614] border border-[#C59A4A]/50 rounded-3xl p-4 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-[family-name:var(--font-playfair)] text-lg sm:text-xl text-[#C59A4A]">
                  Détails de la commande
                </h3>
                <p className="text-[11px] text-[#E8D8B8]/50 font-mono break-all mt-0.5">
                  Réf : {selectedOrder.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Fermer les détails"
                className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20]/70 text-[#E8D8B8]/70 hover:text-[#E8D8B8] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#E8D8B8]/50">Statut</p>
                <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#4A2C20]/70 text-[#C59A4A]">
                  {selectedOrder.status}
                </span>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-wider text-[#E8D8B8]/50">Date</p>
                <p className="text-xs text-[#E8D8B8] mt-0.5">
                  {new Date(selectedOrder.createdAt).toLocaleString("fr-FR")}
                </p>
              </div>
            </div>

            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 space-y-2 text-xs">
              <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                Client &amp; livraison
              </p>
              <p className="text-[#E8D8B8]">
                <strong>Nom :</strong>{" "}
                {selectedOrder.customerFirstName || selectedOrder.customerLastName
                  ? `${selectedOrder.customerFirstName ?? ""} ${selectedOrder.customerLastName ?? ""}`.trim()
                  : selectedOrder.customerName}
              </p>
              {selectedOrder.customerPhone && (
                <p className="text-[#E8D8B8]">
                  <strong>Téléphone :</strong> {selectedOrder.customerPhone}
                </p>
              )}
              <p className="text-[#E8D8B8]">
                <strong>Mode :</strong> {selectedOrder.deliveryMode ?? "Sur place"}
              </p>
              {selectedOrder.deliveryAddress && (
                <p className="text-[#E8D8B8] break-words">
                  <strong>Adresse :</strong> {selectedOrder.deliveryAddress}
                </p>
              )}
              {selectedOrder.deliveryLandmark && (
                <p className="text-[#E8D8B8] break-words">
                  <strong>Point de repère :</strong> {selectedOrder.deliveryLandmark}
                </p>
              )}
              {selectedOrder.deliveryRecipientPhone && (
                <p className="text-[#E8D8B8]">
                  <strong>Tél. destinataire :</strong> {selectedOrder.deliveryRecipientPhone}
                </p>
              )}
            </div>

            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 space-y-2 text-xs">
              <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                Articles commandés
              </p>
              {selectedOrder.items && selectedOrder.items.length > 0 ? (
                <div className="space-y-1.5">
                  {selectedOrder.items.map((it) => (
                    <div key={`${it.id}-${it.name}`} className="flex items-start justify-between gap-2">
                      <span className="text-[#E8D8B8] break-words">
                        {it.quantity}× {it.name}
                      </span>
                      <span className="text-[#C59A4A] font-semibold whitespace-nowrap">
                        {(it.price * it.quantity).toLocaleString("fr-FR")} FCFA
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[#E8D8B8] break-words">{selectedOrder.itemsSummary}</p>
              )}
              <div className="pt-2 mt-2 border-t border-[#4A2C20]/50 flex flex-wrap items-center justify-between gap-2 font-bold text-sm">
                <span className="text-[#E8D8B8]">Total</span>
                <span className="text-[#C59A4A]">
                  {selectedOrder.amountFcfa.toLocaleString("fr-FR")} FCFA{" "}
                  <span className="text-emerald-400 text-xs font-semibold">
                    (+{selectedOrder.pointsEarned} pts)
                  </span>
                </span>
              </div>
            </div>

            <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 space-y-2 text-xs">
              <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                Paiement &amp; fidélité
              </p>
              <p className="text-[#E8D8B8]">
                <strong>Méthode :</strong> {selectedOrder.paymentMethod ?? "Espèces en caisse"}
              </p>
              {selectedOrder.iwopayOrderNumber && (
                <p className="text-[#E8D8B8] font-mono break-all">
                  <strong>N° IWOPAY :</strong> {selectedOrder.iwopayOrderNumber}
                </p>
              )}
              {selectedOrder.rewardCodeUsed && (
                <p className="text-emerald-300">
                  <strong>Cadeau utilisé :</strong> {selectedOrder.rewardCodeUsed}
                </p>
              )}
              {selectedOrder.promoCode && (
                <p className="text-emerald-300">
                  <strong>Code promo :</strong> {selectedOrder.promoCode}
                </p>
              )}
              {selectedOrder.pointsCreditedAt ? (
                <p className="text-emerald-400">
                  Points crédités le {new Date(selectedOrder.pointsCreditedAt).toLocaleString("fr-FR")}
                </p>
              ) : (
                <p className="text-[#E8D8B8]/55">
                  Points crédités dès validation du paiement par l&apos;équipe.
                </p>
              )}
              {selectedOrder.paymentProofUrl && (
                <div className="pt-2">
                  <p className="text-[11px] text-[#E8D8B8]/60 mb-1">Capture de paiement :</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedOrder.paymentProofUrl}
                    alt="Preuve de paiement"
                    className="w-full max-h-56 object-contain rounded-xl border border-[#4A2C20]/60 bg-black/40"
                  />
                </div>
              )}
            </div>

            {selectedOrder.extraNotes && (
              <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 text-xs space-y-1">
                <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                  Instructions particulières
                </p>
                <p className="text-[#E8D8B8]/85 break-words">{selectedOrder.extraNotes}</p>
              </div>
            )}

            {selectedOrder.supportNotes && selectedOrder.supportNotes.length > 0 && (
              <div className="bg-[#0F0D0A] border border-[#4A2C20]/60 rounded-2xl p-3.5 text-xs space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider text-[#C59A4A] font-semibold">
                  Messages de l&apos;équipe
                </p>
                {selectedOrder.supportNotes.map((n) => (
                  <div key={n.id} className="border-b border-[#4A2C20]/30 last:border-0 pb-1.5 last:pb-0">
                    <p className="text-[#E8D8B8]/85 break-words">
                      <strong className="text-[#C59A4A]">{n.author} :</strong> {n.text}
                    </p>
                    <p className="text-[10px] text-[#E8D8B8]/40">
                      {new Date(n.createdAt).toLocaleString("fr-FR")}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="w-full py-2.5 rounded-xl bg-[#C59A4A] text-[#171310] text-sm font-bold"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* Pop-up d'erreur avec X + décompte temps réel */}
      <ErrorModal
        message={error}
        retryAfterSeconds={retryAfterSeconds}
        onClose={() => {
          setError(null);
          setRetryAfterSeconds(null);
        }}
      />
    </div>
  );
}
