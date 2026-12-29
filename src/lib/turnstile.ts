export type TurnstileAction =
  | 'feedback_submit'
  | 'guest_sync'
  | 'register_profile';

export interface TurnstileVerification {
  ok: boolean;
  status: number;
  error?: string;
}

function getExpectedHostnames(): Set<string> {
  const configured = (process.env.TURNSTILE_HOSTNAMES ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  if (configured.length > 0) {
    return new Set(configured);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl) return new Set();
  try {
    return new Set([new URL(appUrl).hostname.toLowerCase()]);
  } catch {
    return new Set();
  }
}

/**
 * Canonical server-side Cloudflare Turnstile siteverify check:
 * validates token length (1..2048), success, exact action match, and
 * hostname allowlist with a 10s timeout. Never logs secret or token.
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  expectedAction: TurnstileAction,
  remoteIp?: string | null,
): Promise<TurnstileVerification> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();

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

  if (
    typeof token !== 'string' ||
    token.trim().length === 0 ||
    token.trim().length > 2048
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Please complete the human verification check.',
    };
  }

  const expectedHostnames = getExpectedHostnames();
  if (expectedHostnames.size === 0) {
    return {
      ok: false,
      status: 503,
      error: 'Verification hostname allowlist is not configured.',
    };
  }

  const body = new URLSearchParams({
    secret,
    response: token.trim(),
  });
  if (remoteIp && remoteIp !== 'local') {
    body.set('remoteip', remoteIp);
  }

  try {
    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(10_000),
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
    };

    if (
      !data.success ||
      data.action !== expectedAction ||
      !data.hostname ||
      !expectedHostnames.has(data.hostname.toLowerCase())
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Human verification failed. Please retry the check.',
      };
    }

    return { ok: true, status: 200 };
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'Verification service timed out. Please retry shortly.',
    };
  }
}
