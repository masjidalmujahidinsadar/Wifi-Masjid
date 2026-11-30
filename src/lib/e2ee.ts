export interface ClientE2EESession {
  sessionId: string;
  aesKey: CryptoKey;
  fingerprint: string;
  expiresAt: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const HKDF_INFO = new TextEncoder().encode('masjid-wifi-e2ee-v1');

export async function initE2EESession(): Promise<ClientE2EESession> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Web Crypto API membutuhkan koneksi aman (HTTPS) untuk enkripsi end-to-end.');
  }

  const clientKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const clientRawPub = await crypto.subtle.exportKey('raw', clientKeyPair.publicKey);
  const clientPublicKey = uint8ToBase64(new Uint8Array(clientRawPub));

  const res = await fetch('/api/crypto/handshake', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientPublicKey }),
  });

  if (!res.ok) {
    throw new Error('Gagal membangun saluran enkripsi end-to-end.');
  }

  const data = (await res.json()) as {
    sessionId: string;
    serverPublicKey: string;
    salt: string;
    fingerprint: string;
    expiresAt: number;
  };

  const serverPubBytes = base64ToUint8(data.serverPublicKey);
  const serverPublicKey = await crypto.subtle.importKey(
    'raw',
    serverPubBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: serverPublicKey },
    clientKeyPair.privateKey,
    256
  );

  const baseKey = await crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
  const saltBytes = base64ToUint8(data.salt);

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: saltBytes,
      info: HKDF_INFO,
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  return {
    sessionId: data.sessionId,
    aesKey,
    fingerprint: data.fingerprint,
    expiresAt: data.expiresAt,
  };
}

export async function encryptPayload(
  session: ClientE2EESession,
  data: unknown
): Promise<{ sessionId: string; iv: string; payload: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    session.aesKey,
    encoded
  );

  return {
    sessionId: session.sessionId,
    iv: uint8ToBase64(iv),
    payload: uint8ToBase64(new Uint8Array(encryptedBuffer)),
  };
}

export async function decryptPayload<T>(
  session: ClientE2EESession,
  ivBase64: string,
  payloadBase64: string
): Promise<T> {
  const iv = base64ToUint8(ivBase64);
  const encryptedBytes = base64ToUint8(payloadBase64);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    session.aesKey,
    encryptedBytes
  );

  const text = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(text) as T;
}
