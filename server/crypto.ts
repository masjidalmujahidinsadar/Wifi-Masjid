import crypto from 'node:crypto';
import { deleteExpiredE2EESessions, loadE2EESession, saveE2EESession } from './db.ts';

const HKDF_INFO = Buffer.from('masjid-wifi-e2ee-v1', 'utf8');
const SESSION_TTL_MS = 15 * 60 * 1000;
const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

interface E2EESession {
  id: string;
  aesKey: Buffer;
  fingerprint: string;
  createdAt: number;
  expiresAt: number;
}

const e2eeSessions = new Map<string, E2EESession>();
const revokedAdminTokens = new Set<string>();
const adminSigningSecret: Buffer = process.env.SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest()
  : crypto.randomBytes(32);

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [id, session] of e2eeSessions.entries()) {
    if (session.expiresAt <= now) {
      e2eeSessions.delete(id);
    }
  }
  deleteExpiredE2EESessions(now);
}

export function createE2EESession(clientPublicKeyBase64: string): {
  sessionId: string;
  serverPublicKey: string;
  salt: string;
  fingerprint: string;
  expiresAt: number;
} {
  pruneExpiredSessions();

  const clientPubKey = Buffer.from(clientPublicKeyBase64, 'base64');
  if (clientPubKey.length !== 65 || clientPubKey[0] !== 0x04) {
    throw new Error('Invalid client ECDH public key format');
  }

  const serverEcdh = crypto.createECDH('prime256v1');
  serverEcdh.generateKeys();

  const sharedSecret = serverEcdh.computeSecret(clientPubKey);
  const salt = crypto.randomBytes(16);
  const derivedRaw = crypto.hkdfSync('sha256', sharedSecret, salt, HKDF_INFO, 32);
  const aesKey = Buffer.from(derivedRaw);

  const serverPubKey = serverEcdh.getPublicKey();
  const fingerprint = crypto
    .createHash('sha256')
    .update(aesKey)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();

  const sessionId = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  e2eeSessions.set(sessionId, {
    id: sessionId,
    aesKey,
    fingerprint,
    createdAt: now,
    expiresAt,
  });
  saveE2EESession({
    id: sessionId,
    aesKeyB64: aesKey.toString('base64'),
    fingerprint,
    createdAt: now,
    expiresAt,
  });

  return {
    sessionId,
    serverPublicKey: serverPubKey.toString('base64'),
    salt: salt.toString('base64'),
    fingerprint,
    expiresAt,
  };
}

export function getE2EESession(sessionId: string): E2EESession | null {
  pruneExpiredSessions();
  let session = e2eeSessions.get(sessionId);
  if (!session) {
    const dbRow = loadE2EESession(sessionId);
    if (dbRow && dbRow.expires_at > Date.now()) {
      session = {
        id: dbRow.id,
        aesKey: Buffer.from(dbRow.aes_key_b64, 'base64'),
        fingerprint: dbRow.fingerprint,
        createdAt: dbRow.created_at,
        expiresAt: dbRow.expires_at,
      };
      e2eeSessions.set(sessionId, session);
    }
  }
  if (!session || session.expiresAt <= Date.now()) {
    e2eeSessions.delete(sessionId);
    return null;
  }
  return session;
}

export function encryptEnvelope(
  session: E2EESession,
  data: unknown
): { iv: string; payload: string; fingerprint: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', session.aesKey, iv);
  const plaintext = Buffer.from(JSON.stringify(data), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const combined = Buffer.concat([encrypted, authTag]);

  return {
    iv: iv.toString('base64'),
    payload: combined.toString('base64'),
    fingerprint: session.fingerprint,
  };
}

export function decryptEnvelope<T>(
  session: E2EESession,
  ivBase64: string,
  payloadBase64: string
): T {
  const iv = Buffer.from(ivBase64, 'base64');
  const combined = Buffer.from(payloadBase64, 'base64');

  if (iv.length !== 12 || combined.length < 17) {
    throw new Error('Malformed encrypted payload');
  }

  const authTag = combined.subarray(combined.length - 16);
  const ciphertext = combined.subarray(0, combined.length - 16);

  const decipher = crypto.createDecipheriv('aes-256-gcm', session.aesKey, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}

export function hashPasscode(passcode: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPasscodeHash(passcode: string, expectedHash: string, salt: string): boolean {
  const { hash } = hashPasscode(passcode, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyEnvPasscode(input: string, envPasscode: string): boolean {
  const inputHash = crypto.createHash('sha256').update(input).digest();
  const envHash = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(inputHash, envHash);
}

export function issueAdminToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + ADMIN_TOKEN_TTL_MS;
  const payloadObj = {
    jti: crypto.randomUUID(),
    iat: now,
    exp: expiresAt,
    role: 'admin',
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', adminSigningSecret)
    .update(payloadB64)
    .digest('base64url');

  return { token: `${payloadB64}.${sig}`, expiresAt };
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) return false;
  if (revokedAdminTokens.has(token)) return false;

  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', adminSigningSecret)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      exp?: number;
      role?: string;
    };
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number') return false;
    return parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function revokeAdminToken(token: string): void {
  revokedAdminTokens.add(token);
}
