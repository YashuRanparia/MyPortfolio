import { generateSync } from 'otplib';
import { describe, expect, it } from 'vitest';
import { checkCode, newSecret, qrFor } from '../src/lib/totp';

describe('totp', () => {
  it('accepts the current code (with spaces) and rejects a wrong one', () => {
    const secret = newSecret(), code = generateSync({ secret });
    expect(checkCode(secret, code)).toBe(true);
    expect(checkCode(secret, `${code.slice(0, 3)} ${code.slice(3)}`)).toBe(true);
    expect(checkCode(secret, '000000')).toBe(false);
  });
  it('rejects empty, short and non-numeric input', () => {
    const secret = newSecret();
    for (const bad of ['', '   ', '12345', 'abcdef', '1234567']) expect(checkCode(secret, bad)).toBe(false);
  });
  it('rejects a valid code for a different secret', () => {
    expect(checkCode(newSecret(), generateSync({ secret: newSecret() }))).toBe(false);
  });
  it('generates unique base32 secrets', () => {
    const a = newSecret(), b = newSecret();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Z2-7]+$/);
  });
  it('qrFor returns a PNG data URL', async () => {
    expect(await qrFor('a@b.co', newSecret())).toMatch(/^data:image\/png;base64,/);
  });
});
