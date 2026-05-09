import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { randomBytes } from '@noble/post-quantum/utils.js';
import { gcm } from '@noble/ciphers/aes';

const seed = randomBytes(64);
const { publicKey, secretKey } = ml_kem768.keygen(seed);

export function encapsulateAndEncrypt(plaintext: Uint8Array) {
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(publicKey);
  const key = sharedSecret.slice(0, 32);
  const nonce = randomBytes(12);
  const aes = gcm(key, nonce);
  const encrypted = aes.encrypt(plaintext);
  return { cipherText, nonce, encrypted };
}

export function decapsulateAndDecrypt(
  cipherText: Uint8Array,
  nonce: Uint8Array,
  encrypted: Uint8Array,
) {
  const sharedSecret = ml_kem768.decapsulate(cipherText, secretKey);
  const key = sharedSecret.slice(0, 32);
  const aes = gcm(key, nonce);
  return aes.decrypt(encrypted);
}
