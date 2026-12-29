import nodemailer from 'nodemailer';

export interface SendTicketReplyInput {
  to: string;
  ticketCode: string;
  subject: string;
  replyBody: string;
  senderName?: string | null;
}

export interface SendResult {
  sent: boolean;
  error?: string;
}

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || '587');

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 7000,
    greetingTimeout: 7000,
    socketTimeout: 10000,
  });
}

export interface SendTicketNotificationInput {
  ticketCode: string;
  category: string;
  subject: string;
  message: string;
  senderName?: string | null;
  senderEmail: string;
}

/**
 * Attempts to notify the support inbox when a new feedback/bug ticket is saved.
 * Ticket persistence NEVER depends on this succeeding — status is stored in DB.
 */
export async function sendTicketNotificationEmail(
  input: SendTicketNotificationInput,
): Promise<SendResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      error: 'SMTP credentials are not configured.',
    };
  }

  const from =
    process.env.SMTP_FROM?.trim() || 'Ride Support <support@rabbihaque.dev>';
  const to =
    process.env.SMTP_NOTIFY_TO?.trim() ||
    process.env.SMTP_USER?.trim() ||
    from;
  const mailSubject = `[Ride #${input.ticketCode}] New ${input.category}: ${input.subject}`;

  const text = [
    `New ticket received: #${input.ticketCode}`,
    `Category: ${input.category}`,
    `From: ${input.senderName || 'Guest Rider'} <${input.senderEmail}>`,
    '',
    input.message,
    '',
    '—',
    'View and reply in /admin/tickets',
  ].join('\n');

  try {
    await transporter.sendMail({
      from,
      to,
      replyTo: input.senderEmail,
      subject: mailSubject,
      text,
    });
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'SMTP delivery failed',
    };
  }
}

/**
 * Sends a ticket reply email via Nodemailer SMTP.
 * Subject format follows DETAILS_PPLAN.md: [Ride #TKT-XXXX] Re: <subject>
 */
export async function sendTicketReplyEmail(
  input: SendTicketReplyInput,
): Promise<SendResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      error: 'SMTP credentials are not configured.',
    };
  }

  const from =
    process.env.SMTP_FROM?.trim() || 'Ride Support <support@rabbihaque.dev>';
  const mailSubject = `[Ride #${input.ticketCode}] Re: ${input.subject}`;
  const greeting = input.senderName ? `Hi ${input.senderName},` : 'Hello,';

  const text = [
    greeting,
    '',
    input.replyBody,
    '',
    '—',
    'Ride Support Team',
    `Ticket: #${input.ticketCode}`,
  ].join('\n');

  try {
    await transporter.sendMail({
      from,
      to: input.to,
      subject: mailSubject,
      text,
    });
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'SMTP delivery failed',
    };
  }
}
