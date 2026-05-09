import crypto from 'node:crypto';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

export function encrypt(data: string): Buffer {
  return crypto.publicEncrypt(publicKey, Buffer.from(data));
}

export function decrypt(encrypted: Buffer): string {
  return crypto.privateDecrypt(privateKey, encrypted).toString('utf-8');
}

export function sign(data: string): Buffer {
  const signer = crypto.createSign('SHA256');
  signer.update(data);
  return signer.sign(privateKey);
}

export function verify(data: string, signature: Buffer): boolean {
  const verifier = crypto.createVerify('SHA256');
  verifier.update(data);
  return verifier.verify(publicKey, signature);
}
