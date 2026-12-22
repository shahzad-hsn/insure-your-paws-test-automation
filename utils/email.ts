import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';

export interface GmailImapConfig {
  user: string;
  appPassword: string;
}

export interface PasswordResetEmailResult {
  resetUrl: string;
  subject: string;
  from: string;
  receivedAt: string;
}

export interface WaitForResetEmailOptions {
  recipientEmail: string;
  since: Date;
  subjectIncludes?: string;
  timeoutMs?: number;
  pollIntervalMs?: number;
  imapConfig?: GmailImapConfig;
}

const DEFAULT_RESET_SUBJECT = 'Reset your Insure Your Paws password';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&#38;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#x2F;/gi, '/');
}

/** Reads Gmail IMAP credentials from `.env` (strips spaces from 16-char Google App Passwords). */
export function getGmailImapConfig(): GmailImapConfig {
  const user = process.env.GMAIL_USER?.trim();
  const rawPassword = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!user || !rawPassword) {
    throw new Error(
      'Missing GMAIL_USER or GMAIL_APP_PASSWORD in .env. Generate a Gmail App Password and add both to .env before running email-based login tests.',
    );
  }

  return {
    user,
    appPassword: rawPassword.replace(/\s+/g, ''),
  };
}

/**
 * Generates a unique Gmail `+alias` address (e.g. `user+qa1a2b3c4d@gmail.com`) so every
 * first-time login run registers a brand-new staging account while still delivering to one inbox.
 */
export function createGmailAliasEmail(baseEmail: string, runTag: string): string {
  const atIndex = baseEmail.indexOf('@');
  if (atIndex <= 0) {
    throw new Error(`Invalid Gmail address for aliasing: "${baseEmail}"`);
  }
  const localRoot = baseEmail.slice(0, atIndex).split('+')[0];
  const domain = baseEmail.slice(atIndex + 1);
  const safeTag = runTag.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return `${localRoot}+qa${safeTag}@${domain}`;
}

/**
 * Extracts the "Login to Your Paws" password-reset link from the email HTML (including
 * SendGrid click-tracking wrappers) or falls back to the plain-text body.
 */
export function extractPasswordResetLink(html: string, text = ''): string | undefined {
  const anchorRegex = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(anchorRegex)) {
    const rawHref = match[1];
    const innerText = match[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (/login to your paws|reset.*password|create.*password/i.test(innerText)) {
      return decodeHtmlEntities(rawHref);
    }
  }

  for (const match of html.matchAll(anchorRegex)) {
    const href = decodeHtmlEntities(match[1]);
    if (/\/YourPolicy\/ResetPassword/i.test(href) || /sendgrid\.net\/ls\/click/i.test(href)) {
      return href;
    }
  }

  const textMatch = text.match(
    /https?:\/\/[^\s<>"']+(?:ResetPassword|sendgrid\.net\/ls\/click)[^\s<>"']*/i,
  );
  return textMatch ? decodeHtmlEntities(textMatch[0]) : undefined;
}

/**
 * Polls Gmail `INBOX` over IMAP until the Insure Your Paws password-retrieval email arrives
 * for `recipientEmail`, then parses and returns the "Login to Your Paws" reset URL.
 */
export async function waitForPasswordResetEmail(
  options: WaitForResetEmailOptions,
): Promise<PasswordResetEmailResult> {
  const config = options.imapConfig ?? getGmailImapConfig();
  const subjectIncludes = options.subjectIncludes ?? DEFAULT_RESET_SUBJECT;
  const timeoutMs = options.timeoutMs ?? 90_000;
  const pollIntervalMs = options.pollIntervalMs ?? 4_000;
  const normalizedTarget = options.recipientEmail.trim().toLowerCase();
  // Allow 60s clock skew between SendGrid/Gmail servers and local runner clock
  const earliestMs = options.since.getTime() - 60_000;
  const deadline = Date.now() + timeoutMs;

  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: {
      user: config.user,
      pass: config.appPassword,
    },
    logger: false,
  });

  await client.connect();

  try {
    while (Date.now() < deadline) {
      const lock = await client.getMailboxLock('INBOX');
      try {
        const matchedUids = await client.search({ subject: subjectIncludes }, { uid: true });
        const recentUids = Array.isArray(matchedUids) ? matchedUids.slice(-10).reverse() : [];

        for (const uid of recentUids) {
          const message = await client.fetchOne(
            String(uid),
            { envelope: true, internalDate: true, source: true },
            { uid: true },
          );
          if (!message || !message.source) {
            continue;
          }

          const internalTime =
            message.internalDate instanceof Date
              ? message.internalDate.getTime()
              : message.internalDate
                ? new Date(message.internalDate).getTime()
                : 0;

          if (internalTime > 0 && internalTime < earliestMs) {
            continue;
          }

          const parsed = await simpleParser(message.source);
          const recipientCandidates = [
            ...(message.envelope?.to?.map((addr) => addr.address ?? '') ?? []),
            parsed.to
              ? Array.isArray(parsed.to)
                ? parsed.to.map((t) => t.text).join(' ')
                : parsed.to.text
              : '',
            String(parsed.headers.get('delivered-to') ?? ''),
            String(parsed.headers.get('x-original-to') ?? ''),
          ]
            .join(' ')
            .toLowerCase();

          if (!recipientCandidates.includes(normalizedTarget)) {
            continue;
          }

          const htmlBody = typeof parsed.html === 'string' ? parsed.html : '';
          const textBody = parsed.text ?? '';
          const resetUrl = extractPasswordResetLink(htmlBody, textBody);

          if (!resetUrl) {
            throw new Error(
              `Found password reset email "${parsed.subject ?? ''}" for ${options.recipientEmail}, ` +
                'but could not extract the "Login to Your Paws" reset link from its HTML/text body.',
            );
          }

          return {
            resetUrl,
            subject: parsed.subject ?? subjectIncludes,
            from: parsed.from?.text ?? 'info@insureyourpaws.co.uk',
            receivedAt: new Date(internalTime || Date.now()).toISOString(),
          };
        }
      } finally {
        lock.release();
      }

      if (Date.now() + pollIntervalMs < deadline) {
        await sleep(pollIntervalMs);
      } else {
        break;
      }
    }
  } finally {
    await client.logout().catch(() => client.close());
  }

  throw new Error(
    `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for Gmail email "${subjectIncludes}" addressed to ${options.recipientEmail}.`,
  );
}
