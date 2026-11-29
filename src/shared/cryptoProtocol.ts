// ============================================================================
// Application-Layer End-to-End Encryption (ECDH P-256 + HKDF-SHA256 + AES-256-GCM)
// Works identically in Browser Web Crypto and Node.js 22+ globalThis.crypto.subtle
// ============================================================================

export type E2eeDirection = 'c2s' | 's2c';

export interface E2eeEnvelope {
  v: 1;
  enc: true;
  seq: number;
  iv: string;
  ct: string;
}

export type E2eeHandshakeMessage =
  | { type: 'e2ee:hello'; payload: { pubKeyB64: string } }
  | { type: 'e2ee:ack'; payload: { pubKeyB64: string } }
  | { type: 'e2ee:ready' };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const HKDF_SALT = textEncoder.encode('crown-wyrm-e2ee-v1');
const HKDF_INFO = textEncoder.encode('ws-aes-256-gcm');

function getSubtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return s;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

export async function generateEcdhKeyPair(): Promise<{
  publicKeyB64: string;
  privateKey: CryptoKey;
}> {
  const subtle = getSubtle();
  const pair = (await subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  )) as CryptoKeyPair;

  const spki = await subtle.exportKey('spki', pair.publicKey);
  return {
    publicKeyB64: bytesToBase64(new Uint8Array(spki)),
    privateKey: pair.privateKey,
  };
}

export async function deriveAesGcmKey(
  ownPrivateKey: CryptoKey,
  peerPublicKeyB64: string
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const peerSpki = base64ToBytes(peerPublicKeyB64);
  const peerPublicKey = await subtle.importKey(
    'spki',
    toArrayBuffer(peerSpki),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    ownPrivateKey,
    256
  );

  const hkdfKey = await subtle.importKey(
    'raw',
    sharedBits,
    { name: 'HKDF' },
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(HKDF_SALT),
      info: toArrayBuffer(HKDF_INFO),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptEnvelope(
  aesKey: CryptoKey,
  seq: number,
  direction: E2eeDirection,
  payload: unknown
): Promise<E2eeEnvelope> {
  const subtle = getSubtle();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const aad = textEncoder.encode(`v1:${direction}:${seq}`);

  const cipherBuf = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(aad),
      tagLength: 128,
    },
    aesKey,
    toArrayBuffer(plaintext)
  );

  return {
    v: 1,
    enc: true,
    seq,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptEnvelope<T>(
  aesKey: CryptoKey,
  envelope: unknown,
  expectedDirection: E2eeDirection
): Promise<{ seq: number; data: T }> {
  if (!isE2eeEnvelope(envelope)) {
    throw new Error('Invalid encrypted envelope.');
  }
  const subtle = getSubtle();
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  if (iv.length !== 12 || ct.length < 16) {
    throw new Error('Malformed encrypted payload dimensions.');
  }
  const aad = textEncoder.encode(`v1:${expectedDirection}:${envelope.seq}`);

  const plainBuf = await subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(aad),
      tagLength: 128,
    },
    aesKey,
    toArrayBuffer(ct)
  );

  const parsed = JSON.parse(textDecoder.decode(plainBuf)) as T;
  return { seq: envelope.seq, data: parsed };
}

export function isE2eeEnvelope(val: unknown): val is E2eeEnvelope {
  if (!val || typeof val !== 'object') return false;
  const o = val as Record<string, unknown>;
  return (
    o.v === 1 &&
    o.enc === true &&
    typeof o.seq === 'number' &&
    Number.isInteger(o.seq) &&
    o.seq >= 1 &&
    typeof o.iv === 'string' &&
    o.iv.length >= 12 &&
    o.iv.length <= 40 &&
    typeof o.ct === 'string' &&
    o.ct.length >= 20
  );
}
