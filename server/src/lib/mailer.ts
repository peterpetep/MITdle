// Outgoing email (§2): nodemailer over SMTP_URL (Mailpit in dev). Addresses are used only
// to send and are never logged. Tests swap the transport with `setMailTransport`.
import nodemailer from 'nodemailer';
import { env } from '../env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type MailTransport = (msg: MailMessage) => Promise<void>;

let smtp: ReturnType<typeof nodemailer.createTransport> | null = null;

const smtpTransport: MailTransport = async (msg) => {
  smtp ??= nodemailer.createTransport(env.SMTP_URL);
  await smtp.sendMail({ from: env.MAIL_FROM, ...msg });
};

let transport: MailTransport = smtpTransport;

export function setMailTransport(t: MailTransport | null): void {
  transport = t ?? smtpTransport;
}

export async function sendMail(msg: MailMessage): Promise<void> {
  await transport(msg);
}

/** In-memory outbox for tests: `const box = captureMail(); … box.messages`. */
export function captureMail() {
  const messages: MailMessage[] = [];
  setMailTransport(async (m) => {
    messages.push(m);
  });
  return {
    messages,
    last: () => messages[messages.length - 1],
    restore: () => setMailTransport(null),
  };
}
