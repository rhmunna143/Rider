'use client';

import { useCallback, useEffect, useState } from 'react';
import { Mail, RefreshCw, Send } from 'lucide-react';
import { formatDhakaDate } from '@/lib/utils';

interface TicketReplyRow {
  id: string;
  body: string;
  emailStatus: 'PENDING' | 'SENT' | 'FAILED';
  createdAt: string;
}

interface AdminTicketRow {
  id: string;
  ticketCode: string;
  senderName: string | null;
  senderEmail: string;
  category: string;
  status: string;
  subject: string;
  message: string;
  metadata: Record<string, string> | null;
  createdAt: string;
  replies: TicketReplyRow[];
}

export function AdminTicketsClient() {
  const [tickets, setTickets] = useState<AdminTicketRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (statusFilter) qs.set('status', statusFilter);
    if (categoryFilter) qs.set('category', categoryFilter);

    try {
      const res = await fetch(`/api/admin/tickets?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Admin access required.');
      setTickets(data.tickets ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tickets.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter]);

  useEffect(() => {
    void fetchTickets();
  }, [fetchTickets]);

  const sendReply = async (ticketId: string) => {
    const body = drafts[ticketId]?.trim();
    if (!body) return;
    setFeedback(null);
    setError(null);
    const res = await fetch(`/api/admin/tickets/${ticketId}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body, status: 'RESOLVED' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to send reply.');
    } else {
      setFeedback(
        data.emailSent
          ? 'Reply saved and emailed!'
          : `Reply saved, but email failed (${data.emailError || 'SMTP error'}). Click Retry below without retyping.`,
      );
      setDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      await fetchTickets();
    }
  };

  const retryReply = async (ticketId: string, replyId: string) => {
    setFeedback(null);
    setError(null);
    const res = await fetch(`/api/admin/tickets/${ticketId}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ retryReplyId: replyId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Retry failed.');
    } else {
      setFeedback(
        data.emailSent
          ? 'Email resent successfully!'
          : `Retry failed: ${data.emailError || 'SMTP unavailable'}`,
      );
      await fetchTickets();
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-2">
        <label className="text-xs text-slate-300">
          Status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">All statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="CLOSED">CLOSED</option>
          </select>
        </label>
        <label className="text-xs text-slate-300">
          Category
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">All categories</option>
            <option value="BUG">BUG</option>
            <option value="FEEDBACK">FEEDBACK</option>
            <option value="FEATURE_REQUEST">FEATURE_REQUEST</option>
          </select>
        </label>
      </div>

      {feedback && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {feedback}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-400">Loading ticket queue…</p>
      ) : tickets.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-900/50 py-10 text-center text-sm text-slate-400">
          No tickets in queue.
        </p>
      ) : (
        <div className="space-y-4">
          {tickets.map((t) => (
            <article
              key={t.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-[family-name:var(--font-jetbrains-mono)] text-xs font-bold text-amber-300">
                      {t.ticketCode}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                      {t.category}
                    </span>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      {t.status}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-white">
                    {t.subject}
                  </h3>
                  <p className="text-xs text-slate-400">
                    From {t.senderName || 'Guest'} ({t.senderEmail}) ·{' '}
                    {formatDhakaDate(t.createdAt)}
                  </p>
                </div>
              </div>

              <p className="rounded-xl bg-slate-950/70 p-3 text-sm text-slate-200">
                {t.message}
              </p>

              {t.metadata && (
                <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                  {Object.entries(t.metadata).map(([k, v]) => (
                    <span
                      key={k}
                      className="rounded-md border border-slate-800 bg-slate-950 px-2 py-0.5 font-mono"
                    >
                      {k}: {String(v)}
                    </span>
                  ))}
                </div>
              )}

              {t.replies.length > 0 && (
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  {t.replies.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs"
                    >
                      <div className="flex-1 space-y-1">
                        <p className="text-slate-200">{r.body}</p>
                        <p className="text-[10px] text-slate-500">
                          {formatDhakaDate(r.createdAt)} · Email:{' '}
                          <span
                            className={
                              r.emailStatus === 'SENT'
                                ? 'text-emerald-400'
                                : r.emailStatus === 'FAILED'
                                  ? 'text-rose-400'
                                  : 'text-amber-300'
                            }
                          >
                            {r.emailStatus}
                          </span>
                        </p>
                      </div>
                      {r.emailStatus === 'FAILED' && (
                        <button
                          type="button"
                          onClick={() => void retryReply(t.id, r.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry Email
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <input
                  type="text"
                  value={drafts[t.id] ?? ''}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                  }
                  placeholder={`Reply to ${t.ticketCode} via email…`}
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => void sendReply(t.id)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Mail className="h-4 w-4" />
                  <Send className="h-3.5 w-3.5" />
                  Reply
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
