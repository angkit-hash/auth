import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOtp, hashOtp, safeDigestEqual } from '../src/utils/otp.js';

test('generateOtp returns exactly six decimal digits', () => {
  for (let index = 0; index < 100; index += 1) {
    assert.match(generateOtp(), /^\d{6}$/);
  }
});

test('OTP digest uses the configured pepper and compares safely', () => {
  const digest = hashOtp('012345', 'a'.repeat(40));
  assert.equal(digest.length, 64);
  assert.equal(safeDigestEqual(digest, hashOtp('012345', 'a'.repeat(40))), true);
  assert.equal(safeDigestEqual(digest, hashOtp('012345', 'b'.repeat(40))), false);
  assert.equal(safeDigestEqual(digest, hashOtp('999999', 'a'.repeat(40))), false);
});
