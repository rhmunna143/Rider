'use client';

import { useCallback, useRef, useState } from 'react';
import { MessageSquarePlus, Send, X } from 'lucide-react';
import { TurnstileWidget } from '@/components/common/TurnstileWidget';
import { strings } from '@/lib/strings';
import { getBrowserLabel, getDeviceType } from '@/lib/utils';

export interface FeedbackDiagnostics {
  trackId?: string;
  cameraMode?: string;
  inputMode?: string;
  fpsBucket?: string;
}

interface FeedbackDialogProps {
  triggerLabel?: string;
  triggerClassName?: string;
  diagnostics?: FeedbackDiagnostics;
}

export function FeedbackDialog({
  triggerLabel = 'Report Bug / Feedback',
  triggerClassName,
  diagnostics,
}: FeedbackDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [category, setCategory] = useState<'BUG' | 'FEEDBACK' | 'FEATURE_REQUEST'>('BUG');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketCode, setTicketCode] = useState<string | null>(null);

  const handleToken = useCallback((token: string) => {
    setTurnstileToken(token);
  }, []);

  const openModal = () => {
    setError(null);
    setTicketCode(null);
    dialogRef.current?.showModal();
  };

  const closeModal = () => {
    dialogRef.current?.close();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const metadata = {
      trackId: diagnostics?.trackId ?? 'kushtia-meherpur',
      cameraMode: diagnostics?.cameraMode ?? 'chase',
      inputMode: diagnostics?.inputMode ?? 'keyboard',
      deviceType: getDeviceType(),
      browser: getBrowserLabel(),
      screenResolution:
        typeof window !== 'undefined'
          ? `${window.innerWidth}x${window.innerHeight}`
          : 'unknown',
      fpsBucket: diagnostics?.fpsBucket ?? 'unknown',
    };

    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: senderName.trim() || undefined,
          senderEmail: senderEmail.trim(),
          category,
          subject: subject.trim(),
          message: message.trim(),
          turnstileToken,
          metadata,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit your ticket.');
      } else {
        setTicketCode(data.ticket?.ticketCode || 'TKT-RECEIVED');
        setSubject('');
        setMessage('');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
      // Single-use Turnstile token must be reset after every submission attempt
      setTurnstileResetKey((k) => k + 1);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className={
          triggerClassName ??
          'inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm font-medium text-slate-100 transition hover:border-emerald-500/60 hover:bg-slate-800'
        }
      >
        <MessageSquarePlus className="h-4 w-4 text-emerald-400" aria-hidden="true" />
        {triggerLabel}
      </button>

      <dialog ref={dialogRef} aria-labelledby="feedback-dialog-title">
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="feedback-dialog-title"
                className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white"
              >
                {strings.feedback.title}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Receive a readable ticket code and email reply from the owner.
              </p>
            </div>
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close feedback dialog"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 text-slate-300 hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {ticketCode ? (
            <div className="mt-6 space-y-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-center">
              <p className="text-sm font-medium text-emerald-300">
                Ticket submitted successfully
              </p>
              <p className="font-[family-name:var(--font-jetbrains-mono)] text-3xl font-bold tracking-wider text-white">
                {ticketCode}
              </p>
              <p className="text-xs text-slate-300">
                Save this code for reference. Your ticket is stored in our
                database and visible in the admin queue even if email delivery
                is delayed. Replies go to{' '}
                <span className="font-medium text-white">{senderEmail}</span>.
              </p>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label htmlFor="feedback-name" className="block text-xs font-medium text-slate-300">
                  Name (optional)
                  <input
                    id="feedback-name"
                    name="senderName"
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Your name"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  />
                </label>
                <label htmlFor="feedback-email" className="block text-xs font-medium text-slate-300">
                  Email *
                  <input
                    id="feedback-email"
                    name="senderEmail"
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label htmlFor="feedback-category" className="block text-xs font-medium text-slate-300 sm:col-span-1">
                  Category
                  <select
                    id="feedback-category"
                    name="category"
                    value={category}
                    onChange={(e) =>
                      setCategory(
                        e.target.value as 'BUG' | 'FEEDBACK' | 'FEATURE_REQUEST',
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  >
                    <option value="BUG">Bug Report</option>
                    <option value="FEEDBACK">Feedback</option>
                    <option value="FEATURE_REQUEST">Feature Request</option>
                  </select>
                </label>
                <label htmlFor="feedback-subject" className="block text-xs font-medium text-slate-300 sm:col-span-2">
                  Subject *
                  <input
                    id="feedback-subject"
                    name="subject"
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Short summary"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <label htmlFor="feedback-message" className="block text-xs font-medium text-slate-300">
                Details *
                <textarea
                  id="feedback-message"
                  name="message"
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe what happened or what you'd like improved..."
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                />
              </label>

              <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
                <strong>Diagnostics attached:</strong>{' '}
                {strings.feedback.diagnosticDisclosure}
              </p>

              <TurnstileWidget
                action="feedback_submit"
                onToken={handleToken}
                resetKey={turnstileResetKey}
              />

              {error && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {submitting ? 'Sending…' : strings.feedback.submit}
                </button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
