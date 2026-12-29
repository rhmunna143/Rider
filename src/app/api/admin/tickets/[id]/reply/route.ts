import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  sendTicketNotificationEmail,
  sendTicketReplyEmail,
} from '@/lib/mailer';

const replySchema = z.object({
  body: z.string().trim().min(2).max(4000).optional(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  retryReplyId: z.string().min(4).max(100).optional(),
  retryNotification: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdmin(false);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const { id } = await context.params;
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = replySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid reply payload.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) {
    return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
  }

  try {
    // Support retrying the ticket's original support notification email
    if (parsed.data.retryNotification) {
      const mailResult = await sendTicketNotificationEmail({
        ticketCode: ticket.ticketCode,
        category: ticket.category,
        subject: ticket.subject,
        message: ticket.message,
        senderName: ticket.senderName,
        senderEmail: ticket.senderEmail,
      });

      const updatedTicket = await prisma.ticket.update({
        where: { id: ticket.id },
        data: {
          emailStatus: mailResult.sent ? 'SENT' : 'FAILED',
          emailError: mailResult.sent
            ? null
            : (mailResult.error ?? 'Mail delivery failed').slice(0, 300),
        },
        select: { id: true, emailStatus: true, emailError: true },
      });

      return NextResponse.json({
        ticket: updatedTicket,
        emailSent: mailResult.sent,
        emailError: mailResult.error ?? null,
      });
    }

    // Support retrying a previously FAILED reply email without retyping
    if (parsed.data.retryReplyId) {
      const existingReply = await prisma.ticketReply.findUnique({
        where: { id: parsed.data.retryReplyId },
      });
      if (!existingReply || existingReply.ticketId !== ticket.id) {
        return NextResponse.json({ error: 'Reply not found.' }, { status: 404 });
      }

      const sendResult = await sendTicketReplyEmail({
        to: ticket.senderEmail,
        ticketCode: ticket.ticketCode,
        subject: ticket.subject,
        replyBody: existingReply.body,
        senderName: ticket.senderName,
      });

      const updatedReply = await prisma.ticketReply.update({
        where: { id: existingReply.id },
        data: { emailStatus: sendResult.sent ? 'SENT' : 'FAILED' },
      });

      return NextResponse.json({
        reply: updatedReply,
        emailSent: sendResult.sent,
        emailError: sendResult.error ?? null,
      });
    }

    if (!parsed.data.body) {
      return NextResponse.json(
        { error: 'Reply body is required.' },
        { status: 400 },
      );
    }

    // 1. Save reply as PENDING, update ticket status, and write AuditLog atomically
    const [reply] = await prisma.$transaction([
      prisma.ticketReply.create({
        data: {
          ticketId: ticket.id,
          adminId: authResult.user.id,
          body: parsed.data.body,
          emailStatus: 'PENDING',
        },
      }),
      prisma.ticket.update({
        where: { id: ticket.id },
        data: { status: parsed.data.status ?? 'RESOLVED' },
      }),
      prisma.auditLog.create({
        data: {
          actorId: authResult.user.id,
          targetId: ticket.id,
          action: 'TICKET_REPLIED',
          reason: `Replied to ${ticket.ticketCode}`,
        },
      }),
    ]);

    // 2. Dispatch email via Nodemailer and update status to SENT or FAILED
    const sendResult = await sendTicketReplyEmail({
      to: ticket.senderEmail,
      ticketCode: ticket.ticketCode,
      subject: ticket.subject,
      replyBody: parsed.data.body,
      senderName: ticket.senderName,
    });

    const finalizedReply = await prisma.ticketReply.update({
      where: { id: reply.id },
      data: { emailStatus: sendResult.sent ? 'SENT' : 'FAILED' },
    });

    return NextResponse.json({
      reply: finalizedReply,
      emailSent: sendResult.sent,
      emailError: sendResult.error ?? null,
    });
  } catch (err) {
    console.error('Ticket reply error:', err);
    return NextResponse.json(
      { error: 'Failed to reply to ticket.' },
      { status: 500 },
    );
  }
}
