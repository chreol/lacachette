import { escapeHtml } from "@/lib/email";

function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://resto.chreolempire.com").replace(/\/$/, "");
}

function getLogoUrl(): string {
  return `${getSiteUrl()}/api/media/logo.webp`;
}

export interface PremiumShellOptions {
  title: string;
  preheader: string;
  eyebrow: string;
  headline: string;
  subtitle?: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

/**
 * Gabarit HTML premium commun à tous les emails de LA CACHETTE
 * (noir ébène #19130f, crème #fffaf2, or vieilli #d9b477, logo officiel).
 */
export function premiumEmailShell(opts: PremiumShellOptions): string {
  const logoUrl = getLogoUrl();
  const year = new Date().getFullYear();
  const ctaBlock =
    opts.ctaLabel && opts.ctaUrl
      ? `<tr>
          <td align="center" style="padding:0 28px 34px;">
            <a href="${escapeHtml(opts.ctaUrl)}"
               style="display:inline-block;background:#a77b43;color:#ffffff;text-decoration:none;padding:15px 28px;border-radius:6px;font-size:12px;font-weight:bold;letter-spacing:1.2px;">
              ${escapeHtml(opts.ctaLabel)}
            </a>
          </td>
        </tr>`
      : "";

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background:#eee9e1;font-family:Arial,Helvetica,sans-serif;color:#30251d;">
  <div style="display:none;font-size:1px;color:#eee9e1;max-height:0;overflow:hidden;">
    ${escapeHtml(opts.preheader)}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eee9e1;">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"
               style="max-width:600px;width:100%;background:#fffaf2;border-radius:12px;overflow:hidden;box-shadow:0 6px 24px rgba(25,19,15,0.12);">
          <!-- HEADER -->
          <tr>
            <td align="center" style="background:#19130f;padding:34px 20px 28px;border-bottom:3px solid #bd9252;">
              <img src="${logoUrl}" width="72" height="72" alt="LA CACHETTE"
                   style="display:block;margin:0 auto 14px;border-radius:50%;border:2px solid #d9b477;background:#19130f;object-fit:cover;">
              <div style="font-size:24px;font-weight:bold;letter-spacing:4px;color:#d9b477;">
                LA CACHETTE
              </div>
              <div style="font-size:9px;letter-spacing:3.5px;color:#e7d4b5;margin-top:6px;">
                RESTAURANT &middot; BAR &middot; LOUNGE
              </div>
              <div style="width:48px;height:1px;background:#bd9252;margin:18px auto;"></div>
              <div style="font-size:10px;letter-spacing:3px;color:#d5b78b;text-transform:uppercase;">
                ${escapeHtml(opts.eyebrow)}
              </div>
              <h1 style="font-family:Georgia,serif;font-weight:normal;font-size:25px;color:#f5e8d1;margin:12px 0 6px;">
                ${escapeHtml(opts.headline)}
              </h1>
              ${
                opts.subtitle
                  ? `<p style="font-size:13px;color:#d4c2a8;margin:0;">${escapeHtml(opts.subtitle)}</p>`
                  : ""
              }
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td style="padding:30px 28px 22px;">
              ${opts.bodyHtml}
            </td>
          </tr>

          ${ctaBlock}

          <!-- FOOTER -->
          <tr>
            <td style="background:#eee5d8;padding:24px 22px;text-align:center;">
              <p style="font-family:Georgia,serif;font-size:17px;color:#4a3424;margin:0 0 8px;">
                La vraie ambiance se cache ici.
              </p>
              <p style="font-size:11px;color:#786959;line-height:1.7;margin:0 0 6px;">
                LA CACHETTE &ndash; Restaurant, Bar &amp; Lounge<br>
                &Eacute;ki&eacute;, Dernier Poteau &ndash; Yaound&eacute; IV, Cameroun
              </p>
              <p style="font-size:11px;color:#786959;margin:0 0 6px;">
                <a href="${getSiteUrl()}" style="color:#8e6636;text-decoration:none;">resto.chreolempire.com</a>
                &nbsp;&middot;&nbsp;
                <a href="https://wa.me/237693547268" style="color:#2e7d32;text-decoration:none;">WhatsApp +237 693 547 268</a>
              </p>
              <div style="border-top:1px solid #d5c7b5;margin-top:14px;padding-top:12px;font-size:10px;color:#998c7c;">
                &copy; ${year} LA CACHETTE &mdash; Une marque de CHREOL EMPIRE SARL.<br>
                Email automatique, merci de ne pas y r&eacute;pondre directement.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/* ── 1. Order / OrderItem : Confirmation de commande ── */
export interface OrderItemLine {
  name: string;
  quantity: number;
  unitPriceFcfa: number;
}

export interface OrderConfirmationEmailData {
  orderId: string;
  customerName: string;
  deliveryMode: string;
  deliveryAddress?: string;
  paymentMethod: string;
  items: OrderItemLine[];
  totalFcfa: number;
  pointsEarned: number;
  extraNotes?: string;
}

function renderOrderItemsTable(items: OrderItemLine[], totalFcfa: number): string {
  const rows = items
    .map(
      (it) => `<tr>
        <td style="padding:9px 8px;border-bottom:1px solid #e6dac8;font-size:13px;color:#30251d;">
          ${it.quantity}&times; ${escapeHtml(it.name)}
        </td>
        <td align="right" style="padding:9px 8px;border-bottom:1px solid #e6dac8;font-size:13px;color:#62564b;white-space:nowrap;">
          ${(it.unitPriceFcfa * it.quantity).toLocaleString("fr-FR")} FCFA
        </td>
      </tr>`,
    )
    .join("");

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                 style="background:#fff;border:1px solid #dfd1bc;border-radius:8px;overflow:hidden;margin:16px 0;">
    <tr>
      <th align="left" style="background:#f5ede0;padding:9px 8px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#7a5c32;">Article</th>
      <th align="right" style="background:#f5ede0;padding:9px 8px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#7a5c32;">Sous-total</th>
    </tr>
    ${rows}
    <tr>
      <td style="padding:12px 8px;font-size:14px;font-weight:bold;color:#19130f;">TOTAL</td>
      <td align="right" style="padding:12px 8px;font-size:15px;font-weight:bold;color:#a77b43;white-space:nowrap;">
        ${totalFcfa.toLocaleString("fr-FR")} FCFA
      </td>
    </tr>
  </table>`;
}

export function orderConfirmationEmail(data: OrderConfirmationEmailData): string {
  const bodyHtml = `
    <p style="font-size:15px;line-height:1.7;margin:0 0 10px;">
      Bonjour <strong>${escapeHtml(data.customerName)}</strong>,
    </p>
    <p style="font-size:14px;line-height:1.8;color:#62564b;margin:0 0 12px;">
      Nous avons bien re&ccedil;u votre commande <strong>#${escapeHtml(data.orderId.slice(0, 8))}</strong>.
      Notre brigade se pr&eacute;pare &agrave; la traiter avec le plus grand soin.
    </p>
    ${renderOrderItemsTable(data.items, data.totalFcfa)}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
           style="background:#1b1511;border:1px solid #b68b4e;border-radius:10px;padding:14px 16px;color:#f2dfbd;font-size:12px;line-height:1.7;">
      <tr><td>
        <div><strong>Mode :</strong> ${escapeHtml(data.deliveryMode)}${data.deliveryAddress ? ` &mdash; ${escapeHtml(data.deliveryAddress)}` : ""}</div>
        <div><strong>Paiement :</strong> ${escapeHtml(data.paymentMethod)}</div>
        <div><strong>Points fid&eacute;lit&eacute; estim&eacute;s :</strong> <span style="color:#7ae0a0;">+${data.pointsEarned} pts</span> (cr&eacute;dit&eacute;s d&egrave;s validation)</div>
        ${data.extraNotes ? `<div><strong>Instructions :</strong> ${escapeHtml(data.extraNotes)}</div>` : ""}
      </td></tr>
    </table>
  `;

  return premiumEmailShell({
    title: `Confirmation commande #${data.orderId.slice(0, 8)} — LA CACHETTE`,
    preheader: `Votre commande de ${data.totalFcfa.toLocaleString("fr-FR")} FCFA est bien enregistrée.`,
    eyebrow: "CONFIRMATION DE COMMANDE",
    headline: "Merci pour votre commande.",
    subtitle: `Référence #${data.orderId.slice(0, 8)}`,
    bodyHtml,
    ctaLabel: "SUIVRE MA COMMANDE",
    ctaUrl: `${getSiteUrl()}/client`,
  });
}

/* ── 2. Facture / Reçu officiel ── */
export interface InvoiceEmailData {
  invoiceNumber: string;
  issuedAtLabel: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  paymentMethod: string;
  paymentReference?: string;
  items: OrderItemLine[];
  transportFeeFcfa?: number;
  discountFcfa?: number;
  totalFcfa: number;
  pointsEarned?: number;
}

export function invoiceEmail(data: InvoiceEmailData): string {
  const extraLines = [
    data.transportFeeFcfa
      ? `<div><strong>Frais de transport :</strong> ${data.transportFeeFcfa.toLocaleString("fr-FR")} FCFA</div>`
      : "",
    data.discountFcfa
      ? `<div><strong>Remise / Cadeau :</strong> -${data.discountFcfa.toLocaleString("fr-FR")} FCFA</div>`
      : "",
    data.paymentReference
      ? `<div><strong>R&eacute;f. transaction :</strong> <code>${escapeHtml(data.paymentReference)}</code></div>`
      : "",
    typeof data.pointsEarned === "number" && data.pointsEarned > 0
      ? `<div><strong>Points fid&eacute;lit&eacute; cr&eacute;dit&eacute;s :</strong> <span style="color:#2e7d32;">+${data.pointsEarned} pts</span></div>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  const bodyHtml = `
    <p style="font-size:14px;line-height:1.7;color:#62564b;margin:0 0 14px;">
      Bonjour <strong>${escapeHtml(data.customerName)}</strong>, veuillez trouver ci-dessous votre re&ccedil;u acquitt&eacute;.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
           style="font-size:12px;color:#5a4d41;margin-bottom:10px;">
      <tr>
        <td><strong>Facture N&deg; :</strong> ${escapeHtml(data.invoiceNumber)}</td>
        <td align="right"><strong>Date :</strong> ${escapeHtml(data.issuedAtLabel)}</td>
      </tr>
      <tr>
        <td><strong>Client :</strong> ${escapeHtml(data.customerName)}</td>
        <td align="right">${data.customerPhone ? escapeHtml(data.customerPhone) : ""}</td>
      </tr>
    </table>
    ${renderOrderItemsTable(data.items, data.totalFcfa)}
    <div style="background:#f5ede0;border-left:3px solid #a77b43;border-radius:6px;padding:12px 14px;font-size:12px;line-height:1.7;color:#4a3424;">
      <div><strong>M&eacute;thode de paiement :</strong> ${escapeHtml(data.paymentMethod)}</div>
      ${extraLines}
    </div>
  `;

  return premiumEmailShell({
    title: `Facture ${data.invoiceNumber} — LA CACHETTE`,
    preheader: `Reçu acquitté N° ${data.invoiceNumber} — ${data.totalFcfa.toLocaleString("fr-FR")} FCFA.`,
    eyebrow: "FACTURE & REÇU OFFICIEL",
    headline: "Paiement confirmé.",
    subtitle: `Facture N° ${data.invoiceNumber}`,
    bodyHtml,
    ctaLabel: "VOIR MON HISTORIQUE",
    ctaUrl: `${getSiteUrl()}/client`,
  });
}

/* ── 3. Campagne Marketing / Événement / Offre Spéciale ── */
export interface CampaignEmailData {
  recipientName?: string;
  eyebrow?: string;
  headline: string;
  subtitle?: string;
  messageHtml: string;
  offerBadge?: string;
  promoCode?: string;
  ctaLabel: string;
  ctaUrl: string;
}

export function campaignEmail(data: CampaignEmailData): string {
  const promoBox = data.promoCode
    ? `<div style="margin:20px 0;background:#1b1511;border:1px dashed #d9b477;border-radius:10px;padding:16px;text-align:center;">
         <div style="font-size:10px;letter-spacing:2px;color:#d5b78b;text-transform:uppercase;">Code privil&egrave;ge</div>
         <div style="font-size:22px;font-weight:bold;letter-spacing:3px;color:#f5e8d1;margin-top:6px;">
           ${escapeHtml(data.promoCode)}
         </div>
       </div>`
    : "";

  const badge = data.offerBadge
    ? `<div style="text-align:center;margin:0 0 16px;">
         <span style="display:inline-block;background:#a77b43;color:#fff;font-size:11px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;padding:6px 14px;border-radius:999px;">
           ${escapeHtml(data.offerBadge)}
         </span>
       </div>`
    : "";

  const bodyHtml = `
    ${badge}
    <p style="font-size:15px;line-height:1.7;margin:0 0 12px;">
      Bonjour${data.recipientName ? ` <strong>${escapeHtml(data.recipientName)}</strong>` : ""},
    </p>
    <div style="font-size:14px;line-height:1.85;color:#5a4d41;">
      ${data.messageHtml}
    </div>
    ${promoBox}
  `;

  return premiumEmailShell({
    title: `${data.headline} — LA CACHETTE`,
    preheader: data.subtitle ?? data.headline,
    eyebrow: data.eyebrow ?? "INVITATION PRIVILÈGE",
    headline: data.headline,
    subtitle: data.subtitle,
    bodyHtml,
    ctaLabel: data.ctaLabel,
    ctaUrl: data.ctaUrl,
  });
}

/* ── 4. LoyaltyMember : Montée de statut VIP ── */
export interface LoyaltyMemberTierUpgradeData {
  memberName: string;
  memberNumber: string;
  newTierName: string;
  totalPoints: number;
  benefits: string[];
}

export function loyaltyMemberTierUpgradeEmail(data: LoyaltyMemberTierUpgradeData): string {
  const listHtml = data.benefits
    .map((b) => `<li style="margin:6px 0;">${escapeHtml(b)}</li>`)
    .join("");

  const bodyHtml = `
    <p style="font-size:15px;line-height:1.7;margin:0 0 10px;">
      F&eacute;licitations <strong>${escapeHtml(data.memberName)}</strong> (#${escapeHtml(data.memberNumber)}),
    </p>
    <p style="font-size:14px;line-height:1.8;color:#62564b;margin:0 0 16px;">
      Gr&acirc;ce &agrave; votre fid&eacute;lit&eacute;, vous venez d&rsquo;atteindre un nouveau rang au sein de notre cercle priv&eacute; :
    </p>
    <div style="background:#1b1511;border:1px solid #d9b477;border-radius:12px;padding:22px;text-align:center;color:#f5e8d1;margin-bottom:18px;">
      <div style="font-size:10px;letter-spacing:2.5px;color:#d5b78b;text-transform:uppercase;">Nouveau statut</div>
      <div style="font-family:Georgia,serif;font-size:26px;color:#d9b477;margin:8px 0;">${escapeHtml(data.newTierName)}</div>
      <div style="font-size:13px;color:#e7d4b5;">Solde actuel : <strong>${data.totalPoints.toLocaleString("fr-FR")} pts</strong></div>
    </div>
    <ul style="font-size:13px;line-height:1.7;color:#4a3424;padding-left:18px;margin:0;">
      ${listHtml}
    </ul>
  `;

  return premiumEmailShell({
    title: `Nouveau statut ${data.newTierName} — LA CACHETTE`,
    preheader: `Bravo ! Vous êtes désormais ${data.newTierName} avec ${data.totalPoints} points.`,
    eyebrow: "LOYALTY MEMBER · PRIVILÈGE",
    headline: `Bienvenue au rang ${data.newTierName}.`,
    bodyHtml,
    ctaLabel: "DÉCOUVRIR MES AVANTAGES",
    ctaUrl: `${getSiteUrl()}/client`,
  });
}

/* ── 5. LoyaltyTransaction : Mouvement de points ── */
export interface LoyaltyTransactionEmailData {
  memberName: string;
  deltaPoints: number;
  reason: string;
  newBalance: number;
  transactionRef: string;
  dateLabel: string;
}

export function loyaltyTransactionEmail(data: LoyaltyTransactionEmailData): string {
  const isCredit = data.deltaPoints >= 0;
  const sign = isCredit ? "+" : "";
  const color = isCredit ? "#2e7d32" : "#b84a32";

  const bodyHtml = `
    <p style="font-size:15px;line-height:1.7;margin:0 0 12px;">
      Bonjour <strong>${escapeHtml(data.memberName)}</strong>,
    </p>
    <p style="font-size:14px;line-height:1.8;color:#62564b;margin:0 0 16px;">
      Un mouvement vient d&rsquo;&ecirc;tre enregistr&eacute; sur votre compte fid&eacute;lit&eacute; :
    </p>
    <div style="background:#fff;border:1px solid #dfd1bc;border-radius:10px;padding:18px;text-align:center;margin-bottom:16px;">
      <div style="font-size:28px;font-weight:bold;color:${color};">
        ${sign}${data.deltaPoints.toLocaleString("fr-FR")} pts
      </div>
      <div style="font-size:13px;color:#5a4d41;margin-top:6px;">${escapeHtml(data.reason)}</div>
      <div style="border-top:1px solid #e6dac8;margin:14px 0 10px;"></div>
      <div style="font-size:13px;color:#19130f;">
        Nouveau solde disponible : <strong style="color:#a77b43;">${data.newBalance.toLocaleString("fr-FR")} pts</strong>
      </div>
    </div>
    <p style="font-size:11px;color:#85776a;margin:0;">
      R&eacute;f. transaction : <code>${escapeHtml(data.transactionRef)}</code> &middot; ${escapeHtml(data.dateLabel)}
    </p>
  `;

  return premiumEmailShell({
    title: `${sign}${data.deltaPoints} pts fidélité — LA CACHETTE`,
    preheader: `${sign}${data.deltaPoints} pts (${data.reason}). Nouveau solde : ${data.newBalance} pts.`,
    eyebrow: "LOYALTY TRANSACTION",
    headline: isCredit ? "Vos points ont été crédités." : "Mise à jour de vos points.",
    bodyHtml,
    ctaLabel: "VOIR MON SOLDE",
    ctaUrl: `${getSiteUrl()}/client`,
  });
}

/* ── 6. Reward / MemberReward : Cadeau débloqué ── */
export interface RewardUnlockedEmailData {
  memberName: string;
  rewardLabel: string;
  rewardCode: string;
  expiresAtLabel?: string;
}

export function rewardUnlockedEmail(data: RewardUnlockedEmailData): string {
  const bodyHtml = `
    <p style="font-size:15px;line-height:1.7;margin:0 0 12px;">
      Bonjour <strong>${escapeHtml(data.memberName)}</strong>,
    </p>
    <p style="font-size:14px;line-height:1.8;color:#62564b;margin:0 0 16px;">
      Votre r&eacute;compense <strong>${escapeHtml(data.rewardLabel)}</strong> est pr&ecirc;te &agrave; &ecirc;tre utilis&eacute;e lors de votre prochaine commande ou visite !
    </p>
    <div style="background:#1b1511;border:1px solid #d9b477;border-radius:12px;padding:22px;text-align:center;color:#f5e8d1;margin-bottom:16px;">
      <div style="font-size:10px;letter-spacing:2.5px;color:#d5b78b;text-transform:uppercase;">Votre code cadeau unique</div>
      <div style="font-size:24px;font-weight:bold;letter-spacing:3px;color:#d9b477;margin:10px 0;">
        ${escapeHtml(data.rewardCode)}
      </div>
      ${
        data.expiresAtLabel
          ? `<div style="font-size:11px;color:#c5b49b;">Valable jusqu'au ${escapeHtml(data.expiresAtLabel)}</div>`
          : `<div style="font-size:11px;color:#c5b49b;">Pr&eacute;sentez ce code en salle ou lors de votre commande en ligne.</div>`
      }
    </div>
  `;

  return premiumEmailShell({
    title: `Votre cadeau est prêt : ${data.rewardLabel} — LA CACHETTE`,
    preheader: `Utilisez le code ${data.rewardCode} pour profiter de : ${data.rewardLabel}.`,
    eyebrow: "MEMBER REWARD · CADEAU",
    headline: "Votre privilège est débloqué.",
    bodyHtml,
    ctaLabel: "UTILISER MA RÉCOMPENSE",
    ctaUrl: `${getSiteUrl()}/client`,
  });
}

/* ── 7. Notification / OutboxEvent : Alerte système & gérant ── */
export interface NotificationOutboxEmailData {
  level: "INFO" | "ACTION" | "URGENT";
  eventType: string;
  summary: string;
  details: { label: string; value: string }[];
  actionLabel?: string;
  actionUrl?: string;
}

export function notificationOutboxEmail(data: NotificationOutboxEmailData): string {
  const levelColors: Record<NotificationOutboxEmailData["level"], string> = {
    INFO: "#2b6cb0",
    ACTION: "#a77b43",
    URGENT: "#c53030",
  };
  const badgeColor = levelColors[data.level];
  const rows = data.details
    .map(
      (d) => `<tr>
        <td style="padding:7px 10px;border-bottom:1px solid #e6dac8;font-size:12px;color:#7a5c32;font-weight:bold;width:36%;">
          ${escapeHtml(d.label)}
        </td>
        <td style="padding:7px 10px;border-bottom:1px solid #e6dac8;font-size:12px;color:#30251d;word-break:break-word;">
          ${escapeHtml(d.value)}
        </td>
      </tr>`,
    )
    .join("");

  const bodyHtml = `
    <div style="margin-bottom:14px;">
      <span style="display:inline-block;background:${badgeColor};color:#fff;font-size:10px;font-weight:bold;letter-spacing:1.5px;padding:4px 10px;border-radius:999px;">
        ${data.level} &middot; ${escapeHtml(data.eventType)}
      </span>
    </div>
    <p style="font-size:14px;line-height:1.7;color:#30251d;margin:0 0 14px;">
      ${escapeHtml(data.summary)}
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
           style="background:#fff;border:1px solid #dfd1bc;border-radius:8px;overflow:hidden;">
      ${rows}
    </table>
  `;

  return premiumEmailShell({
    title: `[${data.level}] ${data.eventType} — LA CACHETTE`,
    preheader: data.summary,
    eyebrow: "NOTIFICATION · OUTBOX EVENT",
    headline: data.eventType,
    bodyHtml,
    ctaLabel: data.actionLabel ?? "OUVRIR LE PANNEAU ADMIN",
    ctaUrl: data.actionUrl ?? `${getSiteUrl()}/admin`,
  });
}

/* ── 8. Sécurité : Code OTP & Mot de passe temporaire ── */
export function securityOtpEmail(params: { recipientName: string; code: string; expiresMinutes?: number }): string {
  const mins = params.expiresMinutes ?? 10;
  const bodyHtml = `
    <p style="font-size:15px;line-height:1.7;margin:0 0 12px;">
      Bonjour <strong>${escapeHtml(params.recipientName)}</strong>,
    </p>
    <p style="font-size:14px;line-height:1.8;color:#62564b;margin:0 0 16px;">
      Voici votre code de v&eacute;rification unique pour confirmer votre action :
    </p>
    <div style="background:#1b1511;border:1px solid #d9b477;border-radius:12px;padding:22px;text-align:center;margin-bottom:16px;">
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#d9b477;font-family:monospace;">
        ${escapeHtml(params.code)}
      </div>
      <div style="font-size:11px;color:#c5b49b;margin-top:8px;">
        Expire dans ${mins} minutes &middot; Ne partagez jamais ce code.
      </div>
    </div>
  `;

  return premiumEmailShell({
    title: `Votre code de vérification : ${params.code} — LA CACHETTE`,
    preheader: `Code de sécurité : ${params.code} (valable ${mins} min).`,
    eyebrow: "SÉCURITÉ & AUTHENTIFICATION",
    headline: "Vérification de votre accès.",
    bodyHtml,
  });
}

export function temporaryPasswordEmail(params: {
  recipientName: string;
  email: string;
  tempPassword: string;
  loginUrl: string;
}): string {
  const bodyHtml = `
    <p style="font-size:15px;line-height:1.7;margin:0 0 12px;">
      Bonjour <strong>${escapeHtml(params.recipientName)}</strong>,
    </p>
    <p style="font-size:14px;line-height:1.8;color:#62564b;margin:0 0 16px;">
      Un mot de passe temporaire vient d&rsquo;&ecirc;tre g&eacute;n&eacute;r&eacute; pour votre compte <strong>${escapeHtml(params.email)}</strong> :
    </p>
    <div style="background:#1b1511;border:1px solid #d9b477;border-radius:12px;padding:20px;text-align:center;margin-bottom:16px;">
      <div style="font-size:24px;font-weight:bold;letter-spacing:3px;color:#d9b477;font-family:monospace;">
        ${escapeHtml(params.tempPassword)}
      </div>
      <div style="font-size:11px;color:#c5b49b;margin-top:8px;">
        Modifiez-le d&egrave;s votre premi&egrave;re connexion dans votre profil.
      </div>
    </div>
  `;

  return premiumEmailShell({
    title: "Votre mot de passe temporaire — LA CACHETTE",
    preheader: "Un nouveau mot de passe temporaire a été généré pour votre compte.",
    eyebrow: "ACCÈS & RÉCUPÉRATION",
    headline: "Nouveau mot de passe temporaire.",
    bodyHtml,
    ctaLabel: "ME CONNECTER",
    ctaUrl: params.loginUrl,
  });
}
