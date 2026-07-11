import "server-only";

export interface EmailMessage {
  to: string;
  subject: string;
  htmlBody: string;
  textBody: string;
}

export interface SendOutcome {
  ok: boolean;
  error?: string;
}

/** True when Postmark is configured (token present and not a placeholder). */
export function isEmailConfigured(): boolean {
  const token = process.env.POSTMARK_SERVER_TOKEN;
  return !!token && token !== "..." && !token.includes("<");
}

/**
 * Send one transactional email via the Postmark API. Uses fetch (no SDK). Never
 * throws — returns an outcome the caller logs to notifications_log.
 */
export async function sendEmail(msg: EmailMessage): Promise<SendOutcome> {
  if (!isEmailConfigured()) {
    return { ok: false, error: "Postmark not configured" };
  }
  const from = process.env.POSTMARK_FROM_EMAIL;
  if (!from) return { ok: false, error: "POSTMARK_FROM_EMAIL not set" };

  try {
    const res = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Postmark-Server-Token": process.env.POSTMARK_SERVER_TOKEN!,
      },
      body: JSON.stringify({
        From: from,
        To: msg.to,
        Subject: msg.subject,
        HtmlBody: msg.htmlBody,
        TextBody: msg.textBody,
        MessageStream: "outbound",
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `Postmark ${res.status}: ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
