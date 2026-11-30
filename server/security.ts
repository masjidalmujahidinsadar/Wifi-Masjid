import { insertSecurityAlert, type SecurityAlertRow } from './db.ts';

interface AttemptBucket {
  timestamps: number[];
  failedCount: number;
}

const attemptStore = new Map<string, AttemptBucket>();
const WINDOW_MS = 120_000;
const MAX_ATTEMPTS_PER_WINDOW = 6;

function pruneBucket(key: string): AttemptBucket {
  const now = Date.now();
  const existing = attemptStore.get(key) ?? { timestamps: [], failedCount: 0 };
  existing.timestamps = existing.timestamps.filter((t) => now - t < WINDOW_MS);
  if (existing.timestamps.length === 0) {
    existing.failedCount = 0;
  }
  attemptStore.set(key, existing);
  return existing;
}

export function checkRateLimitAndRecord(
  deviceId: string,
  ipAddress: string
): { allowed: boolean; alert: SecurityAlertRow | null } {
  const key = `${ipAddress}::${deviceId}`;
  const bucket = pruneBucket(key);
  bucket.timestamps.push(Date.now());
  attemptStore.set(key, bucket);

  if (bucket.timestamps.length > MAX_ATTEMPTS_PER_WINDOW) {
    const alert = insertSecurityAlert({
      alertType: 'rate_limit',
      severity: 'high',
      deviceId,
      ipAddress,
      message: `Percobaan verifikasi berulang (${bucket.timestamps.length}x dalam 2 menit) terdeteksi dari perangkat ${deviceId}.`,
    });
    return { allowed: false, alert };
  }

  return { allowed: true, alert: null };
}

export function recordFailedAttempt(deviceId: string, ipAddress: string, reason: string): SecurityAlertRow | null {
  const key = `${ipAddress}::${deviceId}`;
  const bucket = pruneBucket(key);
  bucket.failedCount += 1;
  attemptStore.set(key, bucket);

  if (bucket.failedCount >= 3) {
    return insertSecurityAlert({
      alertType: 'repeated_failure',
      severity: 'medium',
      deviceId,
      ipAddress,
      message: `Perangkat ${deviceId} gagal verifikasi ${bucket.failedCount}x berturut-turut (${reason}).`,
    });
  }

  return null;
}

export function hasSuspiciousInputPattern(value: string): boolean {
  if (value.length > 220) return true;
  return /(<script|javascript:|onerror=|onload=|\bUNION\b\s+\bSELECT\b|\{\s*"\$gt")/i.test(value);
}
