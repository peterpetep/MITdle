// Magic links (§5): 32-byte random token, keyed hash stored, 5-minute expiry, single use.
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { DB } from '../db/client';
import { magicLinks, type MagicLink } from '../db/schema';
import { env } from '../env';
import { LIMITS } from '../types';
import { sendMail } from '../lib/mailer';
import { looksLikeToken, newToken, tokenHash } from './hash';

export interface NewMagicLink {
  emailHash: Buffer;
  purpose: 'sign_in' | 'email_change';
  userId?: string | null;
  inviteCode?: string | null;
  guestClaim?: string | null;
}

export async function createMagicLink(db: DB, link: NewMagicLink): Promise<string> {
  const token = newToken();
  await db.insert(magicLinks).values({
    tokenHash: tokenHash(token),
    emailHash: link.emailHash,
    purpose: link.purpose,
    userId: link.userId ?? null,
    inviteCode: link.inviteCode ?? null,
    guestClaim: link.guestClaim ?? null,
    expiresAt: new Date(Date.now() + LIMITS.MAGIC_LINK_TTL_MS),
  });
  return token;
}

/**
 * Atomically mark the link used and return it. Null if unknown, expired or already used,
 * so two tabs racing on one link can't both sign in.
 */
export async function consumeMagicLink(db: DB, token: string): Promise<MagicLink | null> {
  if (!looksLikeToken(token)) return null;
  const now = new Date();
  const [row] = await db
    .update(magicLinks)
    .set({ usedAt: now })
    .where(and(eq(magicLinks.tokenHash, tokenHash(token)), isNull(magicLinks.usedAt), gt(magicLinks.expiresAt, now)))
    .returning();
  return row ?? null;
}

/** The link in the email. The token rides in the URL hash so it never reaches server logs. */
export function magicLinkUrl(token: string): string {
  return new URL(`/auth/callback#token=${token}`, env.APP_URL).href;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function magicLinkEmail(purpose: NewMagicLink['purpose'], url: string) {
  const minutes = Math.round(LIMITS.MAGIC_LINK_TTL_MS / 60_000);
  const action = purpose === 'sign_in' ? 'Sign in to MITdle' : 'Confirm your new email';
  const intro =
    purpose === 'sign_in'
      ? 'Tap the button below to sign in to MITdle.'
      : 'Tap the button below to use this address for your MITdle account.';
  const subject = purpose === 'sign_in' ? 'Your MITdle sign-in link' : 'Confirm your new MITdle email';
  const text = `${intro}\n\n${url}\n\nThis link expires in ${minutes} minutes and works once. If you didn't ask for it, ignore this email.`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#111827;max-width:480px;margin:0 auto;padding:24px">
<h1 style="font-size:20px;margin:0 0 16px">MITdle</h1>
<p>${esc(intro)}</p>
<p style="margin:24px 0"><a href="${esc(url)}" style="background:#111827;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(action)}</a></p>
<p style="color:#6b7280;font-size:13px">This link expires in ${minutes} minutes and works once. If you didn't ask for it, ignore this email.</p>
<p style="color:#9ca3af;font-size:12px;word-break:break-all">${esc(url)}</p>
</body></html>`;
  return { subject, text, html };
}

/** Send the email. `email` is used only here and never stored or logged. */
export async function sendMagicLink(email: string, purpose: NewMagicLink['purpose'], token: string): Promise<void> {
  await sendMail({ to: email.trim(), ...magicLinkEmail(purpose, magicLinkUrl(token)) });
}
