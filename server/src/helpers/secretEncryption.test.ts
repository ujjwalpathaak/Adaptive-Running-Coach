import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decryptSecret, encryptSecret } from './secretEncryption.js';

test('secret encryption round-trips and detects tampering', () => {
  const previousKey = process.env.GARMIN_KEY_ENCRYPTION_KEY;
  process.env.GARMIN_KEY_ENCRYPTION_KEY = 'a'.repeat(64);

  try {
    const secret = 'garmin-personal-api-key';
    const encrypted = encryptSecret(secret);
    assert.notEqual(encrypted, secret);
    assert.equal(decryptSecret(encrypted), secret);

    const changedCiphertext = `${encrypted.slice(0, -1)}${encrypted.endsWith('0') ? '1' : '0'}`;
    assert.throws(() => decryptSecret(changedCiphertext), /Could not decrypt/);
  } finally {
    if (previousKey === undefined) delete process.env.GARMIN_KEY_ENCRYPTION_KEY;
    else process.env.GARMIN_KEY_ENCRYPTION_KEY = previousKey;
  }
});

test('secret encryption requires a 32-byte hex key', () => {
  const previousKey = process.env.GARMIN_KEY_ENCRYPTION_KEY;
  delete process.env.GARMIN_KEY_ENCRYPTION_KEY;

  try {
    assert.throws(() => encryptSecret('key'), {
      message: /GARMIN_KEY_ENCRYPTION_KEY/,
    });
  } finally {
    if (previousKey === undefined) delete process.env.GARMIN_KEY_ENCRYPTION_KEY;
    else process.env.GARMIN_KEY_ENCRYPTION_KEY = previousKey;
  }
});
