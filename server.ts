import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';
import {
  createE2EESession,
  decryptEnvelope,
  encryptEnvelope,
  getE2EESession,
  hashPasscode,
  issueAdminToken,
  revokeAdminToken,
  verifyAdminToken,
  verifyEnvPasscode,
  verifyPasscodeHash,
} from './server/crypto.ts';
import {
  blockDevice,
  clearAllUserDeviceData,
  deleteDeviceLogById,
  deleteMosqueActivity,
  deleteUserDeviceData,
  disconnectWifiSession,
  findActiveBlock,
  findActiveWifiSessions,
  getAdminAuth,
  getDashboardStats,
  getDefaultMediaUrls,
  getPortalSettings,
  getTrafficSnapshots,
  getWifiSessionByDevice,
  incrementDeviceTraffic,
  incrementWifiSessionUsage,
  insertDeviceLog,
  insertMosqueActivity,
  insertSecurityAlert,
  listBlockedDevices,
  listDeviceLogs,
  listMosqueActivities,
  listSecurityAlerts,
  listWifiSessions,
  recordTrafficPoint,
  resetWifiSession,
  resolveAllSecurityAlerts,
  resolveSecurityAlert,
  setAdminAuthIfUnclaimed,
  unblockDevice,
  updatePortalMedia,
  updatePortalSettings,
  upsertActiveWifiSession,
  type PortalSettings,
  type WifiSessionRow,
} from './server/db.ts';
import {
  checkRateLimitAndRecord,
  hasSuspiciousInputPattern,
  recordFailedAttempt,
} from './server/security.ts';
import {
  clearMasjidChannelCache,
  fetchMasjidChannelStats,
  isYouTubeApiConfigured,
} from './server/youtube.ts';

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || '0.0.0.0';
}

function sanitizeText(value: unknown, maxLen = 160): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  if (email.length < 5 || email.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeMediaUrl(rawUrl: string): boolean {
  if (
    rawUrl.startsWith('/src/assets/images/') ||
    rawUrl.startsWith('/assets/aistudio/') ||
    rawUrl.startsWith('/api/portal/media/')
  ) {
    return !rawUrl.includes('..') && /^\/[a-zA-Z0-9/_.-]+$/.test(rawUrl);
  }
  return isSafeHttpUrl(rawUrl);
}

const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

function detectImageTypeFromBuffer(buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau telah berakhir.' });
    return;
  }
  next();
}

async function triggerRouterDisconnectWebhook(params: {
  deviceId: string;
  ipAddress: string;
  deviceName: string;
  reason: string;
}): Promise<void> {
  const webhookUrl = process.env.ROUTER_DISCONNECT_WEBHOOK_URL?.trim();
  if (!webhookUrl || !isSafeHttpUrl(webhookUrl)) return;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const secret = process.env.ROUTER_WEBHOOK_SECRET?.trim();
  if (secret) {
    headers.Authorization = `Bearer ${secret}`;
  }

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        event: 'disconnect_wifi',
        deviceId: params.deviceId,
        ipAddress: params.ipAddress,
        deviceName: params.deviceName,
        reason: params.reason,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-blocking router notification
  }
}

function enforceSessionLimitsIfNeeded(
  sessionRow: WifiSessionRow,
  settings: PortalSettings
): { exceeded: boolean; reason: string | null } {
  if (sessionRow.status !== 'active' || settings.auto_disconnect_on_limit !== 1) {
    return { exceeded: false, reason: null };
  }

  const usedMb = sessionRow.used_kb / 1024;
  const elapsedMinutes = Math.max(0, (Date.now() - Date.parse(sessionRow.started_at)) / 60_000);

  let exceedReason: string | null = null;
  if (settings.wifi_quota_mb > 0 && usedMb >= settings.wifi_quota_mb) {
    exceedReason = `Batas kuota WiFi (${settings.wifi_quota_mb} MB) telah terlewati.`;
  } else if (settings.wifi_session_minutes > 0 && elapsedMinutes >= settings.wifi_session_minutes) {
    exceedReason = `Batas durasi sesi WiFi (${settings.wifi_session_minutes} menit) telah berakhir.`;
  }

  if (!exceedReason) {
    return { exceeded: false, reason: null };
  }

  disconnectWifiSession(sessionRow.device_id, 'limit_exceeded', exceedReason);
  blockDevice({
    deviceId: sessionRow.device_id,
    ipAddress: sessionRow.ip_address,
    deviceName: sessionRow.device_name,
    reason: exceedReason,
    blockedBy: 'Sistem Batas Otomatis',
  });
  insertDeviceLog({
    deviceId: sessionRow.device_id,
    deviceName: sessionRow.device_name,
    userAgent: 'System Quota Guard',
    ipAddress: sessionRow.ip_address,
    youtubeInput: sessionRow.youtube_channel_title || '-',
    youtubeChannelId: null,
    youtubeChannelTitle: sessionRow.youtube_channel_title,
    verificationMethod: 'quota_enforcer',
    e2eeVerified: true,
    e2eeFingerprint: null,
    status: 'blocked',
    reason: `Jaringan diputus otomatis: ${exceedReason}`,
    trafficKb: 0,
  });
  insertSecurityAlert({
    alertType: 'quota_exceeded',
    severity: 'medium',
    deviceId: sessionRow.device_id,
    ipAddress: sessionRow.ip_address,
    message: `WiFi perangkat ${sessionRow.device_name} (${sessionRow.device_id}) diputus otomatis: ${exceedReason}`,
  });
  recordTrafficPoint({ verifiedDelta: 0, blockedDelta: 1, bandwidthMbDelta: 0 });
  void triggerRouterDisconnectWebhook({
    deviceId: sessionRow.device_id,
    ipAddress: sessionRow.ip_address,
    deviceName: sessionRow.device_name,
    reason: exceedReason,
  });

  return { exceeded: true, reason: exceedReason };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  const jsonDefault = express.json({ limit: '100kb' });
  const jsonUpload = express.json({ limit: '4mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/admin/media/upload') {
      jsonUpload(req, res, next);
    } else {
      jsonDefault(req, res, next);
    }
  });

  // 1. E2EE ECDH P-256 Handshake
  app.post('/api/crypto/handshake', (req, res) => {
    const clientPublicKey = typeof req.body?.clientPublicKey === 'string' ? req.body.clientPublicKey : '';
    if (!clientPublicKey) {
      res.status(400).json({ error: 'Kunci publik klien diperlukan untuk enkripsi end-to-end.' });
      return;
    }
    try {
      const handshake = createE2EESession(clientPublicKey);
      res.json(handshake);
    } catch {
      const ipAddress = getClientIp(req);
      insertSecurityAlert({
        alertType: 'e2ee_tamper',
        severity: 'high',
        deviceId: 'unknown',
        ipAddress,
        message: 'Permintaan handshake E2EE menggunakan format kunci publik yang tidak valid.',
      });
      res.status(400).json({ error: 'Format kunci publik ECDH tidak valid.' });
    }
  });

  // 2. Public Portal Info (Never returns WiFi password)
  app.get('/api/portal/public', async (req, res) => {
    const settings = getPortalSettings();
    const deviceId = sanitizeText(req.query.deviceId, 80);
    const ipAddress = getClientIp(req);
    let activeBlock = deviceId ? findActiveBlock(deviceId, ipAddress) : null;

    if (!activeBlock && deviceId) {
      const existingSession = getWifiSessionByDevice(deviceId);
      if (existingSession) {
        const limitCheck = enforceSessionLimitsIfNeeded(existingSession, settings);
        if (limitCheck.exceeded) {
          activeBlock = findActiveBlock(deviceId, ipAddress);
        }
      }
    }

    const channelStats = await fetchMasjidChannelStats(
      settings.youtube_channel_id,
      settings.youtube_channel_name,
      settings.youtube_handle
    );

    res.json({
      masjidName: settings.masjid_name,
      invitationHeadline: settings.invitation_headline,
      invitationBody: settings.invitation_body,
      youtubeChannelName: channelStats.title || settings.youtube_channel_name,
      youtubeHandle: channelStats.customUrl || settings.youtube_handle,
      youtubeChannelId: settings.youtube_channel_id,
      youtubeChannelUrl: settings.youtube_channel_url,
      instagramHandle: settings.instagram_handle,
      instagramUrl: settings.instagram_url,
      subscriberCount: channelStats.subscriberCount,
      videoCount: channelStats.videoCount,
      apiConfigured: isYouTubeApiConfigured(),
      sandboxMode: settings.sandbox_mode === 1,
      ssidPreview: settings.wifi_ssid,
      heroImageUrl: settings.hero_image_url,
      logoImageUrl: settings.logo_image_url,
      activities: listMosqueActivities(),
      donation: {
        headline: settings.donation_headline,
        description: settings.donation_description,
        bankName: settings.donation_bank_name,
        accountNumber: settings.donation_account_number,
        accountHolder: settings.donation_account_holder,
        qrisImageUrl: settings.donation_qris_url,
        contact: settings.donation_contact,
      },
      wifiQuotaMb: settings.wifi_quota_mb,
      wifiSessionMinutes: settings.wifi_session_minutes,
      autoDisconnectOnLimit: settings.auto_disconnect_on_limit === 1,
      isBlocked: Boolean(activeBlock),
      blockReason: activeBlock?.reason ?? null,
    });
  });

  // 2b. Serve uploaded portal images safely with path confinement
  app.get('/api/portal/media/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^(hero|logo|qris)-[a-f0-9-]+\.(png|jpg|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolvedPath = path.resolve(uploadsDir, filename);
    if (!resolvedPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolvedPath);
  });

  // 3. Email Verification & E2EE WiFi Password Reveal
  app.post('/api/portal/verify-subscribe', async (req, res) => {
    const ipAddress = getClientIp(req);
    const userAgent = sanitizeText(req.headers['user-agent'], 220) || 'Unknown Browser';
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const iv = typeof req.body?.iv === 'string' ? req.body.iv : '';
    const payload = typeof req.body?.payload === 'string' ? req.body.payload : '';

    const session = getE2EESession(sessionId);
    if (!session) {
      insertSecurityAlert({
        alertType: 'e2ee_tamper',
        severity: 'high',
        deviceId: 'unknown',
        ipAddress,
        message: 'Sesi E2EE tidak ditemukan atau kedaluwarsa saat verifikasi akses WiFi.',
      });
      res.status(401).json({ error: 'Sesi enkripsi end-to-end kedaluwarsa. Muat ulang sesi aman.' });
      return;
    }

    let decrypted: {
      deviceId?: string;
      deviceName?: string;
      email?: string;
      youtubeInput?: string;
      confirmedSubscribeClick?: boolean;
    };

    try {
      decrypted = decryptEnvelope(session, iv, payload);
    } catch {
      insertSecurityAlert({
        alertType: 'e2ee_tamper',
        severity: 'high',
        deviceId: 'unknown',
        ipAddress,
        message: 'Integritas paket terenkripsi (AES-GCM Auth Tag) gagal diverifikasi.',
      });
      res.status(400).json({ error: 'Dekripsi data end-to-end gagal. Muat ulang halaman dan coba lagi.' });
      return;
    }

    const deviceId = sanitizeText(decrypted.deviceId, 80) || `dev-${ipAddress}`;
    const deviceName = sanitizeText(decrypted.deviceName, 80) || 'Perangkat Jamaah';
    const emailInput = sanitizeText(decrypted.email ?? decrypted.youtubeInput, 180).toLowerCase();

    // Check suspicious input injection patterns
    if (hasSuspiciousInputPattern(emailInput) || hasSuspiciousInputPattern(deviceName)) {
      insertDeviceLog({
        deviceId,
        deviceName,
        userAgent,
        ipAddress,
        youtubeInput: emailInput.slice(0, 80),
        youtubeChannelId: null,
        youtubeChannelTitle: null,
        verificationMethod: 'email_verification',
        e2eeVerified: true,
        e2eeFingerprint: session.fingerprint,
        status: 'suspicious',
        reason: 'Pola input mencurigakan terdeteksi pada formulir verifikasi email.',
      });
      insertSecurityAlert({
        alertType: 'invalid_input',
        severity: 'high',
        deviceId,
        ipAddress,
        message: `Input mencurigakan dikirim dari perangkat ${deviceName} (${deviceId}).`,
      });
      recordTrafficPoint({ verifiedDelta: 0, blockedDelta: 1, bandwidthMbDelta: 0.05 });

      const encryptedResponse = encryptEnvelope(session, {
        verified: false,
        outcome: 'suspicious',
        message: 'Permintaan ditolak karena pola input tidak diizinkan.',
      });
      res.status(400).json(encryptedResponse);
      return;
    }

    // Check manual blocklist
    const activeBlock = findActiveBlock(deviceId, ipAddress);
    if (activeBlock) {
      insertDeviceLog({
        deviceId,
        deviceName,
        userAgent,
        ipAddress,
        youtubeInput: emailInput,
        youtubeChannelId: null,
        youtubeChannelTitle: null,
        verificationMethod: 'email_verification',
        e2eeVerified: true,
        e2eeFingerprint: session.fingerprint,
        status: 'blocked',
        reason: `Akses ditolak: ${activeBlock.reason}`,
      });
      insertSecurityAlert({
        alertType: 'blocked_attempt',
        severity: 'high',
        deviceId,
        ipAddress,
        message: `Perangkat terblokir (${deviceName} / ${deviceId}) mencoba mengakses WiFi kembali.`,
      });
      recordTrafficPoint({ verifiedDelta: 0, blockedDelta: 1, bandwidthMbDelta: 0.02 });

      const encryptedResponse = encryptEnvelope(session, {
        verified: false,
        outcome: 'blocked',
        message: `Perangkat ini diblokir oleh admin masjid: ${activeBlock.reason}`,
      });
      res.status(403).json(encryptedResponse);
      return;
    }

    // Check rate limiter
    const rateCheck = checkRateLimitAndRecord(deviceId, ipAddress);
    if (!rateCheck.allowed) {
      insertDeviceLog({
        deviceId,
        deviceName,
        userAgent,
        ipAddress,
        youtubeInput: emailInput,
        youtubeChannelId: null,
        youtubeChannelTitle: null,
        verificationMethod: 'email_verification',
        e2eeVerified: true,
        e2eeFingerprint: session.fingerprint,
        status: 'suspicious',
        reason: 'Batas frekuensi permintaan verifikasi terlampaui.',
      });
      recordTrafficPoint({ verifiedDelta: 0, blockedDelta: 1, bandwidthMbDelta: 0.03 });

      const encryptedResponse = encryptEnvelope(session, {
        verified: false,
        outcome: 'rate_limited',
        message: 'Terlalu banyak percobaan verifikasi dalam waktu singkat. Silakan tunggu 2 menit.',
      });
      res.status(429).json(encryptedResponse);
      return;
    }

    if (!isValidEmail(emailInput)) {
      insertDeviceLog({
        deviceId,
        deviceName,
        userAgent,
        ipAddress,
        youtubeInput: emailInput || '-',
        youtubeChannelId: null,
        youtubeChannelTitle: emailInput || null,
        verificationMethod: 'email_verification',
        e2eeVerified: true,
        e2eeFingerprint: session.fingerprint,
        status: 'denied',
        reason: 'Format alamat email tidak valid.',
      });
      recordFailedAttempt(deviceId, ipAddress, 'invalid_email');
      recordTrafficPoint({ verifiedDelta: 0, blockedDelta: 0, bandwidthMbDelta: 0.05 });

      const encryptedResponse = encryptEnvelope(session, {
        verified: false,
        outcome: 'invalid_email',
        message: 'Masukkan alamat email yang valid (contoh: nama@gmail.com).',
      });
      res.status(400).json(encryptedResponse);
      return;
    }

    const settings = getPortalSettings();
    const log = insertDeviceLog({
      deviceId,
      deviceName,
      userAgent,
      ipAddress,
      youtubeInput: emailInput,
      youtubeChannelId: null,
      youtubeChannelTitle: emailInput,
      verificationMethod: 'email_verification',
      e2eeVerified: true,
      e2eeFingerprint: session.fingerprint,
      status: 'granted',
      reason: 'Verifikasi email jamaah berhasil.',
      trafficKb: 48,
    });

    const wifiSession = upsertActiveWifiSession({
      deviceId,
      deviceName,
      ipAddress,
      youtubeChannelTitle: emailInput,
      quotaLimitMb: settings.wifi_quota_mb,
      sessionLimitMinutes: settings.wifi_session_minutes,
    });

    const limitCheck = enforceSessionLimitsIfNeeded(wifiSession, settings);
    if (limitCheck.exceeded && limitCheck.reason) {
      const encryptedResponse = encryptEnvelope(session, {
        verified: false,
        outcome: 'blocked',
        message: `Akses WiFi diputus: ${limitCheck.reason}`,
      });
      res.status(403).json(encryptedResponse);
      return;
    }

    recordTrafficPoint({ verifiedDelta: 1, blockedDelta: 0, bandwidthMbDelta: 1.8 });

    const wifiQrString = `WIFI:T:WPA;S:${settings.wifi_ssid};P:${settings.wifi_password};;`;
    const encryptedResponse = encryptEnvelope(session, {
      verified: true,
      outcome: 'verified',
      message: 'Email terverifikasi. Password WiFi siap digunakan.',
      verificationMethod: 'email_verification',
      userChannelTitle: emailInput,
      ssid: settings.wifi_ssid,
      wifiPassword: settings.wifi_password,
      wifiQrString,
      logId: log.id,
      e2eeFingerprint: session.fingerprint,
      quotaLimitMb: settings.wifi_quota_mb,
      sessionLimitMinutes: settings.wifi_session_minutes,
      usedKb: wifiSession.used_kb,
      startedAt: wifiSession.started_at,
    });

    res.json(encryptedResponse);
  });

  // 4. Connected Device Traffic Heartbeat & Automatic Quota Cutoff
  app.post('/api/portal/heartbeat', (req, res) => {
    const deviceId = sanitizeText(req.body?.deviceId, 80);
    const ipAddress = getClientIp(req);
    if (!deviceId) {
      res.status(400).json({ ok: false });
      return;
    }
    const activeBlock = findActiveBlock(deviceId, ipAddress);
    if (activeBlock) {
      res.status(403).json({ ok: false, blocked: true, disconnected: true, reason: activeBlock.reason });
      return;
    }

    const settings = getPortalSettings();
    const existingSession = getWifiSessionByDevice(deviceId);
    if (existingSession && existingSession.status !== 'active') {
      res.status(403).json({
        ok: false,
        blocked: true,
        disconnected: true,
        reason: existingSession.disconnect_reason || 'Sesi WiFi Anda telah diputus.',
      });
      return;
    }

    incrementDeviceTraffic(deviceId, 256);
    const updatedSession = incrementWifiSessionUsage(deviceId, 256);
    recordTrafficPoint({ verifiedDelta: 0, blockedDelta: 0, bandwidthMbDelta: 0.25 });

    if (updatedSession) {
      const limitCheck = enforceSessionLimitsIfNeeded(updatedSession, settings);
      if (limitCheck.exceeded) {
        res.status(403).json({
          ok: false,
          blocked: true,
          disconnected: true,
          reason: limitCheck.reason,
        });
        return;
      }
      const elapsedMinutes = Math.max(
        0,
        Math.floor((Date.now() - Date.parse(updatedSession.started_at)) / 60_000)
      );
      res.json({
        ok: true,
        usedKb: updatedSession.used_kb,
        quotaLimitMb: settings.wifi_quota_mb,
        elapsedMinutes,
        sessionLimitMinutes: settings.wifi_session_minutes,
      });
      return;
    }

    res.json({ ok: true });
  });

  // 5. Admin Authentication Routes
  app.get('/api/admin/auth/status', (_req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const dbAuth = getAdminAuth();
    res.json({
      envConfigured,
      requiresSetup: !envConfigured && !dbAuth,
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(409).json({ error: 'Kata sandi admin sudah dikonfigurasi melalui Environment Secrets.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'Kata sandi atau PIN admin minimal 4 karakter.' });
      return;
    }
    const { hash, salt } = hashPasscode(passcode);
    const created = setAdminAuthIfUnclaimed(hash, salt);
    if (!created) {
      res.status(409).json({ error: 'Akun admin sudah diklaim sebelumnya. Silakan login.' });
      return;
    }
    const { token, expiresAt } = issueAdminToken();
    res.json({ token, expiresAt });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const ipAddress = getClientIp(req);
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Masukkan kata sandi atau PIN admin.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!verifyEnvPasscode(passcode, envPasscode)) {
        insertSecurityAlert({
          alertType: 'admin_auth_fail',
          severity: 'high',
          deviceId: 'admin-portal',
          ipAddress,
          message: 'Percobaan login Dashboard Admin gagal (kata sandi salah).',
        });
        res.status(401).json({ error: 'Kata sandi atau PIN admin tidak sesuai.' });
        return;
      }
      const { token, expiresAt } = issueAdminToken();
      res.json({ token, expiresAt });
      return;
    }

    const dbAuth = getAdminAuth();
    if (!dbAuth) {
      res.status(409).json({ error: 'Kata sandi admin belum dibuat. Silakan lakukan setup awal.' });
      return;
    }

    if (!verifyPasscodeHash(passcode, dbAuth.password_hash, dbAuth.salt)) {
      insertSecurityAlert({
        alertType: 'admin_auth_fail',
        severity: 'high',
        deviceId: 'admin-portal',
        ipAddress,
        message: 'Percobaan login Dashboard Admin gagal (kata sandi salah).',
      });
      res.status(401).json({ error: 'Kata sandi atau PIN admin tidak sesuai.' });
      return;
    }

    const { token, expiresAt } = issueAdminToken();
    res.json({ token, expiresAt });
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) revokeAdminToken(token);
    res.json({ ok: true });
  });

  // 6. Protected Admin Dashboard & Control Panel Routes
  app.get('/api/admin/dashboard', requireAdminAuth, async (_req, res) => {
    const settings = getPortalSettings();
    for (const activeSess of findActiveWifiSessions()) {
      enforceSessionLimitsIfNeeded(activeSess, settings);
    }

    const stats = getDashboardStats();
    const traffic = getTrafficSnapshots(12);
    const logs = listDeviceLogs(120);
    const blocked = listBlockedDevices();
    const alerts = listSecurityAlerts(60);
    const sessions = listWifiSessions(80);
    const channelStats = await fetchMasjidChannelStats(
      settings.youtube_channel_id,
      settings.youtube_channel_name,
      settings.youtube_handle
    );

    res.json({
      stats,
      traffic,
      logs,
      blocked,
      alerts,
      sessions,
      settings,
      activities: listMosqueActivities(),
      apiConfigured: isYouTubeApiConfigured(),
      youtubeApiStatus: {
        fetchedFromApi: channelStats.fetchedFromApi,
        apiStatusMessage: channelStats.apiStatusMessage,
      },
    });
  });

  app.post('/api/admin/sessions/disconnect', requireAdminAuth, (req, res) => {
    const deviceId = sanitizeText(req.body?.deviceId, 80);
    const reason =
      sanitizeText(req.body?.reason, 180) || 'Jaringan WiFi diputus oleh Admin Masjid.';
    if (!deviceId) {
      res.status(400).json({ error: 'ID perangkat wajib diisi.' });
      return;
    }

    const existingSession = getWifiSessionByDevice(deviceId);
    const deviceName = existingSession?.device_name || sanitizeText(req.body?.deviceName, 80) || deviceId;
    const ipAddress = existingSession?.ip_address || sanitizeText(req.body?.ipAddress, 60) || '0.0.0.0';

    const updated = disconnectWifiSession(deviceId, 'disconnected', reason);
    blockDevice({
      deviceId,
      ipAddress,
      deviceName,
      reason,
      blockedBy: 'Admin Masjid (Putus Jaringan)',
    });
    insertDeviceLog({
      deviceId,
      deviceName,
      userAgent: 'Admin Session Control',
      ipAddress,
      youtubeInput: existingSession?.youtube_channel_title || '-',
      youtubeChannelId: null,
      youtubeChannelTitle: existingSession?.youtube_channel_title ?? null,
      verificationMethod: 'manual_disconnect',
      e2eeVerified: true,
      e2eeFingerprint: null,
      status: 'blocked',
      reason: `Jaringan diputus oleh Admin: ${reason}`,
      trafficKb: 0,
    });
    void triggerRouterDisconnectWebhook({
      deviceId,
      ipAddress,
      deviceName,
      reason,
    });

    res.json({ ok: true, session: updated });
  });

  app.post('/api/admin/sessions/reset', requireAdminAuth, (req, res) => {
    const deviceId = sanitizeText(req.body?.deviceId, 80);
    if (!deviceId) {
      res.status(400).json({ error: 'ID perangkat wajib diisi.' });
      return;
    }
    const settings = getPortalSettings();
    unblockDevice(deviceId);
    const session = resetWifiSession(
      deviceId,
      settings.wifi_quota_mb,
      settings.wifi_session_minutes
    );
    res.json({ ok: true, session });
  });

  app.post('/api/admin/devices/block', requireAdminAuth, (req, res) => {
    const deviceId = sanitizeText(req.body?.deviceId, 80);
    const ipAddress = sanitizeText(req.body?.ipAddress, 60) || null;
    const deviceName = sanitizeText(req.body?.deviceName, 80) || 'Perangkat Tidak Dikenal';
    const reason = sanitizeText(req.body?.reason, 180) || 'Diblokir secara manual oleh Admin Masjid';

    if (!deviceId) {
      res.status(400).json({ error: 'ID perangkat wajib diisi untuk pemblokiran.' });
      return;
    }

    const record = blockDevice({
      deviceId,
      ipAddress,
      deviceName,
      reason,
      blockedBy: 'Admin Masjid',
    });
    disconnectWifiSession(deviceId, 'disconnected', reason);

    insertDeviceLog({
      deviceId,
      deviceName,
      userAgent: 'Admin Control Panel',
      ipAddress: ipAddress || '0.0.0.0',
      youtubeInput: '-',
      youtubeChannelId: null,
      youtubeChannelTitle: null,
      verificationMethod: 'manual_admin',
      e2eeVerified: true,
      e2eeFingerprint: null,
      status: 'blocked',
      reason: `Diblokir manual: ${reason}`,
      trafficKb: 0,
    });
    void triggerRouterDisconnectWebhook({
      deviceId,
      ipAddress: ipAddress || '0.0.0.0',
      deviceName,
      reason,
    });

    res.json({ blocked: record });
  });

  app.post('/api/admin/devices/unblock', requireAdminAuth, (req, res) => {
    const deviceId = sanitizeText(req.body?.deviceId, 80);
    if (!deviceId) {
      res.status(400).json({ error: 'ID perangkat diperlukan.' });
      return;
    }
    const settings = getPortalSettings();
    const changes = unblockDevice(deviceId);
    resetWifiSession(deviceId, settings.wifi_quota_mb, settings.wifi_session_minutes);
    res.json({ ok: true, unblockedCount: changes });
  });

  app.delete('/api/admin/logs/:id', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID log tidak valid.' });
      return;
    }
    const deleted = deleteDeviceLogById(id);
    if (!deleted) {
      res.status(404).json({ error: 'Data log tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/users/:deviceId', requireAdminAuth, (req, res) => {
    const rawDeviceId = typeof req.params.deviceId === 'string' ? req.params.deviceId : '';
    const deviceId = sanitizeText(rawDeviceId, 80);
    if (!deviceId) {
      res.status(400).json({ error: 'ID perangkat wajib diisi.' });
      return;
    }
    const result = deleteUserDeviceData(deviceId);
    res.json({ ok: true, ...result });
  });

  app.post('/api/admin/users/clear-history', requireAdminAuth, (_req, res) => {
    const result = clearAllUserDeviceData();
    res.json({ ok: true, ...result });
  });

  app.post('/api/admin/alerts/:id/resolve', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID notifikasi tidak valid.' });
      return;
    }
    const ok = resolveSecurityAlert(id);
    res.json({ ok });
  });

  app.post('/api/admin/alerts/resolve-all', requireAdminAuth, (_req, res) => {
    const resolved = resolveAllSecurityAlerts();
    res.json({ ok: true, resolved });
  });

  app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
    const current = getPortalSettings();
    const masjid_name = sanitizeText(req.body?.masjid_name, 80) || current.masjid_name;
    const invitation_headline =
      sanitizeText(req.body?.invitation_headline, 140) || current.invitation_headline;
    const invitation_body = sanitizeText(req.body?.invitation_body, 500) || current.invitation_body;
    const youtube_channel_name =
      sanitizeText(req.body?.youtube_channel_name, 100) || current.youtube_channel_name;
    const youtube_handle = sanitizeText(req.body?.youtube_handle, 80) || current.youtube_handle;
    const youtube_channel_id =
      sanitizeText(req.body?.youtube_channel_id, 60) || current.youtube_channel_id;
    let rawUrl = sanitizeText(req.body?.youtube_channel_url, 240) || current.youtube_channel_url;
    if (rawUrl && !/^https?:\/\//i.test(rawUrl) && rawUrl.includes('youtube.com')) {
      rawUrl = `https://${rawUrl}`;
    }
    if (!isSafeHttpUrl(rawUrl)) {
      res.status(400).json({ error: 'URL Channel YouTube harus diawali https:// atau http://.' });
      return;
    }
    const youtube_channel_url = rawUrl;
    const instagram_handle = sanitizeText(req.body?.instagram_handle, 80) || current.instagram_handle;
    let rawIgUrl = sanitizeText(req.body?.instagram_url, 240) || current.instagram_url;
    if (rawIgUrl && !/^https?:\/\//i.test(rawIgUrl) && rawIgUrl.includes('instagram.com')) {
      rawIgUrl = `https://${rawIgUrl}`;
    }
    if (!isSafeHttpUrl(rawIgUrl)) {
      res.status(400).json({ error: 'URL Instagram harus diawali https:// atau http://.' });
      return;
    }
    const instagram_url = rawIgUrl;
    const wifi_ssid = sanitizeText(req.body?.wifi_ssid, 64) || current.wifi_ssid;
    const wifi_password = sanitizeText(req.body?.wifi_password, 64) || current.wifi_password;
    const rawHeroUrl = sanitizeText(req.body?.hero_image_url, 300) || current.hero_image_url;
    const rawLogoUrl = sanitizeText(req.body?.logo_image_url, 300) || current.logo_image_url;
    if (!isSafeMediaUrl(rawHeroUrl) || !isSafeMediaUrl(rawLogoUrl)) {
      res.status(400).json({ error: 'URL foto atau logo tidak valid.' });
      return;
    }
    const donation_headline =
      sanitizeText(req.body?.donation_headline, 140) || current.donation_headline;
    const donation_description =
      sanitizeText(req.body?.donation_description, 500) || current.donation_description;
    const donation_bank_name =
      sanitizeText(req.body?.donation_bank_name, 100) || current.donation_bank_name;
    const donation_account_number =
      sanitizeText(req.body?.donation_account_number, 60) || current.donation_account_number;
    const donation_account_holder =
      sanitizeText(req.body?.donation_account_holder, 100) || current.donation_account_holder;
    const rawQrisUrl =
      typeof req.body?.donation_qris_url === 'string'
        ? sanitizeText(req.body.donation_qris_url, 300)
        : current.donation_qris_url;
    if (rawQrisUrl && !isSafeMediaUrl(rawQrisUrl)) {
      res.status(400).json({ error: 'URL gambar QRIS donasi tidak valid.' });
      return;
    }
    const donation_contact =
      sanitizeText(req.body?.donation_contact, 120) || current.donation_contact;
    const rawQuotaMb = Number(req.body?.wifi_quota_mb);
    const wifi_quota_mb = Number.isFinite(rawQuotaMb)
      ? Math.min(100000, Math.max(0, Math.round(rawQuotaMb)))
      : current.wifi_quota_mb;
    const rawSessionMin = Number(req.body?.wifi_session_minutes);
    const wifi_session_minutes = Number.isFinite(rawSessionMin)
      ? Math.min(10080, Math.max(0, Math.round(rawSessionMin)))
      : current.wifi_session_minutes;
    const auto_disconnect_on_limit =
      typeof req.body?.auto_disconnect_on_limit === 'boolean'
        ? req.body.auto_disconnect_on_limit
          ? 1
          : 0
        : current.auto_disconnect_on_limit;
    const sandbox_mode = req.body?.sandbox_mode ? 1 : 0;

    if (wifi_password.length < 8) {
      res.status(400).json({ error: 'Kata sandi WiFi minimal 8 karakter (standar WPA2/WPA3).' });
      return;
    }

    clearMasjidChannelCache();
    const updated = updatePortalSettings({
      masjid_name,
      invitation_headline,
      invitation_body,
      youtube_channel_name,
      youtube_handle,
      youtube_channel_id,
      youtube_channel_url,
      instagram_handle,
      instagram_url,
      wifi_ssid,
      wifi_password,
      hero_image_url: rawHeroUrl,
      logo_image_url: rawLogoUrl,
      donation_headline,
      donation_description,
      donation_bank_name,
      donation_account_number,
      donation_account_holder,
      donation_qris_url: rawQrisUrl,
      donation_contact,
      wifi_quota_mb,
      wifi_session_minutes,
      auto_disconnect_on_limit,
      sandbox_mode,
    });

    res.json({ settings: updated });
  });

  app.post('/api/admin/activities', requireAdminAuth, (req, res) => {
    const title = sanitizeText(req.body?.title, 120);
    const category = sanitizeText(req.body?.category, 60) || 'Kajian Rutin';
    const schedule_text = sanitizeText(req.body?.schedule_text, 120);
    const location = sanitizeText(req.body?.location, 100) || 'Masjid Al-Mujahidin';
    const speaker = sanitizeText(req.body?.speaker, 100) || 'Takmir Masjid';
    const description = sanitizeText(req.body?.description, 320);

    if (!title || !schedule_text || !description) {
      res.status(400).json({ error: 'Judul, jadwal, dan deskripsi kegiatan wajib diisi.' });
      return;
    }

    const activity = insertMosqueActivity({
      title,
      category,
      schedule_text,
      location,
      speaker,
      description,
    });
    res.json({ activity });
  });

  app.delete('/api/admin/activities/:id', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID kegiatan tidak valid.' });
      return;
    }
    const deleted = deleteMosqueActivity(id);
    if (!deleted) {
      res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/media/upload', requireAdminAuth, (req, res) => {
      const kind =
        req.body?.kind === 'logo'
          ? 'logo'
          : req.body?.kind === 'qris'
          ? 'qris'
          : req.body?.kind === 'hero'
          ? 'hero'
          : null;
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
      if (!kind || !dataUrl) {
        res.status(400).json({ error: 'Data gambar tidak lengkap.' });
        return;
      }

      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WebP.' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 2_500_000) {
        res.status(400).json({ error: 'Ukuran gambar maksimal 2,5 MB.' });
        return;
      }

      const detectedExt = detectImageTypeFromBuffer(buffer);
      if (!detectedExt) {
        res.status(400).json({ error: 'File bukan gambar PNG, JPG, atau WebP yang valid.' });
        return;
      }

      const fileId = crypto.randomUUID();
      const filename = `${kind}-${fileId}.${detectedExt}`;
      const targetPath = path.resolve(uploadsDir, filename);
      if (!targetPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'Nama file tidak valid.' });
        return;
      }

      fs.writeFileSync(targetPath, buffer);
      const url = `/api/portal/media/${filename}`;
      const settings = updatePortalMedia(kind, url);
      res.json({ url, settings });
    }
  );

  app.post('/api/admin/media/reset', requireAdminAuth, (req, res) => {
    const kind =
      req.body?.kind === 'logo'
        ? 'logo'
        : req.body?.kind === 'qris'
        ? 'qris'
        : req.body?.kind === 'hero'
        ? 'hero'
        : null;
    if (!kind) {
      res.status(400).json({ error: 'Jenis media tidak valid.' });
      return;
    }
    const defaults = getDefaultMediaUrls();
    const url = kind === 'hero' ? defaults.hero : kind === 'logo' ? defaults.logo : defaults.qris;
    const settings = updatePortalMedia(kind, url);
    res.json({ url, settings });
  });

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Background server-side quota & duration enforcement sweep (every 15 seconds)
  setInterval(() => {
    try {
      const settings = getPortalSettings();
      if (settings.auto_disconnect_on_limit !== 1) return;
      for (const activeSess of findActiveWifiSessions()) {
        enforceSessionLimitsIfNeeded(activeSess, settings);
      }
    } catch {
      // Prevent background sweep crash
    }
  }, 15_000);

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server berjalan pada http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
