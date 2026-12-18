/**
 * Sends emails over SMTP, the protocol every email service understands. During
 * development they go to the local mailbox (http://localhost:8025) and reach nobody.
 *
 * Never put text that users typed, such as their name, in an email: anyone can
 * sign up with someone else's address, and Bato would deliver their message.
 */
import nodemailer from "nodemailer";
import { env } from "../config/env.js";

export type Email = {
  to: string;
  subject: string;
  /** Plain sentences, written by us. */
  before: string;
  link?: { label: string; path: string };
  after: string;
};

const transport = nodemailer.createTransport(
  // Without these, an unreachable mail server keeps a request waiting for minutes.
  { url: env.SMTP_URL, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 },
  { from: env.EMAIL_FROM },
);

export async function sendEmail({ to, subject, before, link, after }: Email): Promise<void> {
  const url = link && `${env.APP_URL}${link.path}`;
  const paragraph = (text: string) => `<p style="margin:0 0 16px">${text}</p>`;
  await transport.sendMail({
    to,
    subject,
    text: ["Hello,", before, link && `${link.label}:\n${url}`, after, "Bato"].filter(Boolean).join("\n\n"),
    html: `<div style="max-width:480px;margin:0 auto;padding:24px;font:16px/1.5 sans-serif;color:#17211e">
<p style="margin:0 0 24px;font-size:24px;font-weight:bold;color:#105c4b">Bato</p>
${paragraph("Hello,")}
${paragraph(before)}
${link ? paragraph(`<a href="${url}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#105c4b;color:#ffffff;font-weight:bold;text-decoration:none">${link.label}</a>`) : ""}
${paragraph(after)}
</div>`,
  });
}

/** For emails nobody waits for: a failure is logged and changes nothing else. */
export function inBackground(work: Promise<unknown>): void {
  work.catch((error: unknown) => {
    if (env.NODE_ENV !== "test") console.error("[email] could not be sent:", error);
  });
}
