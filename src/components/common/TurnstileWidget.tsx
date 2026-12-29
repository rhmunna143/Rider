'use client';

import { useEffect, useRef } from 'react';
import type { TurnstileAction } from '@/lib/turnstile';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          action?: string;
          theme?: 'dark' | 'light' | 'auto';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      reset?: (id?: string) => void;
      remove?: (id: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  action: TurnstileAction;
  onToken: (token: string) => void;
  /** Increment after each submission attempt to reset single-use Turnstile token. */
  resetKey?: number;
}

export function TurnstileWidget({
  action,
  onToken,
  resetKey = 0,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();

  useEffect(() => {
    if (!siteKey || !containerRef.current) {
      onToken('dev-bypass-no-sitekey');
      return;
    }

    const renderWidget = () => {
      if (!containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current && window.turnstile.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        theme: 'dark',
        callback: (token) => onToken(token),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-ride-turnstile]',
      );
      if (!existing) {
        const script = document.createElement('script');
        script.src =
          'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.rideTurnstile = '1';
        script.addEventListener('load', renderWidget);
        document.head.appendChild(script);
      } else {
        existing.addEventListener('load', renderWidget);
      }
    }

    return () => {
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [action, onToken, siteKey]);

  // Reset single-use Turnstile token when parent increments resetKey
  useEffect(() => {
    if (resetKey === 0) return;
    onToken('');
    if (widgetIdRef.current && window.turnstile?.reset) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore
      }
    }
  }, [resetKey, onToken]);

  if (!siteKey) {
    return (
      <p className="rounded-lg border border-slate-700/70 bg-slate-900/60 px-3 py-2 text-xs text-slate-400">
        Automated human verification is enabled when running in production.
      </p>
    );
  }

  return <div ref={containerRef} className="min-h-[65px]" />;
}
