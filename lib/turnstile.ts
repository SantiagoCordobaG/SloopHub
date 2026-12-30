/**
 * Verificación opcional con Cloudflare Turnstile. Sin `TURNSTILE_SECRET_KEY`
 * no se llama a la red y todo sigue igual. Nunca se registran el token ni el
 * secreto.
 */
type Env = Record<string, string | undefined>;

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MAX_TOKEN_LENGTH = 2048;
const DEFAULT_TIMEOUT_MS = 5000;

export type TurnstileFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface TurnstileOptions {
  env?: Env;
  fetchImpl?: TurnstileFetch;
  timeoutMs?: number;
}

export type TurnstileResult =
  | { ok: true }
  | { ok: false; status: number; code: string; message: string };

export function isTurnstileEnabled(env: Env = process.env): boolean {
  return (env.TURNSTILE_SECRET_KEY ?? '').trim() !== '';
}

const UNAVAILABLE: TurnstileResult = {
  ok: false,
  status: 503,
  code: 'TURNSTILE_UNAVAILABLE',
  message: 'La verificación anti-bots no está disponible. Inténtalo de nuevo más tarde.',
};

const FAILED: TurnstileResult = {
  ok: false,
  status: 403,
  code: 'TURNSTILE_FAILED',
  message: 'La verificación anti-bots ha fallado. Inténtalo de nuevo.',
};

export async function verifyTurnstileToken(
  token: unknown,
  remoteIp: string | undefined,
  opts: TurnstileOptions = {},
): Promise<TurnstileResult> {
  const env = opts.env ?? process.env;
  const secret = (env.TURNSTILE_SECRET_KEY ?? '').trim();
  if (!secret) return { ok: true };

  if (typeof token !== 'string') {
    return {
      ok: false,
      status: 400,
      code: 'TURNSTILE_REQUIRED',
      message: 'Completa la verificación anti-bots.',
    };
  }
  const trimmedToken = token.trim();
  if (trimmedToken === '' || trimmedToken.length > MAX_TOKEN_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: 'TURNSTILE_REQUIRED',
      message: 'Completa la verificación anti-bots.',
    };
  }

  const params = new URLSearchParams({ secret, response: trimmedToken });
  if (typeof remoteIp === 'string' && remoteIp.trim() !== '') {
    params.set('remoteip', remoteIp.trim());
  }

  const fetchImpl: TurnstileFetch = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let response: Response;
  try {
    response = await fetchImpl(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return UNAVAILABLE;
  }
  if (!response.ok) return UNAVAILABLE;

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return UNAVAILABLE;
  }
  if (
    typeof data === 'object' &&
    data !== null &&
    (data as { success?: unknown }).success === true
  ) {
    return { ok: true };
  }
  return FAILED;
}
