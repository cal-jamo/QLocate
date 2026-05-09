import type { ILLMProvider } from '../../core/interfaces.js';

const MOCK_REWRITE = `import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { gcm } from '@noble/ciphers/aes';
import { randomBytes } from '@noble/post-quantum/utils.js';

export function generateMLKEMKeyPair() {
  const seed = randomBytes(64);
  const { publicKey, secretKey } = ml_kem768.keygen(seed);
  return { publicKey, secretKey };
}

export function encryptWithMLKEM(
  publicKey: Uint8Array,
  plaintext: string,
): { cipherText: Uint8Array; encryptedData: Uint8Array; nonce: Uint8Array } {
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(publicKey);
  const key = sharedSecret.slice(0, 32);
  const nonce = randomBytes(12);
  const aes = gcm(key, nonce);
  const encryptedData = aes.encrypt(new TextEncoder().encode(plaintext));
  return { cipherText, encryptedData, nonce };
}

export function decryptWithMLKEM(
  secretKey: Uint8Array,
  cipherText: Uint8Array,
  encryptedData: Uint8Array,
  nonce: Uint8Array,
): string {
  const sharedSecret = ml_kem768.decapsulate(cipherText, secretKey);
  const key = sharedSecret.slice(0, 32);
  const aes = gcm(key, nonce);
  const decrypted = aes.decrypt(encryptedData);
  return new TextDecoder().decode(decrypted);
}

export function signData(secretKey: Uint8Array, data: string): Uint8Array {
  const msg = new TextEncoder().encode(data);
  return ml_dsa65.sign(msg, secretKey);
}

export function verifySignature(
  publicKey: Uint8Array,
  data: string,
  signature: Uint8Array,
): boolean {
  const msg = new TextEncoder().encode(data);
  return ml_dsa65.verify(signature, msg, publicKey);
}
`;

export class MockProvider implements ILLMProvider {
  readonly name = 'Mock Provider (offline demo)';

  async complete(_systemPrompt: string, _userPrompt: string): Promise<string> {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return MOCK_REWRITE;
  }
}
