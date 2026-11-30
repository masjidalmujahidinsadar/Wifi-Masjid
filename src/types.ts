export interface MosqueActivityItem {
  id: number;
  title: string;
  category: string;
  schedule_text: string;
  location: string;
  speaker: string;
  description: string;
  created_at: string;
}

export interface DonationPublicInfo {
  headline: string;
  description: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  qrisImageUrl: string;
  contact: string;
}

export interface PortalPublicInfo {
  masjidName: string;
  invitationHeadline: string;
  invitationBody: string;
  youtubeChannelName: string;
  youtubeHandle: string;
  youtubeChannelId: string;
  youtubeChannelUrl: string;
  instagramHandle: string;
  instagramUrl: string;
  subscriberCount: string | null;
  videoCount: string | null;
  apiConfigured: boolean;
  sandboxMode: boolean;
  ssidPreview: string;
  heroImageUrl: string;
  logoImageUrl: string;
  activities: MosqueActivityItem[];
  donation: DonationPublicInfo;
  wifiQuotaMb: number;
  wifiSessionMinutes: number;
  autoDisconnectOnLimit: boolean;
  isBlocked: boolean;
  blockReason: string | null;
}

export interface VerifySubscribeResponse {
  verified: boolean;
  outcome:
    | 'verified'
    | 'invalid_email'
    | 'not_subscribed'
    | 'subscriptions_private'
    | 'channel_not_found'
    | 'api_not_configured'
    | 'api_error'
    | 'blocked'
    | 'rate_limited'
    | 'suspicious';
  message: string;
  verificationMethod?: 'email_verification' | 'youtube_api_key' | 'demo_sandbox';
  userChannelTitle?: string | null;
  ssid?: string;
  wifiPassword?: string;
  wifiQrString?: string;
  logId?: number;
  e2eeFingerprint?: string;
  quotaLimitMb?: number;
  sessionLimitMinutes?: number;
  usedKb?: number;
  startedAt?: string;
}

export interface WifiSessionItem {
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

export interface DeviceLogItem {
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

export interface BlockedDeviceItem {
  id: number;
  device_id: string;
  ip_address: string | null;
  device_name: string;
  reason: string;
  blocked_by: string;
  is_active: number;
  created_at: string;
}

export interface SecurityAlertItem {
  id: number;
  alert_type: string;
  severity: 'high' | 'medium' | 'low';
  device_id: string;
  ip_address: string;
  message: string;
  is_resolved: number;
  created_at: string;
}

export interface TrafficSnapshotItem {
  id: number;
  bucket_label: string;
  connected_devices: number;
  verified_count: number;
  blocked_count: number;
  bandwidth_mb: number;
  created_at: string;
}

export interface PortalSettingsRecord {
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

export interface AdminDashboardPayload {
  stats: {
    activeDevicesCount: number;
    totalGrantedCount: number;
    blockedDevicesCount: number;
    unresolvedAlertsCount: number;
    totalTrafficMb: number;
    activeSessionsCount: number;
    disconnectedLimitCount: number;
  };
  traffic: TrafficSnapshotItem[];
  logs: DeviceLogItem[];
  blocked: BlockedDeviceItem[];
  alerts: SecurityAlertItem[];
  sessions: WifiSessionItem[];
  settings: PortalSettingsRecord;
  activities: MosqueActivityItem[];
  apiConfigured: boolean;
  youtubeApiStatus?: {
    fetchedFromApi: boolean;
    apiStatusMessage: string | null;
  };
}
