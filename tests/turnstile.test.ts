import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isTurnstileEnabled,
  verifyTurnstileToken,
  type TurnstileFetch,
} from '../lib/turnstile';

const SECRET = 'secreto-de-prueba-xyz';
const ENV = { TURNSTILE_SECRET_KEY: SECRET };
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

test('turnstile: deshabilitado sin secreto (o en blanco) y no llama a fetch', async () => {
  assert.equal(isTurnstileEnabled({}), false);
  assert.equal(isTurnstileEnabled({ TURNSTILE_SECRET_KEY: '   ' }), false);
  assert.equal(isTurnstileEnabled(ENV), true);

  let called = 0;
  const fetchImpl: TurnstileFetch = async () => {
    called += 1;
    throw new Error('no debe llamarse');
  };
  const res = await verifyTurnstileToken(undefined, undefined, {
    env: {},
    fetchImpl,
  });
  assert.deepEqual(res, { ok: true });
  assert.equal(called, 0);
});

test('turnstile: token ausente, vacío, no string o demasiado largo → 400 TURNSTILE_REQUIRED', async () => {
  let called = 0;
  const fetchImpl: TurnstileFetch = async () => {
    called += 1;
    return new Response('{}', { status: 200 });
  };
  for (const token of [undefined, null, '', '   ', 123, 'x'.repeat(2049)]) {
    const res = await verifyTurnstileToken(token, undefined, { env: ENV, fetchImpl });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 400);
      assert.equal(res.code, 'TURNSTILE_REQUIRED');
      assert.ok(res.message.length > 0);
      assert.equal(res.message.includes(SECRET), false);
    }
  }
  assert.equal(called, 0);
});

test('turnstile: verificación correcta envía POST form-urlencoded con secret, response y remoteip', async () => {
  let seenUrl = '';
  let seenInit: RequestInit | undefined;
  const fetchImpl: TurnstileFetch = async (url, init) => {
    seenUrl = url;
    seenInit = init;
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const res = await verifyTurnstileToken('token-valido', '203.0.113.7', {
    env: ENV,
    fetchImpl,
  });
  assert.deepEqual(res, { ok: true });
  assert.equal(seenUrl, SITEVERIFY_URL);
  assert.equal(seenInit?.method, 'POST');
  const headers = new Headers(seenInit?.headers);
  assert.equal(headers.get('content-type'), 'application/x-www-form-urlencoded');
  assert.ok(seenInit?.signal instanceof AbortSignal);
  const params = new URLSearchParams(String(seenInit?.body));
  assert.equal(params.get('secret'), SECRET);
  assert.equal(params.get('response'), 'token-valido');
  assert.equal(params.get('remoteip'), '203.0.113.7');

  // Sin remoteip no se envía el campo.
  let bodySinIp = '';
  await verifyTurnstileToken('token-valido', undefined, {
    env: ENV,
    fetchImpl: async (_url, init) => {
      bodySinIp = String(init?.body);
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    },
  });
  assert.equal(new URLSearchParams(bodySinIp).has('remoteip'), false);
});

test('turnstile: success:false → 403 TURNSTILE_FAILED sin filtrar el secreto', async () => {
  const fetchImpl: TurnstileFetch = async () =>
    new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), {
      status: 200,
    });
  const res = await verifyTurnstileToken('token-malo', undefined, { env: ENV, fetchImpl });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 403);
    assert.equal(res.code, 'TURNSTILE_FAILED');
    assert.equal(res.message.includes(SECRET), false);
  }
});

test('turnstile: error de red, HTTP no 2xx o JSON inválido → 503 TURNSTILE_UNAVAILABLE', async () => {
  const networkError: TurnstileFetch = async () => {
    throw new Error(`fallo de red con ${SECRET}`);
  };
  const networkRes = await verifyTurnstileToken('token', undefined, { env: ENV, fetchImpl: networkError });
  assert.equal(networkRes.ok, false);
  if (!networkRes.ok) {
    assert.equal(networkRes.status, 503);
    assert.equal(networkRes.code, 'TURNSTILE_UNAVAILABLE');
    assert.equal(networkRes.message.includes(SECRET), false);
  }

  const httpError: TurnstileFetch = async () => new Response('error', { status: 500 });
  const httpRes = await verifyTurnstileToken('token', undefined, { env: ENV, fetchImpl: httpError });
  assert.equal(httpRes.ok, false);
  if (!httpRes.ok) {
    assert.equal(httpRes.status, 503);
    assert.equal(httpRes.code, 'TURNSTILE_UNAVAILABLE');
  }

  const badJson: TurnstileFetch = async () => new Response('no es json', { status: 200 });
  const jsonRes = await verifyTurnstileToken('token', undefined, { env: ENV, fetchImpl: badJson });
  assert.equal(jsonRes.ok, false);
  if (!jsonRes.ok) {
    assert.equal(jsonRes.status, 503);
    assert.equal(jsonRes.code, 'TURNSTILE_UNAVAILABLE');
  }
});
