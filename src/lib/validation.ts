import { z } from "zod";
import { addDaysYmd, isClosedDate, ymdInYaounde } from "@/lib/opening-hours";

export const spaceChoiceValues = ["terrasse", "salle", "vip", "privatisation-vip"] as const;

const RESERVATION_NAME_PATTERN = /^[\p{L}][\p{L}\p{M}'’.\- ]{1,99}$/u;
const BLOCKED_EMAIL_DOMAINS = new Set(["example.com", "example.org", "test.com"]);

export function isPlausiblePhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return !/(\d)\1{6,}/.test(digits);
}

export const reservationInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nom trop court")
    .max(100)
    .regex(RESERVATION_NAME_PATTERN, "Nom invalide"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s]{8,20}$/, "Numéro de téléphone invalide")
    .refine(isPlausiblePhone, "Numéro de téléphone invalide"),
  email: z
    .union([z.literal(""), z.string().trim().email("Email invalide")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  date: z.string().trim().min(1, "Date requise"),
  time: z.string().trim().min(1, "Heure requise"),
  guests: z.coerce.number().int().min(1).max(50),
  space: z.enum(spaceChoiceValues),
  message: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .refine((value) => !value || !/[<>]/.test(value), "Message invalide"),
  remindEmail2h: z.boolean().optional(),
  conditionsAccepted: z.boolean().optional(),
  depositPaymentMethod: z.string().trim().max(60).optional(),
  depositProofUrl: z.string().max(1_500_000).optional(),
  iwopayOrderNumber: z.string().trim().max(80).optional(),
}).superRefine((data, ctx) => {
  if (/^(qa|test)\b/i.test(data.name)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Nom invalide",
      path: ["name"],
    });
  }

  if (data.email) {
    const domain = data.email.split("@")[1]?.toLowerCase() ?? "";
    if (BLOCKED_EMAIL_DOMAINS.has(domain)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Email invalide",
        path: ["email"],
      });
    }
  }

  // Validate that the date is not in the past
  const today = ymdInYaounde();
  if (data.date < today) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "La date ne peut pas être dans le passé",
      path: ["date"],
    });
  }
  if (data.date > addDaysYmd(today, 90)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Les réservations sont ouvertes jusqu'à 90 jours",
      path: ["date"],
    });
  }

  // Validate that the time matches HH:MM format
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(data.time)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Format d'heure invalide (HH:MM attendu)",
      path: ["time"],
    });
  }

  if (isClosedDate(data.date)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Le restaurant est fermé ce jour-là",
      path: ["date"],
    });
  }
});

export type ReservationInput = z.infer<typeof reservationInputSchema>;

export const reservationStatusValues = [
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
  "RESCHEDULED",
  "OTHER",
] as const;

export const updateReservationSchema = z.object({
  status: z.enum(reservationStatusValues),
  statusNote: z.string().trim().max(500).optional(),
  date: z.string().trim().optional(),
  time: z.string().trim().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const createStaffSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8, "Mot de passe : 8 caractères minimum"),
  name: z.string().trim().min(2).max(100),
  role: z.enum(["ADMIN", "STAFF"]).default("STAFF"),
});

export const menuCategoryValues = [
  "grillades",
  "specialites",
  "cocktails",
  "boissons",
] as const;

export const menuBadgeValues = [
  "Incontournable",
  "Nouveau",
  "Chef",
  "Signature",
] as const;

export const menuDishSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(8).max(500),
  price: z.coerce.number().int().min(0).max(1_000_000),
  category: z.enum(menuCategoryValues),
  badge: z.union([z.enum(menuBadgeValues), z.literal(""), z.null()]).optional(),
  spices: z.string().trim().max(200).optional(),
  isVegetarian: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  image: z.string().trim().max(300).optional(),
});

export const liveEventSchema = z.object({
  title: z.string().trim().min(2).max(120),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().trim().min(1).max(20),
  artist: z.string().trim().min(2).max(120),
  genre: z.string().trim().min(2).max(80),
  description: z.string().trim().min(8).max(500),
  image: z.string().trim().max(300).optional(),
  isPublished: z.boolean().optional(),
});
