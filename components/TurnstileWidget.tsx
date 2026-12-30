'use client';

import { useEffect, useRef } from 'react';

interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  theme?: 'dark' | 'light' | 'auto';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => boolean | void;
  'timeout-callback'?: () => void;
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
      const script = existing ?? document.createElement('script');
      const onLoad = () => {
        if (window.turnstile) resolve();
        else reject(new Error('Turnstile no disponible'));
      };
      script.addEventListener('load', onLoad, { once: true });
      script.addEventListener(
        'error',
        () => reject(new Error('No se pudo cargar Turnstile')),
        { once: true },
      );
      if (!existing) {
        script.src = SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
    }).catch((err: unknown) => {
      scriptPromise = null;
      throw err;
    });
  }
  return scriptPromise;
}

interface TurnstileWidgetProps {
  action: string;
  onToken: (token: string | null) => void;
}

export default function TurnstileWidget({ action, onToken }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? '';

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    let widgetId: string | null = null;
    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          theme: 'dark',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => {
            onTokenRef.current(null);
            return true;
          },
          'timeout-callback': () => onTokenRef.current(null),
        });
      })
      .catch(() => {
        /* Si el script no carga, el formulario avisará si el token es obligatorio. */
      });
    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          /* widget ya eliminado por StrictMode o desmontaje */
        }
      }
    };
  }, [siteKey, action]);

  if (!siteKey) return null;
  return (
    <div
      ref={containerRef}
      className="turnstile-slot"
      role="group"
      aria-label="Verificación anti-bots"
    />
  );
}
