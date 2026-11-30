import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'portal.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const DEFAULT_HERO_IMAGE_URL = '/assets/aistudio/Desain_tanpa_judul__3__7ed1642a.png';
const PREVIOUS_DEFAULT_HERO_IMAGE_URL = '/src/assets/images/hero_masjid_courtyard_1796024084016.jpg';
const DEFAULT_LOGO_IMAGE_URL = '/assets/aistudio/Desain_tanpa_judul_f7119583.png';
const PREVIOUS_DEFAULT_LOGO_IMAGE_URL = '/src/assets/images/masjid_channel_avatar_1796024083717.jpg';
const DEFAULT_INSTAGRAM_HANDLE = '@broadcast_masjid_almujahidin';
const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/broadcast_masjid_almujahidin/';
const DEFAULT_DONATION_HEADLINE = 'Infaq, Sedekah & Wakaf Operasional Masjid';
const DEFAULT_DONATION_DESCRIPTION =
  'Salurkan infaq terbaik Anda untuk kemakmuran Masjid Al-Mujahidin, pemeliharaan fasilitas jamaah, santunan yatim & dhuafa, serta kelancaran kajian dakwah rutin.';
const DEFAULT_DONATION_BANK_NAME = 'BCA Syariah';
const PREVIOUS_DONATION_BANK_NAME = 'Bank Syariah Indonesia (BSI)';
const DEFAULT_DONATION_ACCOUNT_NUMBER = '0650024797';
const PREVIOUS_DONATION_ACCOUNT_NUMBER = '7123456789';
const DEFAULT_DONATION_ACCOUNT_HOLDER = 'MASJID AL MUJAHIDIN';
const PREVIOUS_DONATION_ACCOUNT_HOLDER = 'DKM Masjid Al-Mujahidin';
const DEFAULT_DONATION_QRIS_URL = '/assets/aistudio/JHJ_8691833d.jpeg';
const DEFAULT_DONATION_CONTACT = 'Sekretariat DKM Masjid Al-Mujahidin';

db.exec(`
  CREATE TABLE IF NOT EXISTS portal_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    masjid_name TEXT NOT NULL,
    invitation_headline TEXT NOT NULL,
    invitation_body TEXT NOT NULL,
    youtube_channel_name TEXT NOT NULL,
    youtube_handle TEXT NOT NULL,
    youtube_channel_id TEXT NOT NULL,
    youtube_channel_url TEXT NOT NULL,
    instagram_handle TEXT NOT NULL DEFAULT '@broadcast_masjid_almujahidin',
    instagram_url TEXT NOT NULL DEFAULT 'https://www.instagram.com/broadcast_masjid_almujahidin/',
    wifi_ssid TEXT NOT NULL,
    wifi_password TEXT NOT NULL,
    hero_image_url TEXT NOT NULL DEFAULT '/assets/aistudio/Desain_tanpa_judul__3__7ed1642a.png',
    logo_image_url TEXT NOT NULL DEFAULT '/assets/aistudio/Desain_tanpa_judul_f7119583.png',
    donation_headline TEXT NOT NULL DEFAULT 'Infaq, Sedekah & Wakaf Operasional Masjid',
    donation_description TEXT NOT NULL DEFAULT 'Salurkan infaq terbaik Anda untuk kemakmuran Masjid Al-Mujahidin, pemeliharaan fasilitas jamaah, santunan yatim & dhuafa, serta kelancaran kajian dakwah rutin.',
    donation_bank_name TEXT NOT NULL DEFAULT 'BCA Syariah',
    donation_account_number TEXT NOT NULL DEFAULT '0650024797',
    donation_account_holder TEXT NOT NULL DEFAULT 'MASJID AL MUJAHIDIN',
    donation_qris_url TEXT NOT NULL DEFAULT '/assets/aistudio/JHJ_8691833d.jpeg',
    donation_contact TEXT NOT NULL DEFAULT 'Sekretariat DKM Masjid Al-Mujahidin',
    wifi_quota_mb INTEGER NOT NULL DEFAULT 500,
    wifi_session_minutes INTEGER NOT NULL DEFAULT 120,
    auto_disconnect_on_limit INTEGER NOT NULL DEFAULT 1,
    sandbox_mode INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wifi_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL UNIQUE,
    device_name TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    youtube_channel_title TEXT,
    quota_limit_mb INTEGER NOT NULL DEFAULT 500,
    session_limit_minutes INTEGER NOT NULL DEFAULT 120,
    used_kb INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    disconnect_reason TEXT,
    started_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    disconnected_at TEXT
  );

  CREATE TABLE IF NOT EXISTS mosque_activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    schedule_text TEXT NOT NULL,
    location TEXT NOT NULL,
    speaker TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS device_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    device_name TEXT NOT NULL,
    user_agent TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    youtube_input TEXT NOT NULL,
    youtube_channel_id TEXT,
    youtube_channel_title TEXT,
    verification_method TEXT NOT NULL,
    e2ee_verified INTEGER NOT NULL DEFAULT 1,
    e2ee_fingerprint TEXT,
    status TEXT NOT NULL,
    reason TEXT NOT NULL,
    traffic_kb INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS blocked_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    ip_address TEXT,
    device_name TEXT NOT NULL,
    reason TEXT NOT NULL,
    blocked_by TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS security_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    device_id TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    message TEXT NOT NULL,
    is_resolved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS traffic_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bucket_label TEXT NOT NULL,
    connected_devices INTEGER NOT NULL,
    verified_count INTEGER NOT NULL,
    blocked_count INTEGER NOT NULL,
    bandwidth_mb REAL NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS e2ee_sessions (
    id TEXT PRIMARY KEY,
    aes_key_b64 TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
`);

export interface PortalSettings {
  id: number;
  masjid_name: string;
  invitation_headline: string;
  invitation_body: string;
  youtube_channel_name: string;
  youtube_handle: string;
  youtube_channel_id: string;
  youtube_channel_url: string;
  instagram_handle: string;
  instagram_url: string;
  wifi_ssid: string;
  wifi_password: string;
  hero_image_url: string;
  logo_image_url: string;
  donation_headline: string;
  donation_description: string;
  donation_bank_name: string;
  donation_account_number: string;
  donation_account_holder: string;
  donation_qris_url: string;
  donation_contact: string;
  wifi_quota_mb: number;
  wifi_session_minutes: number;
  auto_disconnect_on_limit: number;
  sandbox_mode: number;
  updated_at: string;
}

export interface WifiSessionRow {
  id: number;
  device_id: string;
  device_name: string;
  ip_address: string;
  youtube_channel_title: string | null;
  quota_limit_mb: number;
  session_limit_minutes: number;
  used_kb: number;
  status: 'active' | 'limit_exceeded' | 'disconnected';
  disconnect_reason: string | null;
  started_at: string;
  last_seen_at: string;
  disconnected_at: string | null;
}

export interface MosqueActivityRow {
  id: number;
  title: string;
  category: string;
  schedule_text: string;
  location: string;
  speaker: string;
  description: string;
  created_at: string;
}

export interface DeviceLogRow {
  id: number;
  device_id: string;
  device_name: string;
  user_agent: string;
  ip_address: string;
  youtube_input: string;
  youtube_channel_id: string | null;
  youtube_channel_title: string | null;
  verification_method: string;
  e2ee_verified: number;
  e2ee_fingerprint: string | null;
  status: 'granted' | 'denied' | 'blocked' | 'suspicious';
  reason: string;
  traffic_kb: number;
  created_at: string;
  last_seen_at: string;
}

export interface BlockedDeviceRow {
  id: number;
  device_id: string;
  ip_address: string | null;
  device_name: string;
  reason: string;
  blocked_by: string;
  is_active: number;
  created_at: string;
}

export interface SecurityAlertRow {
  id: number;
  alert_type: string;
  severity: 'high' | 'medium' | 'low';
  device_id: string;
  ip_address: string;
  message: string;
  is_resolved: number;
  created_at: string;
}

export interface TrafficSnapshotRow {
  id: number;
  bucket_label: string;
  connected_devices: number;
  verified_count: number;
  blocked_count: number;
  bandwidth_mb: number;
  created_at: string;
}

function ensurePortalSettingsColumns(): void {
  const columns = db.prepare('PRAGMA table_info(portal_settings)').all() as Array<{ name: string }>;
  const colNames = new Set(columns.map((c) => c.name));
  if (!colNames.has('hero_image_url')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN hero_image_url TEXT NOT NULL DEFAULT '${DEFAULT_HERO_IMAGE_URL}'`
    );
  }
  if (!colNames.has('logo_image_url')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN logo_image_url TEXT NOT NULL DEFAULT '${DEFAULT_LOGO_IMAGE_URL}'`
    );
  }
  if (!colNames.has('instagram_handle')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN instagram_handle TEXT NOT NULL DEFAULT '${DEFAULT_INSTAGRAM_HANDLE}'`
    );
  }
  if (!colNames.has('instagram_url')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN instagram_url TEXT NOT NULL DEFAULT '${DEFAULT_INSTAGRAM_URL}'`
    );
  }
  if (!colNames.has('donation_headline')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN donation_headline TEXT NOT NULL DEFAULT '${DEFAULT_DONATION_HEADLINE}'`
    );
  }
  if (!colNames.has('donation_description')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN donation_description TEXT NOT NULL DEFAULT '${DEFAULT_DONATION_DESCRIPTION}'`
    );
  }
  if (!colNames.has('donation_bank_name')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN donation_bank_name TEXT NOT NULL DEFAULT '${DEFAULT_DONATION_BANK_NAME}'`
    );
  }
  if (!colNames.has('donation_account_number')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN donation_account_number TEXT NOT NULL DEFAULT '${DEFAULT_DONATION_ACCOUNT_NUMBER}'`
    );
  }
  if (!colNames.has('donation_account_holder')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN donation_account_holder TEXT NOT NULL DEFAULT '${DEFAULT_DONATION_ACCOUNT_HOLDER}'`
    );
  }
  if (!colNames.has('donation_qris_url')) {
    db.exec(`ALTER TABLE portal_settings ADD COLUMN donation_qris_url TEXT NOT NULL DEFAULT ''`);
  }
  if (!colNames.has('donation_contact')) {
    db.exec(
      `ALTER TABLE portal_settings ADD COLUMN donation_contact TEXT NOT NULL DEFAULT '${DEFAULT_DONATION_CONTACT}'`
    );
  }
  if (!colNames.has('wifi_quota_mb')) {
    db.exec(`ALTER TABLE portal_settings ADD COLUMN wifi_quota_mb INTEGER NOT NULL DEFAULT 500`);
  }
  if (!colNames.has('wifi_session_minutes')) {
    db.exec(`ALTER TABLE portal_settings ADD COLUMN wifi_session_minutes INTEGER NOT NULL DEFAULT 120`);
  }
  if (!colNames.has('auto_disconnect_on_limit')) {
    db.exec(`ALTER TABLE portal_settings ADD COLUMN auto_disconnect_on_limit INTEGER NOT NULL DEFAULT 1`);
  }
}

function seedInitialData(): void {
  ensurePortalSettingsColumns();
  const existingSettings = db.prepare('SELECT id FROM portal_settings WHERE id = 1').get();
  const now = new Date().toISOString();

  if (!existingSettings) {
    db.prepare(`
      INSERT INTO portal_settings (
        id, masjid_name, invitation_headline, invitation_body,
        youtube_channel_name, youtube_handle, youtube_channel_id, youtube_channel_url,
        instagram_handle, instagram_url,
        wifi_ssid, wifi_password, hero_image_url, logo_image_url,
        donation_headline, donation_description, donation_bank_name,
        donation_account_number, donation_account_holder, donation_qris_url, donation_contact,
        wifi_quota_mb, wifi_session_minutes, auto_disconnect_on_limit,
        sandbox_mode, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Masjid Al-Mujahidin',
      'Subscribe Channel YouTube Majelis untuk Akses WiFi Jamaah',
      'Mari dukung syiar dakwah dan kajian rutin Masjid Al-Mujahidin dengan berlangganan kanal YouTube resmi kami. Setelah Anda subscribe, kata sandi WiFi masjid akan terbuka secara otomatis.',
      'Majelis Al-Mujahidin Official',
      '@MasjidAlMujahidinOfficial',
      'UC_x5XG1OV2P6uZZ5FSM9Ttw',
      'https://www.youtube.com/@MasjidAlMujahidinOfficial?sub_confirmation=1',
      DEFAULT_INSTAGRAM_HANDLE,
      DEFAULT_INSTAGRAM_URL,
      'WiFi-Masjid-AlMujahidin',
      'MujahidinBerkah2026',
      DEFAULT_HERO_IMAGE_URL,
      DEFAULT_LOGO_IMAGE_URL,
      DEFAULT_DONATION_HEADLINE,
      DEFAULT_DONATION_DESCRIPTION,
      DEFAULT_DONATION_BANK_NAME,
      DEFAULT_DONATION_ACCOUNT_NUMBER,
      DEFAULT_DONATION_ACCOUNT_HOLDER,
      DEFAULT_DONATION_QRIS_URL,
      DEFAULT_DONATION_CONTACT,
      500,
      120,
      1,
      process.env.YOUTUBE_API_KEY ? 0 : 1,
      now
    );
  } else {
    db.prepare(
      'UPDATE portal_settings SET logo_image_url = ?, updated_at = ? WHERE id = 1 AND logo_image_url = ?'
    ).run(DEFAULT_LOGO_IMAGE_URL, now, PREVIOUS_DEFAULT_LOGO_IMAGE_URL);
    db.prepare(
      'UPDATE portal_settings SET hero_image_url = ?, updated_at = ? WHERE id = 1 AND hero_image_url = ?'
    ).run(DEFAULT_HERO_IMAGE_URL, now, PREVIOUS_DEFAULT_HERO_IMAGE_URL);
    db.prepare(
      'UPDATE portal_settings SET donation_bank_name = ?, updated_at = ? WHERE id = 1 AND donation_bank_name = ?'
    ).run(DEFAULT_DONATION_BANK_NAME, now, PREVIOUS_DONATION_BANK_NAME);
    db.prepare(
      'UPDATE portal_settings SET donation_account_number = ?, updated_at = ? WHERE id = 1 AND donation_account_number = ?'
    ).run(DEFAULT_DONATION_ACCOUNT_NUMBER, now, PREVIOUS_DONATION_ACCOUNT_NUMBER);
    db.prepare(
      'UPDATE portal_settings SET donation_account_holder = ?, updated_at = ? WHERE id = 1 AND donation_account_holder = ?'
    ).run(DEFAULT_DONATION_ACCOUNT_HOLDER, now, PREVIOUS_DONATION_ACCOUNT_HOLDER);
    db.prepare(
      "UPDATE portal_settings SET donation_qris_url = ?, updated_at = ? WHERE id = 1 AND donation_qris_url = ''"
    ).run(DEFAULT_DONATION_QRIS_URL, now);
  }

  const defaultRoutineActivities = [
    {
      title: 'Pembacaan Dzikir, Tahlil & Yasin',
      category: 'Kegiatan Rutin',
      schedule_text: "Malam Jum'at · Ba'da Maghrib – Isya",
      location: 'Ruang Utama Masjid Al-Mujahidin',
      speaker: 'Jamaah & Takmir Masjid',
      description:
        "Pembacaan dzikir, tahlil, dan surat Yasin berjamaah setiap malam Jum'at mulai ba'da Maghrib sampai waktu Isya.",
    },
    {
      title: 'Kajian Malam Ahad: Fiqih 4 Mazhab',
      category: 'Kajian Rutin',
      schedule_text: "Malam Ahad · Ba'da Maghrib / Isya",
      location: 'Ruang Utama Masjid Al-Mujahidin',
      speaker: 'Ustadz Ahmad Fiqri, Lc.',
      description:
        'Kajian rutin malam Ahad membahas ilmu fiqih perbandingan 4 mazhab bersama Ustadz Ahmad Fiqri, Lc.',
    },
  ];

  const legacyPlaceholderTitles = new Set([
    "Kajian Tafsir Al-Qur'an & Fiqih Ibadah",
    'Kajian Subuh Akhir Pekan & Sarapan Bersama',
    "Tahsin & Pendidikan Al-Qur'an (TPA/TPQ)",
    'Jumat Berkah & Santunan Sosial Jamaah',
  ]);

  const currentActivities = db
    .prepare('SELECT id, title FROM mosque_activities')
    .all() as Array<{ id: number; title: string }>;

  const insertActivity = db.prepare(`
    INSERT INTO mosque_activities (
      title, category, schedule_text, location, speaker, description, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const onlyLegacyPlaceholders =
    currentActivities.length > 0 &&
    currentActivities.every((row) => legacyPlaceholderTitles.has(row.title));

  if (onlyLegacyPlaceholders) {
    db.prepare('DELETE FROM mosque_activities').run();
    for (const act of defaultRoutineActivities) {
      insertActivity.run(
        act.title,
        act.category,
        act.schedule_text,
        act.location,
        act.speaker,
        act.description,
        now
      );
    }
  } else if (currentActivities.length === 0) {
    for (const act of defaultRoutineActivities) {
      insertActivity.run(
        act.title,
        act.category,
        act.schedule_text,
        act.location,
        act.speaker,
        act.description,
        now
      );
    }
  } else {
    const existingTitles = new Set(currentActivities.map((row) => row.title));
    for (const act of defaultRoutineActivities) {
      if (!existingTitles.has(act.title)) {
        insertActivity.run(
          act.title,
          act.category,
          act.schedule_text,
          act.location,
          act.speaker,
          act.description,
          now
        );
      }
    }
  }

  const existingTraffic = db.prepare('SELECT COUNT(*) as cnt FROM traffic_snapshots').get() as {
    cnt: number;
  };
  if (existingTraffic.cnt === 0) {
    const insertTraffic = db.prepare(`
      INSERT INTO traffic_snapshots (
        bucket_label, connected_devices, verified_count, blocked_count, bandwidth_mb, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    const nowDate = new Date();
    const baseline = [
      { offsetHours: 7, connected: 8, verified: 6, blocked: 0, mb: 42.5 },
      { offsetHours: 6, connected: 14, verified: 11, blocked: 1, mb: 78.2 },
      { offsetHours: 5, connected: 23, verified: 19, blocked: 1, mb: 134.8 },
      { offsetHours: 4, connected: 19, verified: 15, blocked: 0, mb: 112.4 },
      { offsetHours: 3, connected: 27, verified: 24, blocked: 2, mb: 185.0 },
      { offsetHours: 2, connected: 31, verified: 28, blocked: 1, mb: 214.6 },
      { offsetHours: 1, connected: 26, verified: 22, blocked: 1, mb: 176.3 },
      { offsetHours: 0, connected: 18, verified: 16, blocked: 0, mb: 128.9 },
    ];
    for (const item of baseline) {
      const t = new Date(nowDate.getTime() - item.offsetHours * 3600 * 1000);
      const label = t.toTimeString().slice(0, 5);
      insertTraffic.run(label, item.connected, item.verified, item.blocked, item.mb, t.toISOString());
    }
  }
}

seedInitialData();

export function getPortalSettings(): PortalSettings {
  return db.prepare('SELECT * FROM portal_settings WHERE id = 1').get() as PortalSettings;
}

export function updatePortalSettings(updates: {
  masjid_name: string;
  invitation_headline: string;
  invitation_body: string;
  youtube_channel_name: string;
  youtube_handle: string;
  youtube_channel_id: string;
  youtube_channel_url: string;
  instagram_handle: string;
  instagram_url: string;
  wifi_ssid: string;
  wifi_password: string;
  hero_image_url: string;
  logo_image_url: string;
  donation_headline: string;
  donation_description: string;
  donation_bank_name: string;
  donation_account_number: string;
  donation_account_holder: string;
  donation_qris_url: string;
  donation_contact: string;
  wifi_quota_mb: number;
  wifi_session_minutes: number;
  auto_disconnect_on_limit: number;
  sandbox_mode: number;
}): PortalSettings {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE portal_settings SET
      masjid_name = ?,
      invitation_headline = ?,
      invitation_body = ?,
      youtube_channel_name = ?,
      youtube_handle = ?,
      youtube_channel_id = ?,
      youtube_channel_url = ?,
      instagram_handle = ?,
      instagram_url = ?,
      wifi_ssid = ?,
      wifi_password = ?,
      hero_image_url = ?,
      logo_image_url = ?,
      donation_headline = ?,
      donation_description = ?,
      donation_bank_name = ?,
      donation_account_number = ?,
      donation_account_holder = ?,
      donation_qris_url = ?,
      donation_contact = ?,
      wifi_quota_mb = ?,
      wifi_session_minutes = ?,
      auto_disconnect_on_limit = ?,
      sandbox_mode = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    updates.masjid_name,
    updates.invitation_headline,
    updates.invitation_body,
    updates.youtube_channel_name,
    updates.youtube_handle,
    updates.youtube_channel_id,
    updates.youtube_channel_url,
    updates.instagram_handle,
    updates.instagram_url,
    updates.wifi_ssid,
    updates.wifi_password,
    updates.hero_image_url,
    updates.logo_image_url,
    updates.donation_headline,
    updates.donation_description,
    updates.donation_bank_name,
    updates.donation_account_number,
    updates.donation_account_holder,
    updates.donation_qris_url,
    updates.donation_contact,
    updates.wifi_quota_mb,
    updates.wifi_session_minutes,
    updates.auto_disconnect_on_limit,
    updates.sandbox_mode,
    now
  );
  db.prepare(
    "UPDATE wifi_sessions SET quota_limit_mb = ?, session_limit_minutes = ? WHERE status = 'active'"
  ).run(updates.wifi_quota_mb, updates.wifi_session_minutes);
  return getPortalSettings();
}

export function updatePortalMedia(kind: 'hero' | 'logo' | 'qris', imageUrl: string): PortalSettings {
  const now = new Date().toISOString();
  if (kind === 'hero') {
    db.prepare('UPDATE portal_settings SET hero_image_url = ?, updated_at = ? WHERE id = 1').run(
      imageUrl,
      now
    );
  } else if (kind === 'logo') {
    db.prepare('UPDATE portal_settings SET logo_image_url = ?, updated_at = ? WHERE id = 1').run(
      imageUrl,
      now
    );
  } else {
    db.prepare('UPDATE portal_settings SET donation_qris_url = ?, updated_at = ? WHERE id = 1').run(
      imageUrl,
      now
    );
  }
  return getPortalSettings();
}

export function getDefaultMediaUrls(): { hero: string; logo: string; qris: string } {
  return {
    hero: DEFAULT_HERO_IMAGE_URL,
    logo: DEFAULT_LOGO_IMAGE_URL,
    qris: '',
  };
}

export function listMosqueActivities(): MosqueActivityRow[] {
  return db
    .prepare('SELECT * FROM mosque_activities ORDER BY id ASC')
    .all() as MosqueActivityRow[];
}

export function insertMosqueActivity(entry: {
  title: string;
  category: string;
  schedule_text: string;
  location: string;
  speaker: string;
  description: string;
}): MosqueActivityRow {
  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO mosque_activities (
        title, category, schedule_text, location, speaker, description, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.title,
      entry.category,
      entry.schedule_text,
      entry.location,
      entry.speaker,
      entry.description,
      now
    );
  return db
    .prepare('SELECT * FROM mosque_activities WHERE id = ?')
    .get(result.lastInsertRowid) as MosqueActivityRow;
}

export function deleteMosqueActivity(id: number): boolean {
  const info = db.prepare('DELETE FROM mosque_activities WHERE id = ?').run(id);
  return info.changes > 0;
}

export function getAdminAuth(): { password_hash: string; salt: string } | null {
  const row = db
    .prepare('SELECT password_hash, salt FROM admin_auth WHERE id = 1')
    .get() as { password_hash: string; salt: string } | undefined;
  return row ?? null;
}

export function setAdminAuthIfUnclaimed(passwordHash: string, salt: string): boolean {
  const existing = getAdminAuth();
  if (existing) return false;
  db.prepare('INSERT INTO admin_auth (id, password_hash, salt, created_at) VALUES (1, ?, ?, ?)').run(
    passwordHash,
    salt,
    new Date().toISOString()
  );
  return true;
}

export function findActiveBlock(deviceId: string, ipAddress: string): BlockedDeviceRow | null {
  const row = db
    .prepare(`
      SELECT * FROM blocked_devices
      WHERE is_active = 1 AND (device_id = ? OR (ip_address IS NOT NULL AND ip_address != '' AND ip_address = ?))
      ORDER BY id DESC
      LIMIT 1
    `)
    .get(deviceId, ipAddress) as BlockedDeviceRow | undefined;
  return row ?? null;
}

export function blockDevice(params: {
  deviceId: string;
  ipAddress: string | null;
  deviceName: string;
  reason: string;
  blockedBy?: string;
}): BlockedDeviceRow {
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM blocked_devices WHERE device_id = ? AND is_active = 1')
    .get(params.deviceId) as { id: number } | undefined;

  if (existing) {
    db.prepare(
      'UPDATE blocked_devices SET reason = ?, ip_address = COALESCE(?, ip_address), device_name = ?, created_at = ? WHERE id = ?'
    ).run(params.reason, params.ipAddress, params.deviceName, now, existing.id);
    return db
      .prepare('SELECT * FROM blocked_devices WHERE id = ?')
      .get(existing.id) as BlockedDeviceRow;
  }

  const result = db
    .prepare(`
      INSERT INTO blocked_devices (device_id, ip_address, device_name, reason, blocked_by, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `)
    .run(
      params.deviceId,
      params.ipAddress,
      params.deviceName,
      params.reason,
      params.blockedBy ?? 'Admin',
      now
    );

  return db
    .prepare('SELECT * FROM blocked_devices WHERE id = ?')
    .get(result.lastInsertRowid) as BlockedDeviceRow;
}

export function unblockDevice(deviceId: string): number {
  const info = db
    .prepare('UPDATE blocked_devices SET is_active = 0 WHERE device_id = ? AND is_active = 1')
    .run(deviceId);
  return info.changes;
}

export function listBlockedDevices(): BlockedDeviceRow[] {
  return db
    .prepare('SELECT * FROM blocked_devices WHERE is_active = 1 ORDER BY id DESC')
    .all() as BlockedDeviceRow[];
}

export function insertDeviceLog(entry: {
  deviceId: string;
  deviceName: string;
  userAgent: string;
  ipAddress: string;
  youtubeInput: string;
  youtubeChannelId: string | null;
  youtubeChannelTitle: string | null;
  verificationMethod: string;
  e2eeVerified: boolean;
  e2eeFingerprint: string | null;
  status: 'granted' | 'denied' | 'blocked' | 'suspicious';
  reason: string;
  trafficKb?: number;
}): DeviceLogRow {
  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO device_logs (
        device_id, device_name, user_agent, ip_address, youtube_input,
        youtube_channel_id, youtube_channel_title, verification_method,
        e2ee_verified, e2ee_fingerprint, status, reason, traffic_kb, created_at, last_seen_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.deviceId,
      entry.deviceName,
      entry.userAgent,
      entry.ipAddress,
      entry.youtubeInput,
      entry.youtubeChannelId,
      entry.youtubeChannelTitle,
      entry.verificationMethod,
      entry.e2eeVerified ? 1 : 0,
      entry.e2eeFingerprint,
      entry.status,
      entry.reason,
      entry.trafficKb ?? (entry.status === 'granted' ? 24 : 2),
      now,
      now
    );

  return db
    .prepare('SELECT * FROM device_logs WHERE id = ?')
    .get(result.lastInsertRowid) as DeviceLogRow;
}

export function incrementDeviceTraffic(deviceId: string, addKb: number): void {
  const now = new Date().toISOString();
  const latest = db
    .prepare("SELECT id FROM device_logs WHERE device_id = ? AND status = 'granted' ORDER BY id DESC LIMIT 1")
    .get(deviceId) as { id: number } | undefined;

  if (latest) {
    db.prepare('UPDATE device_logs SET traffic_kb = traffic_kb + ?, last_seen_at = ? WHERE id = ?').run(
      addKb,
      now,
      latest.id
    );
  }
}

export function listDeviceLogs(limit = 100): DeviceLogRow[] {
  return db
    .prepare('SELECT * FROM device_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as DeviceLogRow[];
}

export function deleteDeviceLogById(id: number): boolean {
  const info = db.prepare('DELETE FROM device_logs WHERE id = ?').run(id);
  return info.changes > 0;
}

export function deleteUserDeviceData(deviceId: string): {
  logsDeleted: number;
  sessionsDeleted: number;
  blocksDeleted: number;
  alertsDeleted: number;
} {
  const runTx = db.transaction((targetDeviceId: string) => {
    const logsDeleted = db
      .prepare('DELETE FROM device_logs WHERE device_id = ?')
      .run(targetDeviceId).changes;
    const sessionsDeleted = db
      .prepare('DELETE FROM wifi_sessions WHERE device_id = ?')
      .run(targetDeviceId).changes;
    const blocksDeleted = db
      .prepare('DELETE FROM blocked_devices WHERE device_id = ?')
      .run(targetDeviceId).changes;
    const alertsDeleted = db
      .prepare('DELETE FROM security_alerts WHERE device_id = ?')
      .run(targetDeviceId).changes;
    return { logsDeleted, sessionsDeleted, blocksDeleted, alertsDeleted };
  });
  return runTx(deviceId);
}

export function clearAllUserDeviceData(): {
  logsDeleted: number;
  sessionsDeleted: number;
} {
  const runTx = db.transaction(() => {
    const logsDeleted = db.prepare('DELETE FROM device_logs').run().changes;
    const sessionsDeleted = db.prepare('DELETE FROM wifi_sessions').run().changes;
    return { logsDeleted, sessionsDeleted };
  });
  return runTx();
}

export function insertSecurityAlert(alert: {
  alertType: string;
  severity: 'high' | 'medium' | 'low';
  deviceId: string;
  ipAddress: string;
  message: string;
}): SecurityAlertRow {
  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO security_alerts (alert_type, severity, device_id, ip_address, message, is_resolved, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `)
    .run(alert.alertType, alert.severity, alert.deviceId, alert.ipAddress, alert.message, now);

  return db
    .prepare('SELECT * FROM security_alerts WHERE id = ?')
    .get(result.lastInsertRowid) as SecurityAlertRow;
}

export function listSecurityAlerts(limit = 50): SecurityAlertRow[] {
  return db
    .prepare('SELECT * FROM security_alerts ORDER BY is_resolved ASC, id DESC LIMIT ?')
    .all(limit) as SecurityAlertRow[];
}

export function resolveSecurityAlert(id: number): boolean {
  const info = db.prepare('UPDATE security_alerts SET is_resolved = 1 WHERE id = ?').run(id);
  return info.changes > 0;
}

export function resolveAllSecurityAlerts(): number {
  const info = db.prepare('UPDATE security_alerts SET is_resolved = 1 WHERE is_resolved = 0').run();
  return info.changes;
}

export function recordTrafficPoint(params: {
  verifiedDelta: number;
  blockedDelta: number;
  bandwidthMbDelta: number;
}): void {
  const now = new Date();
  const bucketLabel = now.toTimeString().slice(0, 5);
  const latest = db
    .prepare('SELECT * FROM traffic_snapshots ORDER BY id DESC LIMIT 1')
    .get() as TrafficSnapshotRow | undefined;

  const activeDevicesRow = db
    .prepare(`
      SELECT COUNT(DISTINCT device_id) as cnt
      FROM device_logs
      WHERE status = 'granted' AND datetime(last_seen_at) >= datetime('now', '-30 minutes')
    `)
    .get() as { cnt: number };

  const activeCount = Math.max(activeDevicesRow.cnt, 1);

  if (latest && latest.bucket_label.slice(0, 2) === bucketLabel.slice(0, 2)) {
    db.prepare(`
      UPDATE traffic_snapshots SET
        connected_devices = MAX(connected_devices, ?),
        verified_count = verified_count + ?,
        blocked_count = blocked_count + ?,
        bandwidth_mb = ROUND(bandwidth_mb + ?, 2),
        created_at = ?
      WHERE id = ?
    `).run(
      activeCount,
      params.verifiedDelta,
      params.blockedDelta,
      params.bandwidthMbDelta,
      now.toISOString(),
      latest.id
    );
    return;
  }

  db.prepare(`
    INSERT INTO traffic_snapshots (
      bucket_label, connected_devices, verified_count, blocked_count, bandwidth_mb, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    bucketLabel,
    activeCount,
    params.verifiedDelta,
    params.blockedDelta,
    Number(params.bandwidthMbDelta.toFixed(2)),
    now.toISOString()
  );
}

export function getTrafficSnapshots(limit = 12): TrafficSnapshotRow[] {
  const rows = db
    .prepare('SELECT * FROM traffic_snapshots ORDER BY id DESC LIMIT ?')
    .all(limit) as TrafficSnapshotRow[];
  return rows.reverse();
}

export function getWifiSessionByDevice(deviceId: string): WifiSessionRow | null {
  const row = db
    .prepare('SELECT * FROM wifi_sessions WHERE device_id = ?')
    .get(deviceId) as WifiSessionRow | undefined;
  return row ?? null;
}

export function listWifiSessions(limit = 80): WifiSessionRow[] {
  return db
    .prepare('SELECT * FROM wifi_sessions ORDER BY CASE WHEN status = \'active\' THEN 0 ELSE 1 END, id DESC LIMIT ?')
    .all(limit) as WifiSessionRow[];
}

export function upsertActiveWifiSession(params: {
  deviceId: string;
  deviceName: string;
  ipAddress: string;
  youtubeChannelTitle: string | null;
  quotaLimitMb: number;
  sessionLimitMinutes: number;
}): WifiSessionRow {
  const now = new Date().toISOString();
  const existing = getWifiSessionByDevice(params.deviceId);
  if (existing) {
    if (existing.status === 'active') {
      db.prepare(`
        UPDATE wifi_sessions SET
          device_name = ?,
          ip_address = ?,
          youtube_channel_title = COALESCE(?, youtube_channel_title),
          quota_limit_mb = ?,
          session_limit_minutes = ?,
          last_seen_at = ?
        WHERE device_id = ?
      `).run(
        params.deviceName,
        params.ipAddress,
        params.youtubeChannelTitle,
        params.quotaLimitMb,
        params.sessionLimitMinutes,
        now,
        params.deviceId
      );
      return getWifiSessionByDevice(params.deviceId)!;
    }

    db.prepare(`
      UPDATE wifi_sessions SET
        device_name = ?,
        ip_address = ?,
        youtube_channel_title = ?,
        quota_limit_mb = ?,
        session_limit_minutes = ?,
        used_kb = 0,
        status = 'active',
        disconnect_reason = NULL,
        started_at = ?,
        last_seen_at = ?,
        disconnected_at = NULL
      WHERE device_id = ?
    `).run(
      params.deviceName,
      params.ipAddress,
      params.youtubeChannelTitle,
      params.quotaLimitMb,
      params.sessionLimitMinutes,
      now,
      now,
      params.deviceId
    );
    return getWifiSessionByDevice(params.deviceId)!;
  }

  db.prepare(`
    INSERT INTO wifi_sessions (
      device_id, device_name, ip_address, youtube_channel_title,
      quota_limit_mb, session_limit_minutes, used_kb, status,
      disconnect_reason, started_at, last_seen_at, disconnected_at
    ) VALUES (?, ?, ?, ?, ?, ?, 48, 'active', NULL, ?, ?, NULL)
  `).run(
    params.deviceId,
    params.deviceName,
    params.ipAddress,
    params.youtubeChannelTitle,
    params.quotaLimitMb,
    params.sessionLimitMinutes,
    now,
    now
  );
  return getWifiSessionByDevice(params.deviceId)!;
}

export function incrementWifiSessionUsage(deviceId: string, addKb: number): WifiSessionRow | null {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE wifi_sessions
    SET used_kb = used_kb + ?, last_seen_at = ?
    WHERE device_id = ? AND status = 'active'
  `).run(addKb, now, deviceId);
  return getWifiSessionByDevice(deviceId);
}

export function disconnectWifiSession(
  deviceId: string,
  status: 'limit_exceeded' | 'disconnected',
  reason: string
): WifiSessionRow | null {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE wifi_sessions
    SET status = ?, disconnect_reason = ?, disconnected_at = ?, last_seen_at = ?
    WHERE device_id = ?
  `).run(status, reason, now, now, deviceId);
  return getWifiSessionByDevice(deviceId);
}

export function resetWifiSession(
  deviceId: string,
  quotaLimitMb: number,
  sessionLimitMinutes: number
): WifiSessionRow | null {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE wifi_sessions
    SET status = 'active',
        used_kb = 0,
        quota_limit_mb = ?,
        session_limit_minutes = ?,
        disconnect_reason = NULL,
        started_at = ?,
        last_seen_at = ?,
        disconnected_at = NULL
    WHERE device_id = ?
  `).run(quotaLimitMb, sessionLimitMinutes, now, now, deviceId);
  return getWifiSessionByDevice(deviceId);
}

export function findActiveWifiSessions(): WifiSessionRow[] {
  return db
    .prepare("SELECT * FROM wifi_sessions WHERE status = 'active'")
    .all() as WifiSessionRow[];
}

export function getDashboardStats(): {
  activeDevicesCount: number;
  totalGrantedCount: number;
  blockedDevicesCount: number;
  unresolvedAlertsCount: number;
  totalTrafficMb: number;
  activeSessionsCount: number;
  disconnectedLimitCount: number;
} {
  const activeDevices = db
    .prepare(`
      SELECT COUNT(DISTINCT device_id) as cnt
      FROM device_logs
      WHERE status = 'granted' AND datetime(last_seen_at) >= datetime('now', '-60 minutes')
    `)
    .get() as { cnt: number };

  const totalGranted = db
    .prepare("SELECT COUNT(*) as cnt FROM device_logs WHERE status = 'granted'")
    .get() as { cnt: number };

  const blockedCount = db
    .prepare('SELECT COUNT(*) as cnt FROM blocked_devices WHERE is_active = 1')
    .get() as { cnt: number };

  const unresolvedAlerts = db
    .prepare('SELECT COUNT(*) as cnt FROM security_alerts WHERE is_resolved = 0')
    .get() as { cnt: number };

  const trafficSum = db
    .prepare('SELECT COALESCE(SUM(bandwidth_mb), 0) as total_mb FROM traffic_snapshots')
    .get() as { total_mb: number };

  const activeSessions = db
    .prepare("SELECT COUNT(*) as cnt FROM wifi_sessions WHERE status = 'active'")
    .get() as { cnt: number };

  const disconnectedLimit = db
    .prepare("SELECT COUNT(*) as cnt FROM wifi_sessions WHERE status IN ('limit_exceeded', 'disconnected')")
    .get() as { cnt: number };

  return {
    activeDevicesCount: activeDevices.cnt,
    totalGrantedCount: totalGranted.cnt,
    blockedDevicesCount: blockedCount.cnt,
    unresolvedAlertsCount: unresolvedAlerts.cnt,
    totalTrafficMb: Number(trafficSum.total_mb.toFixed(1)),
    activeSessionsCount: activeSessions.cnt,
    disconnectedLimitCount: disconnectedLimit.cnt,
  };
}

export function saveE2EESession(session: {
  id: string;
  aesKeyB64: string;
  fingerprint: string;
  createdAt: number;
  expiresAt: number;
}): void {
  db.prepare(`
    INSERT OR REPLACE INTO e2ee_sessions (id, aes_key_b64, fingerprint, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(session.id, session.aesKeyB64, session.fingerprint, session.createdAt, session.expiresAt);
}

export function loadE2EESession(id: string): {
  id: string;
  aes_key_b64: string;
  fingerprint: string;
  created_at: number;
  expires_at: number;
} | null {
  const row = db
    .prepare('SELECT id, aes_key_b64, fingerprint, created_at, expires_at FROM e2ee_sessions WHERE id = ?')
    .get(id) as
    | {
        id: string;
        aes_key_b64: string;
        fingerprint: string;
        created_at: number;
        expires_at: number;
      }
    | undefined;
  return row ?? null;
}

export function deleteExpiredE2EESessions(nowMs: number): void {
  db.prepare('DELETE FROM e2ee_sessions WHERE expires_at <= ?').run(nowMs);
}
