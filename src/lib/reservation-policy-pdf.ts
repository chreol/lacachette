import {
  RESERVATION_POLICY_RULES,
  RESERVATION_POLICY_VERSION,
  computeEndTime,
} from "@/lib/reservation-policy";

function sanitizePdfText(input: string): string {
  // Remplace les caractères Unicode courants par des équivalents WinAnsi sûrs pour PDF Helvetica
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/·/g, " - ")
    .replace(/→/g, "->")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length <= maxChars) {
      current = (current + " " + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface PolicyPdfInput {
  reservationId: string;
  name: string;
  phone: string;
  email?: string;
  date: string;
  time: string;
  guests: number;
  spaceLabel: string;
  depositAmountFcfa: number;
  depositPaymentMethod?: string;
  conditionsAcceptedAt?: string;
}

/**
 * Génère un PDF 1.4 valide (Buffer) sans dépendance native, compatible Vercel Serverless.
 */
export function generateReservationPolicyPdfBase64(input: PolicyPdfInput): string {
  const endTime = computeEndTime(input.time);
  const cmds: string[] = [];

  // Fond crème léger
  cmds.push("0.98 0.96 0.92 rg");
  cmds.push("0 0 595 842 re f");

  // Bandeau d'en-tête noir ébène
  cmds.push("0.098 0.075 0.059 rg");
  cmds.push("0 742 595 100 re f");

  // Liseré or
  cmds.push("0.773 0.604 0.290 rg");
  cmds.push("0 738 595 4 re f");

  // Titre
  cmds.push("BT /F2 24 Tf 0.85 0.71 0.47 rg 1 0 0 1 42 798 Tm (LA CACHETTE) Tj ET");
  cmds.push("BT /F1 9 Tf 0.91 0.83 0.71 rg 1 0 0 1 42 778 Tm (RESTAURANT - BAR - LOUNGE  |  EKIE, DERNIER POTEAU, YAOUNDE IV) Tj ET");
  cmds.push("BT /F2 11 Tf 0.96 0.91 0.82 rg 1 0 0 1 42 757 Tm (CHARTE DE RESERVATION & POLITIQUE D'ACOMPTE VIP) Tj ET");

  // Encadré récapitulatif client
  cmds.push("1 1 1 rg");
  cmds.push("36 588 523 130 re f");
  cmds.push("0.773 0.604 0.290 RG 1 w");
  cmds.push("36 588 523 130 re S");

  cmds.push("BT /F2 12 Tf 0.29 0.17 0.12 rg 1 0 0 1 50 698 Tm (RECAPITULATIF DE VOTRE RESERVATION) Tj ET");
  cmds.push(`BT /F1 10 Tf 0.19 0.14 0.11 rg 1 0 0 1 50 676 Tm (${sanitizePdfText(`Reference : ${input.reservationId}`)}) Tj ET`);
  cmds.push(`BT /F1 10 Tf 0.19 0.14 0.11 rg 1 0 0 1 50 660 Tm (${sanitizePdfText(`Client : ${input.name}  |  Tel : ${input.phone}`)}) Tj ET`);
  cmds.push(`BT /F1 10 Tf 0.19 0.14 0.11 rg 1 0 0 1 50 644 Tm (${sanitizePdfText(`Date : ${input.date}  |  Horaire : ${input.time}${endTime ? ` - ${endTime}` : ""} (4h incluse)`)}) Tj ET`);
  cmds.push(`BT /F1 10 Tf 0.19 0.14 0.11 rg 1 0 0 1 50 628 Tm (${sanitizePdfText(`Espace : ${input.spaceLabel}  |  Convives : ${input.guests} personne(s)`)}) Tj ET`);
  cmds.push(
    `BT /F2 11 Tf 0.60 0.31 0.12 rg 1 0 0 1 50 606 Tm (${sanitizePdfText(
      `Acompte requis : ${input.depositAmountFcfa.toLocaleString("fr-FR")} FCFA${
        input.depositPaymentMethod ? ` (${input.depositPaymentMethod})` : ""
      }`,
    )}) Tj ET`,
  );

  // Règles
  let y = 556;
  cmds.push("BT /F2 12 Tf 0.29 0.17 0.12 rg 1 0 0 1 42 562 Tm (CONDITIONS & REGLES A RESPECTER) Tj ET");
  cmds.push("0.773 0.604 0.290 RG 0.8 w 42 556 m 553 556 l S");
  y -= 18;

  for (const rule of RESERVATION_POLICY_RULES) {
    cmds.push(`BT /F2 10 Tf 0.098 0.075 0.059 rg 1 0 0 1 42 ${y} Tm (${sanitizePdfText(`- ${rule.title}`)}) Tj ET`);
    y -= 13;
    const wrapped = wrapText(rule.detail, 94);
    for (const line of wrapped) {
      cmds.push(`BT /F1 9.5 Tf 0.30 0.24 0.19 rg 1 0 0 1 52 ${y} Tm (${sanitizePdfText(line)}) Tj ET`);
      y -= 12;
    }
    y -= 7;
  }

  // Bloc acceptation horodatée
  const acceptY = Math.max(92, y - 10);
  cmds.push("0.94 0.90 0.84 rg");
  cmds.push(`36 ${acceptY} 523 48 re f`);
  cmds.push("0.65 0.48 0.26 RG 0.8 w");
  cmds.push(`36 ${acceptY} 523 48 re S`);
  const acceptedLabel = input.conditionsAcceptedAt
    ? new Date(input.conditionsAcceptedAt).toLocaleString("fr-FR")
    : new Date().toLocaleString("fr-FR");
  cmds.push(
    `BT /F2 9.5 Tf 0.29 0.17 0.12 rg 1 0 0 1 48 ${acceptY + 28} Tm (${sanitizePdfText(
      `Conditions acceptees par le client le : ${acceptedLabel}`,
    )}) Tj ET`,
  );
  cmds.push(
    `BT /F1 8.5 Tf 0.35 0.29 0.23 rg 1 0 0 1 48 ${acceptY + 13} Tm (${sanitizePdfText(
      `Version de la charte : ${RESERVATION_POLICY_VERSION}  |  Contact / WhatsApp : +237 693 547 268`,
    )}) Tj ET`,
  );

  // Pied de page
  cmds.push("0.098 0.075 0.059 rg");
  cmds.push("0 0 595 44 re f");
  cmds.push(
    `BT /F1 8.5 Tf 0.85 0.71 0.47 rg 1 0 0 1 42 20 Tm (${sanitizePdfText(
      `LA CACHETTE - Une marque de CHREOL EMPIRE SARL  |  https://resto.chreolempire.com`,
    )}) Tj ET`,
  );

  const stream = cmds.join("\n");
  const streamBytes = Buffer.byteLength(stream, "latin1");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamBytes} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return Buffer.from(pdf, "latin1").toString("base64");
}
