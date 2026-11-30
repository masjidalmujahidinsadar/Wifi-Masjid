import { gcm } from '@noble/ciphers/aes.js';
import { p256 } from '@noble/curves/nist.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

export interface ClientE2EESession {
  sessionId: string;
  aesKey: CryptoKey | Uint8Array;
  fingerprint: string;
  expiresAt: number;
  mode: 'webcrypto' | 'noble';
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

function getRandomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

const HKDF_INFO = new TextEncoder().encode('masjid-wifi-e2ee-v1');

interface HandshakePayload {
  sessionId: string;
  serverPublicKey: string;
  salt: string;
  fingerprint: string;
  expiresAt: number;
}

async function performHandshakeRequest(clientPublicKey: string): Promise<HandshakePayload> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch('/api/crypto/handshake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientPublicKey }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Backend API enkripsi (/api/crypto/handshake) tidak tersedia di domain ini. Pastikan mengakses portal melalui server Node.js/Cloud Run aktif.'
        );
      }

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Gagal membangun saluran enkripsi (HTTP ${res.status}).`);
      }

      return (await res.json()) as HandshakePayload;
    } catch (err) {
      lastError =
        err instanceof Error
          ? err
          : new Error('Koneksi ke server enkripsi gagal. Periksa jaringan WiFi Anda.');
      if (attempt === 0 && !lastError.message.includes('Backend API')) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError ?? new Error('Gagal menginisialisasi enkripsi end-to-end.');
}

async function initViaWebCrypto(): Promise<ClientE2EESession> {
  const clientKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const clientRawPub = await crypto.subtle.exportKey('raw', clientKeyPair.publicKey);
  const clientPublicKey = uint8ToBase64(new Uint8Array(clientRawPub));
  const data = await performHandshakeRequest(clientPublicKey);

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
    mode: 'webcrypto',
  };
}

async function initViaNoble(): Promise<ClientE2EESession> {
  const secretKey = p256.utils.randomSecretKey();
  const publicKeyBytes = p256.getPublicKey(secretKey, false);
  const clientPublicKey = uint8ToBase64(publicKeyBytes);
  const data = await performHandshakeRequest(clientPublicKey);

  const serverPubBytes = base64ToUint8(data.serverPublicKey);
  const sharedUncompressed = p256.getSharedSecret(secretKey, serverPubBytes, false);
  const sharedSecretX = sharedUncompressed.subarray(1, 33);
  const saltBytes = base64ToUint8(data.salt);
  const aesKeyBytes = hkdf(sha256, sharedSecretX, saltBytes, HKDF_INFO, 32);

  return {
    sessionId: data.sessionId,
    aesKey: aesKeyBytes,
    fingerprint: data.fingerprint,
    expiresAt: data.expiresAt,
    mode: 'noble',
  };
}

export async function initE2EESession(): Promise<ClientE2EESession> {
  const hasWebCrypto =
    typeof window !== 'undefined' &&
    Boolean(window.crypto?.subtle) &&
    typeof window.crypto.subtle.deriveKey === 'function';

  if (hasWebCrypto) {
    try {
      return await initViaWebCrypto();
    } catch (err) {
      // If network/API itself failed, surface that directly instead of retrying handshake needlessly
      if (
        err instanceof Error &&
        (err.message.includes('Backend API') || err.message.includes('HTTP '))
      ) {
        throw err;
      }
      // Otherwise (e.g. Safari/WebView HKDF or SubtleCrypto quirk), fall back to pure-JS P-256 + AES-GCM
      return initViaNoble();
    }
  }

  return initViaNoble();
}

export async function encryptPayload(
  session: ClientE2EESession,
  data: unknown
): Promise<{ sessionId: string; iv: string; payload: string }> {
  const iv = getRandomBytes(12);
  const encoded = new TextEncoder().encode(JSON.stringify(data));

  if (session.mode === 'webcrypto' && session.aesKey instanceof CryptoKey) {
    const encryptedBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      session.aesKey,
      encoded
    );
    return {
      sessionId: session.sessionId,
      iv: uint8ToBase64(iv),
      payload: uint8ToBase64(new Uint8Array(encryptedBuffer)),
    };
  }

  const keyBytes = session.aesKey as Uint8Array;
  const ciphertext = gcm(keyBytes, iv).encrypt(encoded);
  return {
    sessionId: session.sessionId,
    iv: uint8ToBase64(iv),
    payload: uint8ToBase64(ciphertext),
  };
}

export async function decryptPayload<T>(
  session: ClientE2EESession,
  ivBase64: string,
  payloadBase64: string
): Promise<T> {
  const iv = base64ToUint8(ivBase64);
  const encryptedBytes = base64ToUint8(payloadBase64);

  if (session.mode === 'webcrypto' && session.aesKey instanceof CryptoKey) {
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      session.aesKey,
      encryptedBytes
    );
    const text = new TextDecoder().decode(decryptedBuffer);
    return JSON.parse(text) as T;
  }

  const keyBytes = session.aesKey as Uint8Array;
  const decryptedBytes = gcm(keyBytes, iv).decrypt(encryptedBytes);
  const text = new TextDecoder().decode(decryptedBytes);
  return JSON.parse(text) as T;
}
