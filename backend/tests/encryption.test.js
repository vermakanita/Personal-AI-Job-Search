process.env.TOKEN_ENCRYPTION_KEY = 'a'.repeat(64); // 32 bytes hex, test-only

const { encrypt, decrypt } = require('../src/utils/encryption');

describe('Token encryption (AES-256-GCM)', () => {
  it('round-trips a plaintext string', () => {
    const original = JSON.stringify({ accessToken: 'ya29.fake', refreshToken: '1//fake-refresh', expiryDate: 1234567890 });
    const encrypted = encrypt(original);

    expect(encrypted).not.toContain('fake-refresh');
    expect(encrypted).not.toEqual(original);

    const decrypted = decrypt(encrypted);
    expect(decrypted).toBe(original);
    expect(JSON.parse(decrypted).refreshToken).toBe('1//fake-refresh');
  });

  it('produces a different ciphertext each time (random IV)', () => {
    const a = encrypt('same input');
    const b = encrypt('same input');
    expect(a).not.toBe(b);
  });

  it('fails to decrypt with a tampered ciphertext', () => {
    const encrypted = encrypt('secret value');
    const tampered = encrypted.slice(0, -4) + 'abcd';
    expect(() => decrypt(tampered)).toThrow();
  });
});
