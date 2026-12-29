export type TurnstileAction =
  | 'feedback_submit'
  | 'guest_sync'
  | 'register_profile';

export interface TurnstileVerification {
  ok: boolean;
  status: number;
  error?: string;
}

function getExpectedHostname(): string | null {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl) return null;
  try {
    return new URL(appUrl).hostname;
  } catch {
    return null;
  }
}

/**
 * Verifies a Cloudflare Turnstile token server-side, checking success, action,
 * and hostname with a strict timeout.
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  expectedAction: TurnstileAction,
): Promise<TurnstileVerification> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();

  // In local development without Turnstile keys, allow explicit dev bypass only
  // when NODE_ENV !== 'production'. In production, missing secret fails closed (503).
  if (!secret) {
    if (process.env.NODE_ENV !== 'production') {
      return { ok: true, status: 200 };
    }
    return {
      ok: false,
      status: 503,
      error: 'Verification service is not configured.',
    };
  }

  if (!token || typeof token !== 'string' || token.trim().length < 10) {
    return {
      ok: false,
      status: 400,
      error: 'Please complete the human verification check.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const body = new URLSearchParams({
      secret,
      response: token.trim(),
    });

    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      return {
        ok: false,
        status: 503,
        error: 'Verification service returned an unexpected error.',
      };
    }

    const data = (await response.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
      'error-codes'?: string[];
    };

    if (!data.success) {
      return {
        ok: false,
        status: 400,
        error: 'Verification check failed. Please try again.',
      };
    }

    if (data.action && data.action !== expectedAction) {
      return {
        ok: false,
        status: 400,
        error: 'Verification action mismatch.',
      };
    }

    const expectedHostname = getExpectedHostname();
    if (
      expectedHostname &&
      expectedHostname !== 'localhost' &&
      expectedHostname !== '127.0.0.1' &&
      data.hostname &&
      data.hostname !== expectedHostname
    ) {
      return {
        ok: false,
        status: 400,
        error: 'Verification hostname mismatch.',
      };
    }

    return { ok: true, status: 200 };
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'Verification service timed out. Please retry shortly.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
