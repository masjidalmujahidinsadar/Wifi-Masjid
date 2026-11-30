import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  BellRing,
  CalendarClock,
  CheckCircle2,
  HeartHandshake,
  Image as ImageIcon,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  WifiOff,
} from 'lucide-react';
import type { AdminDashboardPayload, PortalSettingsRecord } from '../types';

interface AdminDashboardProps {
  token: string;
  onLogout: () => void;
  onSettingsUpdated: () => Promise<void>;
}

type AdminTab = 'overview' | 'devices' | 'alerts' | 'settings';
type LogFilter = 'all' | 'granted' | 'denied' | 'blocked' | 'suspicious';

export function AdminDashboard({ token, onLogout, onSettingsUpdated }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Manual block form
  const [manualDeviceId, setManualDeviceId] = useState<string>('');
  const [manualIp, setManualIp] = useState<string>('');
  const [manualDeviceName, setManualDeviceName] = useState<string>('');
  const [manualReason, setManualReason] = useState<string>('');
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Settings form
  const [settingsForm, setSettingsForm] = useState<PortalSettingsRecord | null>(null);
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [uploadingMediaKind, setUploadingMediaKind] = useState<'hero' | 'logo' | 'qris' | null>(null);

  // New Mosque Activity form
  const [actTitle, setActTitle] = useState<string>('');
  const [actCategory, setActCategory] = useState<string>('Kajian Rutin');
  const [actSchedule, setActSchedule] = useState<string>('');
  const [actLocation, setActLocation] = useState<string>('Ruang Utama Masjid');
  const [actSpeaker, setActSpeaker] = useState<string>('');
  const [actDescription, setActDescription] = useState<string>('');
  const [isAddingActivity, setIsAddingActivity] = useState<boolean>(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmClearAllUsers, setConfirmClearAllUsers] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3200);
  };

  const fetchDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoading(true);
      try {
        const res = await fetch('/api/admin/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          onLogout();
          return;
        }
        if (!res.ok) {
          throw new Error('Gagal memuat data dashboard.');
        }
        const json = (await res.json()) as AdminDashboardPayload;
        setData(json);
        setSettingsForm((prev) => prev ?? json.settings);
        setErrorMsg(null);
      } catch {
        setErrorMsg('Gagal menyinkronkan data dari server.');
      } finally {
        setIsLoading(false);
      }
    },
    [token, onLogout]
  );

  useEffect(() => {
    void fetchDashboard(false);
    const timer = window.setInterval(() => {
      void fetchDashboard(true);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [fetchDashboard]);

  const activeBlockedSet = useMemo(() => {
    const set = new Set<string>();
    data?.blocked.forEach((b) => {
      if (b.is_active === 1) set.add(b.device_id);
    });
    return set;
  }, [data?.blocked]);

  const filteredLogs = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.logs.filter((log) => {
      if (logFilter !== 'all' && log.status !== logFilter) return false;
      if (!q) return true;
      return (
        log.device_name.toLowerCase().includes(q) ||
        log.device_id.toLowerCase().includes(q) ||
        log.ip_address.toLowerCase().includes(q) ||
        log.youtube_input.toLowerCase().includes(q) ||
        (log.youtube_channel_title ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, logFilter, searchQuery]);

  const handleBlockDevice = async (params: {
    deviceId: string;
    ipAddress?: string | null;
    deviceName: string;
    reason?: string;
  }) => {
    const res = await fetch('/api/admin/devices/block', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        deviceId: params.deviceId,
        ipAddress: params.ipAddress ?? '',
        deviceName: params.deviceName,
        reason: params.reason || 'Diblokir manual melalui Panel Kontrol Admin',
      }),
    });

    if (res.ok) {
      showToast(`Perangkat ${params.deviceName} (${params.deviceId}) berhasil diblokir.`);
      await fetchDashboard(true);
    }
  };

  const handleUnblockDevice = async (deviceId: string) => {
    const res = await fetch('/api/admin/devices/unblock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ deviceId }),
    });
    if (res.ok) {
      showToast(`Blokir perangkat ${deviceId} telah dicabut.`);
      await fetchDashboard(true);
    }
  };

  const handleManualBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualDeviceId.trim()) return;
    await handleBlockDevice({
      deviceId: manualDeviceId.trim(),
      ipAddress: manualIp.trim() || null,
      deviceName: manualDeviceName.trim() || manualDeviceId.trim(),
      reason: manualReason.trim() || 'Pemblokiran manual oleh Admin',
    });
    setManualDeviceId('');
    setManualIp('');
    setManualDeviceName('');
    setManualReason('');
  };

  const handleDisconnectSession = async (deviceId: string, deviceName: string) => {
    const res = await fetch('/api/admin/sessions/disconnect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        deviceId,
        deviceName,
        reason: 'Jaringan WiFi diputus oleh Admin Masjid.',
      }),
    });
    if (res.ok) {
      showToast(`Jaringan WiFi perangkat ${deviceName} berhasil diputus.`);
      await fetchDashboard(true);
    }
  };

  const handleResetSession = async (deviceId: string, deviceName: string) => {
    const res = await fetch('/api/admin/sessions/reset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ deviceId }),
    });
    if (res.ok) {
      showToast(`Kuota & waktu WiFi perangkat ${deviceName} berhasil direset.`);
      await fetchDashboard(true);
    }
  };

  const handleDeleteLog = async (id: number, deviceName: string) => {
    const res = await fetch(`/api/admin/logs/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast(`Catatan log perangkat ${deviceName} berhasil dihapus.`);
      await fetchDashboard(true);
    }
  };

  const handleDeleteUser = async (deviceId: string, deviceName: string) => {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setConfirmDeleteUserId(null);
      showToast(`Seluruh data user ${deviceName} (${deviceId}) berhasil dihapus.`);
      await fetchDashboard(true);
    }
  };

  const handleClearAllUserData = async () => {
    const res = await fetch('/api/admin/users/clear-history', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setConfirmClearAllUsers(false);
      showToast('Seluruh riwayat sesi dan log user berhasil dihapus.');
      await fetchDashboard(true);
    }
  };

  const handleResolveAlert = async (id: number) => {
    const res = await fetch(`/api/admin/alerts/${id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast('Notifikasi keamanan ditandai selesai.');
      await fetchDashboard(true);
    }
  };

  const handleResolveAllAlerts = async () => {
    const res = await fetch('/api/admin/alerts/resolve-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast('Seluruh notifikasi keamanan ditandai selesai.');
      await fetchDashboard(true);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setIsSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          masjid_name: settingsForm.masjid_name,
          invitation_headline: settingsForm.invitation_headline,
          invitation_body: settingsForm.invitation_body,
          youtube_channel_name: settingsForm.youtube_channel_name,
          youtube_handle: settingsForm.youtube_handle,
          youtube_channel_id: settingsForm.youtube_channel_id,
          youtube_channel_url: settingsForm.youtube_channel_url,
          instagram_handle: settingsForm.instagram_handle,
          instagram_url: settingsForm.instagram_url,
          wifi_ssid: settingsForm.wifi_ssid,
          wifi_password: settingsForm.wifi_password,
          hero_image_url: settingsForm.hero_image_url,
          logo_image_url: settingsForm.logo_image_url,
          donation_headline: settingsForm.donation_headline,
          donation_description: settingsForm.donation_description,
          donation_bank_name: settingsForm.donation_bank_name,
          donation_account_number: settingsForm.donation_account_number,
          donation_account_holder: settingsForm.donation_account_holder,
          donation_qris_url: settingsForm.donation_qris_url,
          donation_contact: settingsForm.donation_contact,
          wifi_quota_mb: settingsForm.wifi_quota_mb,
          wifi_session_minutes: settingsForm.wifi_session_minutes,
          auto_disconnect_on_limit: settingsForm.auto_disconnect_on_limit === 1,
          sandbox_mode: settingsForm.sandbox_mode === 1,
        }),
      });
      const body = (await res.json()) as { settings?: PortalSettingsRecord; error?: string };
      if (!res.ok) {
        showToast(body.error || 'Gagal menyimpan pengaturan.');
        return;
      }
      if (body.settings) setSettingsForm(body.settings);
      await fetchDashboard(true);
      await onSettingsUpdated();
      showToast('Pengaturan portal, kegiatan, donasi, dan WiFi berhasil disimpan.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actTitle.trim() || !actSchedule.trim() || !actDescription.trim()) return;
    setIsAddingActivity(true);
    try {
      const res = await fetch('/api/admin/activities', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: actTitle.trim(),
          category: actCategory.trim() || 'Kajian Rutin',
          schedule_text: actSchedule.trim(),
          location: actLocation.trim() || 'Masjid Al-Mujahidin',
          speaker: actSpeaker.trim() || 'Takmir Masjid',
          description: actDescription.trim(),
        }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(body.error || 'Gagal menambah kegiatan masjid.');
        return;
      }
      setActTitle('');
      setActSchedule('');
      setActSpeaker('');
      setActDescription('');
      await fetchDashboard(true);
      await onSettingsUpdated();
      showToast('Kegiatan masjid berhasil ditambahkan.');
    } finally {
      setIsAddingActivity(false);
    }
  };

  const handleDeleteActivity = async (id: number) => {
    const res = await fetch(`/api/admin/activities/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchDashboard(true);
      await onSettingsUpdated();
      showToast('Kegiatan masjid berhasil dihapus.');
    }
  };

  const handleUploadMedia = async (kind: 'hero' | 'logo' | 'qris', file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Format gambar harus PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 2_500_000) {
      showToast('Ukuran gambar maksimal 2,5 MB.');
      return;
    }

    setUploadingMediaKind(kind);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/admin/media/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ kind, dataUrl }),
      });

      const body = (await res.json()) as {
        url?: string;
        settings?: PortalSettingsRecord;
        error?: string;
      };

      if (!res.ok || !body.settings) {
        showToast(body.error || 'Gagal mengunggah gambar.');
        return;
      }

      setSettingsForm(body.settings);
      await fetchDashboard(true);
      await onSettingsUpdated();
      showToast(
        kind === 'hero'
          ? 'Foto utama portal berhasil diganti.'
          : kind === 'logo'
          ? 'Logo masjid berhasil diganti.'
          : 'Gambar QRIS donasi berhasil diperbarui.'
      );
    } catch {
      showToast('Terjadi kesalahan saat mengunggah file gambar.');
    } finally {
      setUploadingMediaKind(null);
    }
  };

  const handleResetMedia = async (kind: 'hero' | 'logo' | 'qris') => {
    setUploadingMediaKind(kind);
    try {
      const res = await fetch('/api/admin/media/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ kind }),
      });
      const body = (await res.json()) as { settings?: PortalSettingsRecord; error?: string };
      if (!res.ok || !body.settings) {
        showToast(body.error || 'Gagal mengembalikan gambar bawaan.');
        return;
      }
      setSettingsForm(body.settings);
      await fetchDashboard(true);
      await onSettingsUpdated();
      showToast(
        kind === 'hero'
          ? 'Foto utama dikembalikan ke gambar bawaan.'
          : kind === 'logo'
          ? 'Logo dikembalikan ke logo bawaan.'
          : 'Gambar QRIS donasi telah dihapus.'
      );
    } finally {
      setUploadingMediaKind(null);
    }
  };

  const maxTrafficMb = useMemo(() => {
    if (!data?.traffic.length) return 100;
    return Math.max(...data.traffic.map((t) => t.bandwidth_mb), 10);
  }, [data?.traffic]);

  const unresolvedAlerts = useMemo(
    () => (data?.alerts ?? []).filter((a) => a.is_resolved === 0),
    [data?.alerts]
  );

  return (
    <div className="min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] bg-[#F8FAFC] text-[#0F1F1A] flex flex-col lg:flex-row">
      {/* Sidebar (2x2 Compact Grid on Mobile, Fixed Sidebar on Desktop) */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-emerald-950/10 p-3 sm:p-4 lg:p-5 shrink-0 flex flex-col justify-between gap-3 lg:gap-4">
        <div className="space-y-2 lg:space-y-1.5">
          <p className="hidden lg:block px-3 py-1.5 text-xs font-medium text-[#4A5D55]">
            Panel Kontrol Takmir
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`w-full flex items-center justify-center lg:justify-start gap-2 px-3 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-[#047857] text-white'
                  : 'bg-[#FAFBF9] lg:bg-transparent text-[#4A5D55] hover:bg-[#F2F5F3] hover:text-[#0F1F1A]'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Ringkasan</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('devices')}
              className={`w-full flex items-center justify-center lg:justify-between gap-1.5 px-3 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'devices'
                  ? 'bg-[#047857] text-white'
                  : 'bg-[#FAFBF9] lg:bg-transparent text-[#4A5D55] hover:bg-[#F2F5F3] hover:text-[#0F1F1A]'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Perangkat &amp; Log</span>
              </span>
              {data ? (
                <span className="font-mono text-xs tabular-nums opacity-85">{data.logs.length}</span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className={`w-full flex items-center justify-center lg:justify-between gap-1.5 px-3 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'alerts'
                  ? 'bg-[#047857] text-white'
                  : 'bg-[#FAFBF9] lg:bg-transparent text-[#4A5D55] hover:bg-[#F2F5F3] hover:text-[#0F1F1A]'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Notifikasi</span>
              </span>
              {unresolvedAlerts.length > 0 ? (
                <span
                  className={`font-mono text-xs tabular-nums font-semibold ${
                    activeTab === 'alerts' ? 'text-white' : 'text-red-600'
                  }`}
                >
                  {unresolvedAlerts.length}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center justify-center lg:justify-start gap-2 px-3 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[#047857] text-white'
                  : 'bg-[#FAFBF9] lg:bg-transparent text-[#4A5D55] hover:bg-[#F2F5F3] hover:text-[#0F1F1A]'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Pengaturan</span>
            </button>
          </div>
        </div>

        <div className="hidden lg:block pt-4 border-t border-emerald-950/10">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] text-sm font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Keluar Admin</span>
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
        {/* Contextual Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-emerald-950/10">
          <div>
            <p className="text-xs text-[#4A5D55] mb-0.5">
              Dashboard Admin <span aria-hidden="true">/</span>{' '}
              {activeTab === 'overview'
                ? 'Ringkasan & Trafik'
                : activeTab === 'devices'
                ? 'Perangkat & Log Login'
                : activeTab === 'alerts'
                ? 'Notifikasi Percobaan Mencurigakan'
                : 'Pengaturan Portal & WiFi'}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F1F1A]">
              {data?.settings.masjid_name ?? 'Masjid Al-Mujahidin'}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchDashboard(false)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#0F1F1A] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Segarkan Data</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {actionToast ? (
          <div className="p-3.5 rounded-lg bg-[#047857] text-white text-sm font-medium flex items-center justify-between gap-3">
            <span>{actionToast}</span>
            <button
              type="button"
              onClick={() => setActionToast(null)}
              className="text-xs underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
        ) : null}

        {errorMsg ? (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {errorMsg}
          </div>
        ) : null}

        {/* Automatic Suspicious Access Notification Banner */}
        {unresolvedAlerts.length > 0 && activeTab !== 'alerts' ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-red-950">
                  {unresolvedAlerts.length} Notifikasi Percobaan Akses Mencurigakan Terdeteksi
                </p>
                <p className="text-xs text-red-800 mt-0.5">{unresolvedAlerts[0].message}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('alerts')}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Tinjau Notifikasi
              </button>
              <button
                type="button"
                onClick={() => void handleResolveAllAlerts()}
                className="px-3 py-1.5 text-xs font-medium text-red-800 bg-white border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Tandai Selesai
              </button>
            </div>
          </div>
        ) : null}

        {isLoading && !data ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-24 bg-white border border-emerald-950/10 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : data ? (
          <>
            {/* TAB 1: OVERVIEW & TRAFFIC */}
            {activeTab === 'overview' ? (
              <div className="space-y-6">
                {/* 4 KPI Summary Strip */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-white border border-emerald-950/10 rounded-xl p-3.5 sm:p-5">
                    <p className="text-[11px] sm:text-xs text-[#4A5D55] mb-1">Perangkat Aktif (1 Jam)</p>
                    <p className="font-display text-xl sm:text-2xl font-bold text-[#0F1F1A] tabular-nums">
                      {data.stats.activeDevicesCount}
                    </p>
                    <p className="text-[11px] sm:text-xs text-[#047857] mt-1">Saluran E2EE Terverifikasi</p>
                  </div>

                  <div className="bg-white border border-emerald-950/10 rounded-xl p-3.5 sm:p-5">
                    <p className="text-[11px] sm:text-xs text-[#4A5D55] mb-1">Total Login Berhasil</p>
                    <p className="font-display text-xl sm:text-2xl font-bold text-[#0F1F1A] tabular-nums">
                      {data.stats.totalGrantedCount}
                    </p>
                    <p className="text-[11px] sm:text-xs text-[#4A5D55] mt-1">Tervalidasi Email</p>
                  </div>

                  <div className="bg-white border border-emerald-950/10 rounded-xl p-3.5 sm:p-5">
                    <p className="text-[11px] sm:text-xs text-[#4A5D55] mb-1">Total Trafik Terpantau</p>
                    <p className="font-display text-xl sm:text-2xl font-bold text-[#0F1F1A] tabular-nums">
                      {data.stats.totalTrafficMb.toLocaleString('id-ID')} MB
                    </p>
                    <p className="text-[11px] sm:text-xs text-[#4A5D55] mt-1">Akumulasi Sesi Jamaah</p>
                  </div>

                  <div className="bg-white border border-emerald-950/10 rounded-xl p-3.5 sm:p-5">
                    <p className="text-[11px] sm:text-xs text-[#4A5D55] mb-1">Perangkat Diblokir</p>
                    <p className="font-display text-xl sm:text-2xl font-bold text-[#0F1F1A] tabular-nums">
                      {data.stats.blockedDevicesCount}
                    </p>
                    <p className="text-[11px] sm:text-xs text-red-700 mt-1">
                      {data.stats.unresolvedAlertsCount} Peringatan Aktif
                    </p>
                  </div>
                </div>

                {/* Traffic Monitoring Chart */}
                <div className="bg-white border border-emerald-950/10 rounded-xl p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 sm:mb-6">
                    <div>
                      <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F1F1A]">
                        Pemantauan Trafik &amp; Perangkat Terhubung
                      </h2>
                      <p className="text-xs text-[#4A5D55]">
                        Distribusi penggunaan bandwidth (MB) dan jumlah perangkat aktif per interval waktu
                      </p>
                    </div>
                    <p className="text-xs text-[#4A5D55] tabular-nums">
                      SSID: <span className="font-mono text-[#0F1F1A]">{data.settings.wifi_ssid}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 sm:gap-3 items-end h-40 sm:h-52 pt-2 sm:pt-4">
                    {data.traffic.map((item) => {
                      const heightPct = Math.max(Math.round((item.bandwidth_mb / maxTrafficMb) * 100), 8);
                      return (
                        <div key={item.id} className="flex flex-col items-center h-full justify-end gap-1.5 sm:gap-2">
                          <span className="font-mono text-[11px] text-[#4A5D55] tabular-nums">
                            {item.bandwidth_mb.toFixed(0)}M
                          </span>
                          <div className="w-full max-w-[44px] flex-1 flex items-end bg-[#F2F5F3] rounded-md overflow-hidden">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className="w-full bg-[#047857] rounded-t-sm transition-all"
                              title={`${item.bucket_label}: ${item.bandwidth_mb} MB · ${item.connected_devices} perangkat`}
                            />
                          </div>
                          <div className="text-center">
                            <p className="font-mono text-[11px] font-medium text-[#0F1F1A] tabular-nums">
                              {item.bucket_label}
                            </p>
                            <p className="text-[11px] text-[#4A5D55] tabular-nums">
                              {item.connected_devices} dev
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Connected Devices Table / Mobile Cards */}
                <div className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                  <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-emerald-950/10 flex items-center justify-between gap-4">
                    <h2 className="font-display text-sm sm:text-base font-semibold text-[#0F1F1A]">
                      Aktivitas Login Perangkat Terbaru
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('devices')}
                      className="text-xs font-medium text-[#047857] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Lihat Semua
                    </button>
                  </div>

                  {data.logs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#4A5D55]">
                      Belum ada perangkat yang melakukan verifikasi login WiFi. Coba uji dari halaman Portal WiFi.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="md:hidden divide-y divide-emerald-950/10">
                        {data.logs.slice(0, 6).map((log) => {
                          const isBlocked = activeBlockedSet.has(log.device_id);
                          return (
                            <div key={log.id} className="p-4 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-medium text-sm text-[#0F1F1A] truncate">
                                    {log.device_name}
                                  </p>
                                  <p className="font-mono text-[11px] text-[#4A5D55] break-all">
                                    {log.device_id} · {log.ip_address}
                                  </p>
                                </div>
                                <span
                                  className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                                    log.status === 'granted'
                                      ? 'text-[#16A34A]'
                                      : log.status === 'blocked' || log.status === 'suspicious'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  {log.status === 'granted'
                                    ? 'Diizinkan'
                                    : log.status === 'blocked'
                                    ? 'Diblokir'
                                    : log.status === 'suspicious'
                                    ? 'Mencurigakan'
                                    : 'Ditolak'}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 text-xs text-[#4A5D55]">
                                <span className="truncate">
                                  {log.youtube_channel_title || log.youtube_input}
                                </span>
                                <span className="font-mono tabular-nums shrink-0">
                                  {new Date(log.created_at).toLocaleTimeString('id-ID', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                {isBlocked ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleUnblockDevice(log.device_id)}
                                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#047857] border border-[#047857]/30 hover:bg-[#F2F5F3] rounded-md cursor-pointer"
                                  >
                                    Cabut Blokir
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleBlockDevice({
                                        deviceId: log.device_id,
                                        ipAddress: log.ip_address,
                                        deviceName: log.device_name,
                                      })
                                    }
                                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                                  >
                                    Blokir Perangkat
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLog(log.id, log.device_name)}
                                  className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#4A5D55] border border-emerald-950/15 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-emerald-950/10 text-xs text-[#4A5D55] bg-[#FAFBF9]">
                              <th className="py-2.5 px-4 font-medium">Waktu</th>
                              <th className="py-2.5 px-4 font-medium">Perangkat</th>
                              <th className="py-2.5 px-4 font-medium">Email Jamaah</th>
                              <th className="py-2.5 px-4 font-medium">Status</th>
                              <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-950/10">
                            {data.logs.slice(0, 6).map((log) => {
                              const isBlocked = activeBlockedSet.has(log.device_id);
                              return (
                                <tr key={log.id} className="hover:bg-[#FAFBF9]">
                                  <td className="py-2.5 px-4 font-mono text-xs text-[#4A5D55] tabular-nums whitespace-nowrap">
                                    {new Date(log.created_at).toLocaleTimeString('id-ID', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                      second: '2-digit',
                                    })}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <p className="font-medium text-[#0F1F1A]">{log.device_name}</p>
                                    <p className="font-mono text-xs text-[#4A5D55]">
                                      {log.device_id} · {log.ip_address}
                                    </p>
                                  </td>
                                  <td className="py-2.5 px-4 text-xs text-[#4A5D55]">
                                    {log.youtube_channel_title || log.youtube_input}
                                  </td>
                                  <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                                    <span
                                      className={
                                        log.status === 'granted'
                                          ? 'text-[#16A34A]'
                                          : log.status === 'blocked' || log.status === 'suspicious'
                                          ? 'text-red-700'
                                          : 'text-amber-700'
                                      }
                                    >
                                      {log.status === 'granted'
                                        ? 'Diizinkan'
                                        : log.status === 'blocked'
                                        ? 'Diblokir'
                                        : log.status === 'suspicious'
                                        ? 'Mencurigakan'
                                        : 'Ditolak'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      {isBlocked ? (
                                        <button
                                          type="button"
                                          onClick={() => void handleUnblockDevice(log.device_id)}
                                          className="px-2.5 py-1 text-xs font-medium text-[#047857] border border-[#047857]/30 hover:bg-[#F2F5F3] rounded-md cursor-pointer"
                                        >
                                          Cabut Blokir
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleBlockDevice({
                                              deviceId: log.device_id,
                                              ipAddress: log.ip_address,
                                              deviceName: log.device_name,
                                            })
                                          }
                                          className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                                        >
                                          Blokir
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteLog(log.id, log.device_name)}
                                        title="Hapus log perangkat ini"
                                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#4A5D55] border border-emerald-950/15 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-md cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Hapus</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {/* TAB 2: DEVICES, LOGIN LOGS & MANUAL BLOCKING */}
            {activeTab === 'devices' ? (
              <div className="space-y-6">
                {/* Active WiFi Sessions & Per-User Usage Limits */}
                <div className="bg-white border border-emerald-950/10 rounded-xl p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#0F1F1A]">
                        Sesi WiFi User &amp; Batas Penggunaan
                      </h2>
                      <p className="text-xs text-[#4A5D55]">
                        Batas aktif: {data.settings.wifi_quota_mb > 0 ? `${data.settings.wifi_quota_mb} MB` : 'Kuota bebas'} ·{' '}
                        {data.settings.wifi_session_minutes > 0
                          ? `${data.settings.wifi_session_minutes} menit/sesi`
                          : 'Durasi bebas'}{' '}
                        ({data.settings.auto_disconnect_on_limit === 1 ? 'Putus Otomatis Aktif' : 'Pantau Saja'})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="self-start sm:self-auto text-xs font-medium text-[#047857] hover:underline cursor-pointer"
                    >
                      Ubah Batas di Pengaturan
                    </button>
                  </div>

                  {data.sessions.length === 0 ? (
                    <p className="py-5 text-center text-xs text-[#4A5D55] border-t border-emerald-950/10">
                      Belum ada sesi WiFi user yang aktif. Sesi tercatat otomatis setelah jamaah memverifikasi email.
                    </p>
                  ) : (
                    <div className="divide-y divide-emerald-950/10 border-t border-emerald-950/10">
                      {data.sessions.map((sess) => {
                        const usedMb = sess.used_kb / 1024;
                        const elapsedMin = Math.max(
                          0,
                          Math.floor((Date.now() - Date.parse(sess.started_at)) / 60_000)
                        );
                        const quotaPct =
                          sess.quota_limit_mb > 0
                            ? Math.min(100, Math.round((usedMb / sess.quota_limit_mb) * 100))
                            : 0;
                        const timePct =
                          sess.session_limit_minutes > 0
                            ? Math.min(
                                100,
                                Math.round((elapsedMin / sess.session_limit_minutes) * 100)
                              )
                            : 0;

                        return (
                          <div
                            key={sess.id}
                            className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-sm text-[#0F1F1A]">
                                  {sess.device_name}
                                </span>
                                <span className="font-mono text-[11px] text-[#4A5D55]">
                                  {sess.device_id} · {sess.ip_address}
                                </span>
                                <span
                                  className={`text-xs font-semibold ${
                                    sess.status === 'active'
                                      ? 'text-[#16A34A]'
                                      : 'text-red-700'
                                  }`}
                                >
                                  {sess.status === 'active'
                                    ? 'Tersambung'
                                    : sess.status === 'limit_exceeded'
                                    ? 'Melewati Batas (Diputus)'
                                    : 'Diputus Admin'}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl text-[11px] font-mono text-[#4A5D55]">
                                <div>
                                  <div className="flex justify-between mb-1">
                                    <span>Kuota Data</span>
                                    <span className="tabular-nums text-[#0F1F1A]">
                                      {usedMb.toFixed(1)}
                                      {sess.quota_limit_mb > 0 ? ` / ${sess.quota_limit_mb} MB` : ' MB'}
                                    </span>
                                  </div>
                                  {sess.quota_limit_mb > 0 ? (
                                    <div className="h-1.5 bg-[#F2F5F3] rounded-full overflow-hidden">
                                      <div
                                        style={{ width: `${quotaPct}%` }}
                                        className={`h-full rounded-full ${
                                          quotaPct >= 90 ? 'bg-red-600' : 'bg-[#047857]'
                                        }`}
                                      />
                                    </div>
                                  ) : null}
                                </div>

                                <div>
                                  <div className="flex justify-between mb-1">
                                    <span>Durasi Sesi</span>
                                    <span className="tabular-nums text-[#0F1F1A]">
                                      {elapsedMin}
                                      {sess.session_limit_minutes > 0
                                        ? ` / ${sess.session_limit_minutes} mnt`
                                        : ' mnt'}
                                    </span>
                                  </div>
                                  {sess.session_limit_minutes > 0 ? (
                                    <div className="h-1.5 bg-[#F2F5F3] rounded-full overflow-hidden">
                                      <div
                                        style={{ width: `${timePct}%` }}
                                        className={`h-full rounded-full ${
                                          timePct >= 90 ? 'bg-red-600' : 'bg-[#047857]'
                                        }`}
                                      />
                                    </div>
                                  ) : null}
                                </div>
                              </div>

                              {sess.disconnect_reason ? (
                                <p className="text-xs text-red-700">{sess.disconnect_reason}</p>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {sess.status === 'active' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDisconnectSession(sess.device_id, sess.device_name)
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] flex-1 md:flex-none text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Putus Jaringan</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleResetSession(sess.device_id, sess.device_name)
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] flex-1 md:flex-none text-xs font-medium text-[#047857] bg-[#F2F5F3] border border-[#047857]/25 hover:bg-emerald-950/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Reset Kuota &amp; Izinkan</span>
                                </button>
                              )}

                              {confirmDeleteUserId === sess.device_id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleDeleteUser(sess.device_id, sess.device_name)
                                    }
                                    className="inline-flex items-center justify-center gap-1 px-3 py-2 min-h-[40px] text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    <span>Yakin Hapus</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(null)}
                                    className="inline-flex items-center justify-center px-2.5 py-2 min-h-[40px] text-xs font-medium text-[#4A5D55] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(sess.device_id)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-[#4A5D55] bg-white border border-emerald-950/15 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Hapus Data</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Manual Device Block Form */}
                <div className="bg-white border border-emerald-950/10 rounded-xl p-4 sm:p-6">
                  <h2 className="font-display text-base font-semibold text-[#0F1F1A] mb-1">
                    Pemblokiran Perangkat Secara Manual
                  </h2>
                  <p className="text-xs text-[#4A5D55] mb-4">
                    Blokir perangkat tertentu berdasarkan ID Perangkat atau Alamat IP langsung dari panel kontrol.
                  </p>

                  <form
                    onSubmit={handleManualBlockSubmit}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
                  >
                    <input
                      type="text"
                      value={manualDeviceId}
                      onChange={(e) => setManualDeviceId(e.target.value)}
                      placeholder="ID Perangkat (mis. DEV-...)"
                      className="px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#047857]"
                      required
                    />
                    <input
                      type="text"
                      value={manualIp}
                      onChange={(e) => setManualIp(e.target.value)}
                      placeholder="Alamat IP (opsional)"
                      className="px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#047857]"
                    />
                    <input
                      type="text"
                      value={manualDeviceName}
                      onChange={(e) => setManualDeviceName(e.target.value)}
                      placeholder="Nama Perangkat"
                      className="px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#047857]"
                    />
                    <input
                      type="text"
                      value={manualReason}
                      onChange={(e) => setManualReason(e.target.value)}
                      placeholder="Alasan pemblokiran"
                      className="px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#047857]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Ban className="w-4 h-4" aria-hidden="true" />
                      <span>Blokir Perangkat</span>
                    </button>
                  </form>

                  {data.blocked.length > 0 ? (
                    <div className="mt-5 pt-4 border-t border-emerald-950/10">
                      <p className="text-xs font-medium text-[#4A5D55] mb-2">
                        Daftar Perangkat Terblokir Saat Ini ({data.blocked.length})
                      </p>
                      <div className="divide-y divide-emerald-950/10 border border-emerald-950/10 rounded-lg">
                        {data.blocked.map((blk) => (
                          <div
                            key={blk.id}
                            className="p-3.5 sm:px-4 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[#0F1F1A]">{blk.device_name}</span>{' '}
                              <span className="font-mono text-[#4A5D55] break-all">
                                · {blk.device_id} {blk.ip_address ? `· ${blk.ip_address}` : ''}
                              </span>
                              <p className="text-[#4A5D55] mt-0.5">Alasan: {blk.reason}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleUnblockDevice(blk.device_id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] w-full sm:w-auto text-xs font-medium text-[#047857] bg-[#F2F5F3] hover:bg-emerald-950/10 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Buka Blokir</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Full Device Login Logs Table / Mobile Cards */}
                <div className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                  <div className="p-4 sm:p-5 border-b border-emerald-950/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 bg-[#F2F5F3] rounded-lg overflow-x-auto">
                      {(
                        [
                          { id: 'all', label: 'Semua' },
                          { id: 'granted', label: 'Diizinkan' },
                          { id: 'denied', label: 'Ditolak' },
                          { id: 'blocked', label: 'Diblokir' },
                          { id: 'suspicious', label: 'Mencurigakan' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setLogFilter(tab.id)}
                          className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            logFilter === tab.id
                              ? 'bg-white text-[#0F1F1A] shadow-xs'
                              : 'text-[#4A5D55] hover:text-[#0F1F1A]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
                      <div className="relative w-full md:w-64">
                        <Search
                          className="w-4 h-4 text-[#4A5D55] absolute left-3 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari perangkat, IP, atau email..."
                          className="w-full pl-9 pr-3 py-2.5 min-h-[44px] text-base sm:text-xs bg-[#FAFBF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#047857]"
                        />
                      </div>

                      {data.logs.length > 0 || data.sessions.length > 0 ? (
                        confirmClearAllUsers ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleClearAllUserData()}
                              className="px-3 py-2 min-h-[44px] text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              Konfirmasi Hapus Semua
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearAllUsers(false)}
                              className="px-3 py-2 min-h-[44px] text-xs font-medium text-[#4A5D55] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClearAllUsers(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Hapus Semua Data</span>
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>

                  {filteredLogs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#4A5D55]">
                      Tidak ada catatan log perangkat yang sesuai filter.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="md:hidden divide-y divide-emerald-950/10">
                        {filteredLogs.map((log) => {
                          const isBlocked = activeBlockedSet.has(log.device_id);
                          return (
                            <div key={log.id} className="p-4 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-medium text-sm text-[#0F1F1A] truncate">
                                    {log.device_name}
                                  </p>
                                  <p className="font-mono text-[11px] text-[#4A5D55] break-all">
                                    {log.device_id} · {log.ip_address}
                                  </p>
                                </div>
                                <span
                                  className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                                    log.status === 'granted'
                                      ? 'text-[#16A34A]'
                                      : log.status === 'blocked' || log.status === 'suspicious'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                  }`}
                                >
                                  {log.status === 'granted'
                                    ? 'Diizinkan'
                                    : log.status === 'blocked'
                                    ? 'Diblokir'
                                    : log.status === 'suspicious'
                                    ? 'Mencurigakan'
                                    : 'Ditolak'}
                                </span>
                              </div>

                              <div className="text-xs text-[#4A5D55] space-y-0.5">
                                <p className="text-[#0F1F1A] font-medium truncate">
                                  {log.youtube_channel_title || log.youtube_input}
                                </p>
                                <p className="line-clamp-2">{log.reason}</p>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#4A5D55]">
                                <span>
                                  {new Date(log.created_at).toLocaleString('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                                <span className="tabular-nums">
                                  {log.traffic_kb} KB ·{' '}
                                  {log.e2ee_verified ? log.e2ee_fingerprint || 'AES-GCM' : '—'}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                {isBlocked ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleUnblockDevice(log.device_id)}
                                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#047857] border border-[#047857]/30 hover:bg-[#F2F5F3] rounded-md cursor-pointer"
                                  >
                                    Buka Blokir
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleBlockDevice({
                                        deviceId: log.device_id,
                                        ipAddress: log.ip_address,
                                        deviceName: log.device_name,
                                      })
                                    }
                                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                                  >
                                    Blokir Perangkat
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLog(log.id, log.device_name)}
                                  className="inline-flex items-center justify-center gap-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#4A5D55] border border-emerald-950/15 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-emerald-950/10 text-xs text-[#4A5D55] bg-[#FAFBF9]">
                              <th className="py-2.5 px-4 font-medium">Waktu</th>
                              <th className="py-2.5 px-4 font-medium">Perangkat &amp; IP</th>
                              <th className="py-2.5 px-4 font-medium">Email &amp; Metode</th>
                              <th className="py-2.5 px-4 font-medium">E2EE</th>
                              <th className="py-2.5 px-4 font-medium text-right">Trafik</th>
                              <th className="py-2.5 px-4 font-medium">Status</th>
                              <th className="py-2.5 px-4 font-medium text-right">Kontrol</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-950/10">
                            {filteredLogs.map((log) => {
                              const isBlocked = activeBlockedSet.has(log.device_id);
                              return (
                                <tr key={log.id} className="hover:bg-[#FAFBF9]">
                                  <td className="py-2.5 px-4 font-mono text-xs text-[#4A5D55] tabular-nums whitespace-nowrap">
                                    {new Date(log.created_at).toLocaleString('id-ID', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <p className="font-medium text-[#0F1F1A]">{log.device_name}</p>
                                    <p className="font-mono text-xs text-[#4A5D55]">
                                      {log.device_id} · {log.ip_address}
                                    </p>
                                  </td>
                                  <td className="py-2.5 px-4 text-xs">
                                    <p className="text-[#0F1F1A]">
                                      {log.youtube_channel_title || log.youtube_input}
                                    </p>
                                    <p className="text-[#4A5D55] truncate max-w-xs" title={log.reason}>
                                      {log.reason}
                                    </p>
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-xs text-[#4A5D55] whitespace-nowrap">
                                    {log.e2ee_verified ? log.e2ee_fingerprint || 'AES-GCM' : '—'}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-xs text-right tabular-nums whitespace-nowrap">
                                    {log.traffic_kb} KB
                                  </td>
                                  <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                                    <span
                                      className={
                                        log.status === 'granted'
                                          ? 'text-[#16A34A]'
                                          : log.status === 'blocked' || log.status === 'suspicious'
                                          ? 'text-red-700'
                                          : 'text-amber-700'
                                      }
                                    >
                                      {log.status === 'granted'
                                        ? 'Diizinkan'
                                        : log.status === 'blocked'
                                        ? 'Diblokir'
                                        : log.status === 'suspicious'
                                        ? 'Mencurigakan'
                                        : 'Ditolak'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      {isBlocked ? (
                                        <button
                                          type="button"
                                          onClick={() => void handleUnblockDevice(log.device_id)}
                                          className="px-2.5 py-1 text-xs font-medium text-[#047857] border border-[#047857]/30 hover:bg-[#F2F5F3] rounded-md cursor-pointer"
                                        >
                                          Buka Blokir
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleBlockDevice({
                                              deviceId: log.device_id,
                                              ipAddress: log.ip_address,
                                              deviceName: log.device_name,
                                            })
                                          }
                                          className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                                        >
                                          Blokir
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteLog(log.id, log.device_name)}
                                        title="Hapus catatan log ini"
                                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#4A5D55] border border-emerald-950/15 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-md cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Hapus</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {/* TAB 3: AUTOMATIC SUSPICIOUS ACCESS ALERTS */}
            {activeTab === 'alerts' ? (
              <div className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-emerald-950/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#0F1F1A]">
                      Log Notifikasi Percobaan Akses Mencurigakan
                    </h2>
                    <p className="text-xs text-[#4A5D55]">
                      Dipicu otomatis saat terdeteksi brute-force, perangkat terblokir mencoba masuk, atau gangguan paket E2EE.
                    </p>
                  </div>
                  {unresolvedAlerts.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleResolveAllAlerts()}
                      className="px-3.5 py-2 min-h-[40px] w-full sm:w-auto text-xs font-medium text-[#047857] border border-[#047857]/30 hover:bg-[#F2F5F3] rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Tandai Semua Selesai
                    </button>
                  ) : null}
                </div>

                {data.alerts.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-[#047857] mx-auto" aria-hidden="true" />
                    <p className="text-sm font-medium text-[#0F1F1A]">
                      Tidak Ada Percobaan Mencurigakan
                    </p>
                    <p className="text-xs text-[#4A5D55]">
                      Seluruh aktivitas verifikasi WiFi saat ini berjalan normal.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-emerald-950/10">
                    {data.alerts.map((alert) => {
                      const isBlocked = activeBlockedSet.has(alert.device_id);
                      return (
                        <div
                          key={alert.id}
                          className={`p-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4 ${
                            alert.is_resolved === 0 ? 'bg-red-50/40' : ''
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                              <span
                                className={`font-semibold ${
                                  alert.severity === 'high'
                                    ? 'text-red-700'
                                    : alert.severity === 'medium'
                                    ? 'text-amber-700'
                                    : 'text-[#4A5D55]'
                                }`}
                              >
                                Risiko{' '}
                                {alert.severity === 'high'
                                  ? 'Tinggi'
                                  : alert.severity === 'medium'
                                  ? 'Sedang'
                                  : 'Rendah'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#4A5D55] break-all">
                                {alert.device_id} · {alert.ip_address}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#4A5D55] tabular-nums">
                                {new Date(alert.created_at).toLocaleString('id-ID')}
                              </span>
                            </div>
                            <p className="text-sm text-[#0F1F1A] font-medium">{alert.message}</p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {!isBlocked && alert.device_id !== 'unknown' && alert.device_id !== 'admin-portal' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleBlockDevice({
                                    deviceId: alert.device_id,
                                    ipAddress: alert.ip_address,
                                    deviceName: alert.device_id,
                                    reason: alert.message,
                                  })
                                }
                                className="flex-1 sm:flex-none px-3 py-2 min-h-[40px] text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md whitespace-nowrap cursor-pointer"
                              >
                                Blokir Perangkat
                              </button>
                            ) : null}

                            {alert.is_resolved === 0 ? (
                              <button
                                type="button"
                                onClick={() => void handleResolveAlert(alert.id)}
                                className="flex-1 sm:flex-none px-3 py-2 min-h-[40px] text-xs font-medium text-[#0F1F1A] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-md whitespace-nowrap cursor-pointer"
                              >
                                Tandai Selesai
                              </button>
                            ) : (
                              <span className="text-xs text-[#4A5D55]">Sudah Ditinjau</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {/* TAB 4: PORTAL, YOUTUBE & WIFI SETTINGS */}
            {activeTab === 'settings' && settingsForm ? (
              <div className="bg-white border border-emerald-950/10 rounded-xl p-4 sm:p-6 max-w-3xl">
                <h2 className="font-display text-lg font-semibold text-[#0F1F1A] mb-1">
                  Pengaturan Kanal YouTube, Ajakan Portal &amp; WiFi Masjid
                </h2>
                <p className="text-xs text-[#4A5D55] mb-6">
                  Perubahan pada halaman ini langsung berlaku pada halaman utama portal jamaah dan respons enkripsi E2EE.
                </p>

                <div className="mb-6 p-4 rounded-lg border bg-[#F2F5F3] border-[#047857]/25 text-xs sm:text-sm text-[#0F1F1A]">
                  <span>
                    <strong>Metode Verifikasi WiFi Aktif:</strong> Verifikasi Email Jamaah + Enkripsi End-to-End (ECDH P-256 + AES-256-GCM). Kanal YouTube di bawah tetap ditampilkan di portal sebagai ajakan dakwah.
                  </span>
                </div>

                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Nama Masjid / Majelis
                      </label>
                      <input
                        type="text"
                        value={settingsForm.masjid_name}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, masjid_name: e.target.value })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Nama Channel YouTube
                      </label>
                      <input
                        type="text"
                        value={settingsForm.youtube_channel_name}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            youtube_channel_name: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                      Judul Ajakan Subscribe (Halaman Utama)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.invitation_headline}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, invitation_headline: e.target.value })
                      }
                      className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                      Kalimat Ajakan Jamaah
                    </label>
                    <textarea
                      rows={3}
                      value={settingsForm.invitation_body}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, invitation_body: e.target.value })
                      }
                      className="w-full px-3 py-2.5 text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Handle YouTube Masjid
                      </label>
                      <input
                        type="text"
                        value={settingsForm.youtube_handle}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, youtube_handle: e.target.value })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        YouTube Channel ID (UC...)
                      </label>
                      <input
                        type="text"
                        value={settingsForm.youtube_channel_id}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, youtube_channel_id: e.target.value })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                      Link Channel YouTube (dengan ?sub_confirmation=1)
                    </label>
                    <input
                      type="url"
                      value={settingsForm.youtube_channel_url}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, youtube_channel_url: e.target.value })
                      }
                      className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Username Instagram Masjid
                      </label>
                      <input
                        type="text"
                        value={settingsForm.instagram_handle}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, instagram_handle: e.target.value })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Link Instagram Masjid
                      </label>
                      <input
                        type="url"
                        value={settingsForm.instagram_url}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, instagram_url: e.target.value })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                  </div>

                  {/* Foto Utama & Logo Masjid */}
                  <div className="pt-4 border-t border-emerald-950/10 space-y-4">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[#0F1F1A] flex items-center gap-2">
                        <ImageIcon className="w-4 h-4 text-[#047857]" aria-hidden="true" />
                        <span>Foto Utama &amp; Logo Portal Masjid</span>
                      </h3>
                      <p className="text-xs text-[#4A5D55] mt-0.5">
                        Unggah gambar langsung (PNG, JPG, WebP maks. 2,5 MB) atau masukkan tautan URL gambar.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Hero Photo Control */}
                      <div className="p-4 rounded-xl bg-[#FAFBF9] border border-emerald-950/10 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0F1F1A]">
                            Foto Utama Masjid (16:9)
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleResetMedia('hero')}
                            disabled={uploadingMediaKind === 'hero'}
                            className="inline-flex items-center gap-1 text-[11px] text-[#4A5D55] hover:text-[#0F1F1A] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Reset</span>
                          </button>
                        </div>

                        <div className="aspect-video w-full rounded-lg overflow-hidden bg-[#E6ECE8] border border-emerald-950/10">
                          <img
                            src={settingsForm.hero_image_url}
                            alt="Pratinjau Foto Utama Masjid"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <label className="inline-flex w-full items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] text-xs font-medium text-[#0F1F1A] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-lg transition-colors cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
                          <span>
                            {uploadingMediaKind === 'hero'
                              ? 'Mengunggah Foto...'
                              : 'Pilih & Unggah Foto Baru'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            disabled={uploadingMediaKind === 'hero'}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void handleUploadMedia('hero', f);
                              e.currentTarget.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>

                        <input
                          type="text"
                          value={settingsForm.hero_image_url}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, hero_image_url: e.target.value })
                          }
                          placeholder="Atau tempel URL foto https://..."
                          className="w-full px-2.5 py-2 min-h-[42px] text-base sm:text-xs font-mono bg-white border border-emerald-950/15 rounded-md"
                        />
                      </div>

                      {/* Logo Control */}
                      <div className="p-4 rounded-xl bg-[#FAFBF9] border border-emerald-950/10 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0F1F1A]">
                            Logo Masjid / Channel (1:1)
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleResetMedia('logo')}
                            disabled={uploadingMediaKind === 'logo'}
                            className="inline-flex items-center gap-1 text-[11px] text-[#4A5D55] hover:text-[#0F1F1A] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Reset</span>
                          </button>
                        </div>

                        <div className="aspect-video w-full rounded-lg overflow-hidden bg-white border border-emerald-950/10 flex items-center justify-center p-3">
                          <img
                            src={settingsForm.logo_image_url}
                            alt="Pratinjau Logo Masjid"
                            referrerPolicy="no-referrer"
                            className="w-24 h-24 rounded-xl object-cover border border-emerald-950/10"
                          />
                        </div>

                        <label className="inline-flex w-full items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] text-xs font-medium text-[#0F1F1A] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-lg transition-colors cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
                          <span>
                            {uploadingMediaKind === 'logo'
                              ? 'Mengunggah Logo...'
                              : 'Pilih & Unggah Logo Baru'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            disabled={uploadingMediaKind === 'logo'}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void handleUploadMedia('logo', f);
                              e.currentTarget.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>

                        <input
                          type="text"
                          value={settingsForm.logo_image_url}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, logo_image_url: e.target.value })
                          }
                          placeholder="Atau tempel URL logo https://..."
                          className="w-full px-2.5 py-2 min-h-[42px] text-base sm:text-xs font-mono bg-white border border-emerald-950/15 rounded-md"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-emerald-950/10">
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Nama WiFi (SSID)
                      </label>
                      <input
                        type="text"
                        value={settingsForm.wifi_ssid}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, wifi_ssid: e.target.value })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Password WiFi (Otomatis Terbuka Setelah Subscribe)
                      </label>
                      <input
                        type="text"
                        value={settingsForm.wifi_password}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, wifi_password: e.target.value })
                        }
                        minLength={8}
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>
                  </div>

                  {/* Batas Kuota & Durasi WiFi per User */}
                  <div className="p-4 rounded-xl bg-[#FAFBF9] border border-emerald-950/10 space-y-3">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[#0F1F1A]">
                        Pembatasan Penggunaan WiFi &amp; Pemutusan Otomatis
                      </h3>
                      <p className="text-xs text-[#4A5D55] mt-0.5">
                        Batasi kuota data maupun lama koneksi per perangkat. Jika terlampaui, sesi WiFi otomatis diputus oleh server.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                          Batas Kuota per User (MB · 0 = Tanpa Batas)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={settingsForm.wifi_quota_mb}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              wifi_quota_mb: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-white border border-emerald-950/15 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                          Batas Durasi Sesi (Menit · 0 = Tanpa Batas)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={10080}
                          value={settingsForm.wifi_session_minutes}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              wifi_session_minutes: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-white border border-emerald-950/15 rounded-lg"
                        />
                      </div>
                    </div>

                    <label className="flex items-start gap-3 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsForm.auto_disconnect_on_limit === 1}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            auto_disconnect_on_limit: e.target.checked ? 1 : 0,
                          })
                        }
                        className="mt-1 w-4 h-4 rounded border-emerald-950/25 text-[#047857] focus:ring-[#047857]"
                      />
                      <span className="text-xs text-[#4A5D55]">
                        <strong className="text-[#0F1F1A] block">
                          Putus Jaringan WiFi Otomatis Saat Melewati Batas
                        </strong>
                        Perangkat yang melampaui kuota atau waktu sesi otomatis diputus, diblokir dari akses portal ulang, dan diteruskan ke webhook router (jika dikonfigurasi).
                      </span>
                    </label>
                  </div>

                  <label className="flex items-start gap-3 pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.sandbox_mode === 1}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          sandbox_mode: e.target.checked ? 1 : 0,
                        })
                      }
                      className="mt-1 w-4 h-4 rounded border-emerald-950/25 text-[#047857] focus:ring-[#047857]"
                    />
                    <span className="text-xs text-[#4A5D55]">
                      <strong className="text-[#0F1F1A] block">
                        Aktifkan Mode Simulasi Lokal (hanya berlaku jika YOUTUBE_API_KEY belum diisi)
                      </strong>
                      Memungkinkan pengujian alur buka password otomatis dan log perangkat tanpa kunci API YouTube Google Cloud.
                    </span>
                  </label>

                  {/* Pengaturan Donasi & Rekening Masjid */}
                  <div className="pt-4 border-t border-emerald-950/10 space-y-4">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[#0F1F1A] flex items-center gap-2">
                        <HeartHandshake className="w-4 h-4 text-[#047857]" aria-hidden="true" />
                        <span>Pengaturan Donasi &amp; Infaq Masjid</span>
                      </h3>
                      <p className="text-xs text-[#4A5D55] mt-0.5">
                        Atur rekening resmi, ajakan infaq, dan gambar QRIS yang tampil pada halaman Donasi Masjid.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Judul Ajakan Donasi
                      </label>
                      <input
                        type="text"
                        value={settingsForm.donation_headline}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, donation_headline: e.target.value })
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                        Deskripsi Donasi Masjid
                      </label>
                      <textarea
                        rows={2}
                        value={settingsForm.donation_description}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, donation_description: e.target.value })
                        }
                        className="w-full px-3 py-2.5 text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                          Nama Bank / E-Wallet
                        </label>
                        <input
                          type="text"
                          value={settingsForm.donation_bank_name}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, donation_bank_name: e.target.value })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                          Nomor Rekening
                        </label>
                        <input
                          type="text"
                          value={settingsForm.donation_account_number}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              donation_account_number: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                          Atas Nama Rekening
                        </label>
                        <input
                          type="text"
                          value={settingsForm.donation_account_holder}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              donation_account_holder: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#0F1F1A] mb-1">
                          Kontak Konfirmasi Donasi
                        </label>
                        <input
                          type="text"
                          value={settingsForm.donation_contact}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, donation_contact: e.target.value })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg"
                          required
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#FAFBF9] border border-emerald-950/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F1F1A]">
                          Gambar QRIS Donasi Masjid (Opsional)
                        </span>
                        {settingsForm.donation_qris_url ? (
                          <button
                            type="button"
                            onClick={() => void handleResetMedia('qris')}
                            disabled={uploadingMediaKind === 'qris'}
                            className="inline-flex items-center gap-1 text-[11px] text-[#4A5D55] hover:text-[#0F1F1A] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Hapus QRIS</span>
                          </button>
                        ) : null}
                      </div>

                      {settingsForm.donation_qris_url ? (
                        <div className="w-full py-2 rounded-lg bg-white border border-emerald-950/10 flex justify-center">
                          <img
                            src={settingsForm.donation_qris_url}
                            alt="Pratinjau QRIS Masjid"
                            referrerPolicy="no-referrer"
                            className="w-36 h-36 object-contain"
                          />
                        </div>
                      ) : null}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="inline-flex w-full items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] text-xs font-medium text-[#0F1F1A] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-lg transition-colors cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
                          <span>
                            {uploadingMediaKind === 'qris'
                              ? 'Mengunggah QRIS...'
                              : 'Unggah Gambar QRIS'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            disabled={uploadingMediaKind === 'qris'}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void handleUploadMedia('qris', f);
                              e.currentTarget.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>

                        <input
                          type="text"
                          value={settingsForm.donation_qris_url}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, donation_qris_url: e.target.value })
                          }
                          placeholder="Atau tempel URL QRIS https://..."
                          className="w-full px-2.5 py-2 min-h-[44px] text-base sm:text-xs font-mono bg-white border border-emerald-950/15 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-3">
                    <button
                      type="submit"
                      disabled={isSavingSettings}
                      className="w-full sm:w-auto px-5 py-3 min-h-[46px] text-sm font-medium text-white bg-[#047857] hover:bg-[#065F46] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {isSavingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Portal'}
                    </button>
                  </div>
                </form>

                {/* Kelola Daftar Kegiatan Masjid */}
                <div className="mt-8 pt-6 border-t border-emerald-950/10 space-y-5">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0F1F1A] flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-[#047857]" aria-hidden="true" />
                      <span>Kelola Daftar Kegiatan Masjid</span>
                    </h3>
                    <p className="text-xs text-[#4A5D55] mt-0.5">
                      Tambahkan atau hapus agenda kajian dan kegiatan masjid yang tampil pada halaman Kegiatan Masjid.
                    </p>
                  </div>

                  <form
                    onSubmit={handleAddActivity}
                    className="p-4 rounded-xl bg-[#FAFBF9] border border-emerald-950/10 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={actTitle}
                        onChange={(e) => setActTitle(e.target.value)}
                        placeholder="Judul Kegiatan (mis. Kajian Kitab Riyadhus Shalihin)"
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-emerald-950/15 rounded-lg"
                        required
                      />
                      <input
                        type="text"
                        value={actCategory}
                        onChange={(e) => setActCategory(e.target.value)}
                        placeholder="Kategori (mis. Kajian Rutin)"
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-emerald-950/15 rounded-lg"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={actSchedule}
                        onChange={(e) => setActSchedule(e.target.value)}
                        placeholder="Jadwal (mis. Ahad · 09:00 WIB)"
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-emerald-950/15 rounded-lg"
                        required
                      />
                      <input
                        type="text"
                        value={actLocation}
                        onChange={(e) => setActLocation(e.target.value)}
                        placeholder="Lokasi (mis. Ruang Utama)"
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-emerald-950/15 rounded-lg"
                      />
                      <input
                        type="text"
                        value={actSpeaker}
                        onChange={(e) => setActSpeaker(e.target.value)}
                        placeholder="Pemateri / Penanggung Jawab"
                        className="w-full px-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-emerald-950/15 rounded-lg"
                      />
                    </div>

                    <textarea
                      rows={2}
                      value={actDescription}
                      onChange={(e) => setActDescription(e.target.value)}
                      placeholder="Deskripsi singkat kegiatan untuk jamaah..."
                      className="w-full px-3 py-2.5 text-base sm:text-sm bg-white border border-emerald-950/15 rounded-lg"
                      required
                    />

                    <button
                      type="submit"
                      disabled={isAddingActivity}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium text-white bg-[#0F1F1A] hover:bg-[#1E352D] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>{isAddingActivity ? 'Menambahkan...' : 'Tambah Kegiatan Masjid'}</span>
                    </button>
                  </form>

                  <div className="divide-y divide-emerald-950/10 border border-emerald-950/10 rounded-xl bg-white">
                    {data.activities.length === 0 ? (
                      <p className="p-4 text-xs text-[#4A5D55] text-center">
                        Belum ada daftar kegiatan tersimpan.
                      </p>
                    ) : (
                      data.activities.map((act) => (
                        <div
                          key={act.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-[11px] font-semibold text-[#047857]">{act.category}</p>
                            <p className="text-sm font-semibold text-[#0F1F1A]">{act.title}</p>
                            <p className="text-xs text-[#4A5D55]">
                              {act.schedule_text} · {act.location} · {act.speaker}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteActivity(act.id)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] w-full sm:w-auto text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
