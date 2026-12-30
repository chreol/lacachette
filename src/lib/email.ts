const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

export interface EmailAttachment {
  name: string;
  /** Contenu encodé en Base64 */
  content: string;
}

export interface SendEmailInput {
  to: { email: string; name?: string }[];
  subject: string;
  html: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

/** Escape des valeurs utilisateur avant insertion dans un email HTML (anti-injection). */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function ensureLogoInEmailHtml(html: string): string {
  if (/logo\.webp/i.test(html)) return html;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://resto.chreolempire.com").replace(/\/$/, "");
  const logoUrl = `${siteUrl}/api/media/logo.webp`;
  const banner = `<div style="text-align:center;background:#130f0d;padding:18px 16px;border-bottom:2px solid #C59A4A;border-radius:10px 10px 0 0;margin:0 auto 16px;max-width:600px;"><img src="${logoUrl}" width="64" height="64" alt="LA CACHETTE" style="display:block;margin:0 auto 6px;border-radius:50%;border:2px solid #C59A4A;background:#171310;object-fit:cover;"><div style="font-family:Georgia,serif;color:#C59A4A;font-size:16px;letter-spacing:3px;font-weight:bold;">LA CACHETTE</div></div>`;

  if (/<body[^>]*>/i.test(html)) {
    return html.replace(/(<body[^>]*>)/i, `$1${banner}`);
  }
  return `${banner}${html}`;
}

export async function sendEmail(input: SendEmailInput): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.EMAIL_FROM_ADDRESS;
  const fromName = process.env.EMAIL_FROM_NAME ?? "La Cachette";

  if (!apiKey || !fromEmail) {
    const msg = "BREVO_API_KEY ou EMAIL_FROM_ADDRESS manquant";
    console.error(`[email] ${msg} — email non envoyé.`);
    return { ok: false, error: msg };
  }

  const finalHtml = ensureLogoInEmailHtml(input.html);

  const res = await fetch(BREVO_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      sender: { name: fromName, email: fromEmail },
      to: input.to,
      subject: input.subject,
      htmlContent: finalHtml,
      ...(input.replyTo ? { replyTo: { email: input.replyTo } } : {}),
      ...(input.attachments?.length ? { attachment: input.attachments } : {}),
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`[email] Échec envoi Brevo (${res.status}): ${body}`);
    return { ok: false, error: `Brevo ${res.status}: ${body.slice(0, 160)}` };
  }
  return { ok: true };
}
