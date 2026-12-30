const TELEGRAM_API = "https://api.telegram.org";

/** Échappe un texte avant de l'insérer dans un message Telegram en HTML. */
export function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Best-effort : n'importe quelle erreur est loggée mais ne doit jamais casser le flux de réservation. */
export async function sendTelegramMessage(
  text: string,
  parseMode: "HTML" | "Markdown" | "MarkdownV2" | "none" = "HTML",
  overrideChatId?: string
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = overrideChatId?.trim() || process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    const msg = "TELEGRAM_BOT_TOKEN ou TELEGRAM_CHAT_ID manquant";
    console.error(`[telegram] ${msg} — message non envoyé.`);
    return { ok: false, error: msg };
  }

  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  };

  if (parseMode !== "none") {
    payload.parse_mode = parseMode;
  }

  const res = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`[telegram] Échec envoi (${res.status}): ${body}`);
    return { ok: false, error: `Telegram ${res.status}: ${body.slice(0, 160)}` };
  }
  return { ok: true };
}
