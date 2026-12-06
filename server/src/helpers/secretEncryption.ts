import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { httpError } from './httpErrors.js';

const ENCRYPTION_VERSION = 'v1';
const NONCE_LENGTH = 12;

function getEncryptionKey(): Buffer {
  const configured = process.env.GARMIN_KEY_ENCRYPTION_KEY?.trim();
  if (!configured || !/^[a-f\d]{64}$/i.test(configured)) {
    throw httpError(
      503,
      'Garmin key storage is not configured. Set GARMIN_KEY_ENCRYPTION_KEY to a 32-byte hex secret.',
    );
  }
  return Buffer.from(configured, 'hex');
}

export function encryptSecret(plaintext: string): string {
  const nonce = randomBytes(NONCE_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTION_VERSION}:${nonce.toString('hex')}:${tag.toString('hex')}:${ciphertext.toString('hex')}`;
}

export function decryptSecret(envelope: string): string {
  const [version, nonceHex, tagHex, ciphertextHex, ...extra] = envelope.split(':');
  if (
    version !== ENCRYPTION_VERSION ||
    !nonceHex ||
    !tagHex ||
    ciphertextHex === undefined ||
    extra.length > 0 ||
    nonceHex.length !== NONCE_LENGTH * 2 ||
    tagHex.length !== 32 ||
    !/^[a-f\d]+$/i.test(nonceHex) ||
    !/^[a-f\d]+$/i.test(tagHex) ||
    !/^[a-f\d]*$/i.test(ciphertextHex)
  ) {
    throw httpError(500, 'Stored Garmin key has an invalid encrypted format.');
  }

  const key = getEncryptionKey();
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(nonceHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw httpError(
      500,
      'Could not decrypt the stored Garmin key. Check GARMIN_KEY_ENCRYPTION_KEY.',
    );
  }
}
