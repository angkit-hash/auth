import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export function generateOtp() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashOtp(otp, pepper) {
  return createHmac('sha256', pepper).update(otp, 'utf8').digest('hex');
}

export function safeDigestEqual(expectedHex, suppliedHex) {
  const expected = Buffer.from(expectedHex, 'hex');
  const supplied = Buffer.from(suppliedHex, 'hex');
  return expected.length === supplied.length && expected.length > 0 && timingSafeEqual(expected, supplied);
}

export function fingerprint(value) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 12);
}
