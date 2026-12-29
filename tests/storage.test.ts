import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getR2Config, isR2Configured, publicUrl } from '../lib/storage';

const R2_ENV = {
  R2_ACCOUNT_ID: 'account-demo',
  R2_BUCKET: 'sloophub-assets',
  R2_ACCESS_KEY_ID: 'key-demo',
  R2_SECRET_ACCESS_KEY: 'secret-demo',
  R2_PUBLIC_BASE_URL: 'https://cdn.example.test/',
};

test('storage: sin variables R2 usa rutas locales root-relative', () => {
  assert.equal(isR2Configured({}), false);
  assert.equal(getR2Config({}), null);
  assert.equal(publicUrl('covers/techno01.webp', {}), '/covers/techno01.webp');
  assert.equal(publicUrl('/audio/techno01.mp3', {}), '/audio/techno01.mp3');
  assert.equal(publicUrl('https://example.test/x.mp3', {}), 'https://example.test/x.mp3');
  assert.equal(publicUrl('   ', {}), '');
});

test('storage: con R2 configurado devuelve la URL pública del bucket', () => {
  assert.equal(isR2Configured(R2_ENV), true);
  assert.equal(
    publicUrl('seeds/techno01.sloopsong', R2_ENV),
    'https://cdn.example.test/seeds/techno01.sloopsong',
  );
  assert.equal(
    publicUrl('/covers/techno01.webp', R2_ENV),
    'https://cdn.example.test/covers/techno01.webp',
  );
  // URLs absolutas y root-relative ya construidas pasan tal cual.
  assert.equal(
    publicUrl('https://other.example/x.webp', R2_ENV),
    'https://other.example/x.webp',
  );
});

test('storage: configuración R2 incompleta no se considera activa', () => {
  const partial = { ...R2_ENV, R2_SECRET_ACCESS_KEY: '' };
  assert.equal(isR2Configured(partial), false);
  assert.equal(getR2Config(partial), null);
  assert.equal(publicUrl('covers/a.webp', partial), '/covers/a.webp');
  assert.equal(getR2Config({ ...R2_ENV, R2_PUBLIC_BASE_URL: '' }), null);
});
