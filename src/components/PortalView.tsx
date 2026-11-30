import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  HeartHandshake,
  Instagram,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  Wifi,
  Youtube,
} from 'lucide-react';
import { motion } from 'motion/react';
import { detectReadableDeviceName, getOrCreateDeviceId } from '../lib/device';
import {
  decryptPayload,
  encryptPayload,
  initE2EESession,
  type ClientE2EESession,
} from '../lib/e2ee';
import type { PortalPublicInfo, VerifySubscribeResponse } from '../types';
import type { PortalSection } from './Navbar';

const HERO_IMAGE_PATH = '/assets/aistudio/Desain_tanpa_judul__3__7ed1642a.png';
const AVATAR_IMAGE_PATH = '/assets/aistudio/Desain_tanpa_judul_f7119583.png';

interface PortalViewProps {
  portalInfo: PortalPublicInfo | null;
  isLoadingPortal: boolean;
  activeSection: PortalSection;
  onSelectSection: (section: PortalSection) => void;
  onRefreshPortal: () => Promise<void>;
}

export function PortalView({
  portalInfo,
  isLoadingPortal,
  activeSection,
  onSelectSection,
  onRefreshPortal,
}: PortalViewProps) {
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [deviceName, setDeviceName] = useState<string>(() => detectReadableDeviceName());
  const [youtubeInput, setYoutubeInput] = useState<string>('');
  const [hasClickedSubscribe, setHasClickedSubscribe] = useState<boolean>(false);

  const [e2eeSession, setE2eeSession] = useState<ClientE2EESession | null>(null);
  const [e2eeError, setE2eeError] = useState<string | null>(null);
  const [isInitializingE2ee, setIsInitializingE2ee] = useState<boolean>(true);

  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verifyResult, setVerifyResult] = useState<VerifySubscribeResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedPassword, setCopiedPassword] = useState<boolean>(false);
  const [copiedSsid, setCopiedSsid] = useState<boolean>(false);
  const [copiedAccount, setCopiedAccount] = useState<boolean>(false);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState<boolean>(false);
  const [qrisImgFailed, setQrisImgFailed] = useState<boolean>(false);
  const [activeCategory, setActiveCategory] = useState<string>('Semua');
  const [expandedActivityId, setExpandedActivityId] = useState<number | null>(null);
  const [sessionUsage, setSessionUsage] = useState<{
    usedKb: number;
    elapsedMinutes: number;
    quotaLimitMb: number;
    sessionLimitMinutes: number;
  } | null>(null);

  const establishE2ee = async (): Promise<ClientE2EESession | null> => {
    setIsInitializingE2ee(true);
    setE2eeError(null);
    try {
      const session = await initE2EESession();
      setE2eeSession(session);
      return session;
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Saluran enkripsi end-to-end gagal diinisialisasi. Muat ulang sesi.';
      setE2eeError(msg);
      return null;
    } finally {
      setIsInitializingE2ee(false);
    }
  };

  useEffect(() => {
    void establishE2ee();
  }, []);

  useEffect(() => {
    if (activeSection === 'wifi' && !e2eeSession && !isInitializingE2ee) {
      void establishE2ee();
    }
  }, [activeSection, e2eeSession, isInitializingE2ee]);

  useEffect(() => {
    if (!verifyResult?.verified || !verifyResult.wifiQrString) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(verifyResult.wifiQrString, {
      width: 220,
      margin: 2,
      color: { dark: '#0F1F1A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [verifyResult]);

  useEffect(() => {
    if (!verifyResult?.verified) {
      setSessionUsage(null);
      return;
    }
    setSessionUsage({
      usedKb: verifyResult.usedKb ?? 48,
      elapsedMinutes: verifyResult.startedAt
        ? Math.max(0, Math.floor((Date.now() - Date.parse(verifyResult.startedAt)) / 60_000))
        : 0,
      quotaLimitMb: verifyResult.quotaLimitMb ?? portalInfo?.wifiQuotaMb ?? 0,
      sessionLimitMinutes:
        verifyResult.sessionLimitMinutes ?? portalInfo?.wifiSessionMinutes ?? 0,
    });

    const interval = window.setInterval(() => {
      void fetch('/api/portal/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId }),
      }).then(async (res) => {
        if (res.status === 403) {
          setVerifyResult(null);
          setSessionUsage(null);
          await onRefreshPortal();
          return;
        }
        if (res.ok) {
          const hb = (await res.json()) as {
            usedKb?: number;
            quotaLimitMb?: number;
            elapsedMinutes?: number;
            sessionLimitMinutes?: number;
          };
          if (typeof hb.usedKb === 'number') {
            setSessionUsage({
              usedKb: hb.usedKb,
              elapsedMinutes: hb.elapsedMinutes ?? 0,
              quotaLimitMb: hb.quotaLimitMb ?? 0,
              sessionLimitMinutes: hb.sessionLimitMinutes ?? 0,
            });
          }
        }
      });
    }, 15000);
    return () => window.clearInterval(interval);
  }, [verifyResult, deviceId, onRefreshPortal, portalInfo?.wifiQuotaMb, portalInfo?.wifiSessionMinutes]);

  const masjidName = portalInfo?.masjidName ?? 'Masjid Al-Mujahidin';
  const channelUrl = portalInfo?.youtubeChannelUrl ?? 'https://www.youtube.com';
  const channelName = portalInfo?.youtubeChannelName ?? 'Majelis Al-Mujahidin Official';
  const channelHandle = portalInfo?.youtubeHandle ?? '@MasjidAlMujahidinOfficial';
  const instagramUrl =
    portalInfo?.instagramUrl ?? 'https://www.instagram.com/broadcast_masjid_almujahidin/';
  const instagramHandle = portalInfo?.instagramHandle ?? '@broadcast_masjid_almujahidin';
  const heroImageUrl = portalInfo?.heroImageUrl || HERO_IMAGE_PATH;
  const logoImageUrl = portalInfo?.logoImageUrl || AVATAR_IMAGE_PATH;
  const activities = portalInfo?.activities ?? [];
  const donation = portalInfo?.donation ?? {
    headline: 'Infaq, Sedekah & Wakaf Operasional Masjid',
    description:
      'Salurkan infaq terbaik Anda untuk kemakmuran Masjid Al-Mujahidin, pemeliharaan fasilitas jamaah, santunan yatim & dhuafa, serta kelancaran kajian dakwah rutin.',
    bankName: 'BCA Syariah',
    accountNumber: '0650024797',
    accountHolder: 'MASJID AL MUJAHIDIN',
    qrisImageUrl: '/assets/aistudio/JHJ_8691833d.jpeg',
    contact: 'Sekretariat DKM Masjid Al-Mujahidin',
  };

  const activityCategories = [
    'Semua',
    ...Array.from(new Set(activities.map((a) => a.category).filter(Boolean))),
  ];
  const filteredActivities =
    activeCategory === 'Semua'
      ? activities
      : activities.filter((a) => a.category === activeCategory);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroImageUrl]);

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [logoImageUrl]);

  useEffect(() => {
    setQrisImgFailed(false);
  }, [donation.qrisImageUrl]);

  const handleOpenSubscribeChannel = () => {
    setHasClickedSubscribe(true);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!youtubeInput.trim()) {
      setFormError('Masukkan @handle atau tautan kanal YouTube Anda untuk verifikasi API.');
      return;
    }

    setIsVerifying(true);
    try {
      let activeSession = e2eeSession;
      if (!activeSession || activeSession.expiresAt <= Date.now() + 10_000) {
        activeSession = await establishE2ee();
      }
      if (!activeSession) {
        return;
      }

      const envelope = await encryptPayload(activeSession, {
        deviceId,
        deviceName: deviceName.trim() || detectReadableDeviceName(),
        youtubeInput: youtubeInput.trim(),
        confirmedSubscribeClick: hasClickedSubscribe,
      });

      const res = await fetch('/api/portal/verify-subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(envelope),
      });

      const body = (await res.json()) as {
        iv?: string;
        payload?: string;
        error?: string;
      };

      if (body.iv && body.payload) {
        const decrypted = await decryptPayload<VerifySubscribeResponse>(
          activeSession,
          body.iv,
          body.payload
        );
        setVerifyResult(decrypted);
        if (decrypted.outcome === 'blocked') {
          await onRefreshPortal();
        }
      } else if (!res.ok) {
        setFormError(body.error || 'Verifikasi gagal diproses oleh server.');
        if (res.status === 401) {
          await establishE2ee();
        }
      }
    } catch {
      setFormError('Terjadi kendala koneksi saat memverifikasi langganan YouTube.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleCopyText = async (value: string, type: 'password' | 'ssid' | 'account') => {
    try {
      await navigator.clipboard.writeText(value);
      if (type === 'password') {
        setCopiedPassword(true);
        setTimeout(() => setCopiedPassword(false), 2200);
      } else if (type === 'ssid') {
        setCopiedSsid(true);
        setTimeout(() => setCopiedSsid(false), 2200);
      } else {
        setCopiedAccount(true);
        setTimeout(() => setCopiedAccount(false), 2200);
      }
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between bg-[#FAFBF9] text-[#0F1F1A]">
      <main className="flex-1 min-h-0 overflow-y-auto lg:overflow-visible flex items-start lg:items-center">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-3 sm:py-8 lg:py-10">
          {/* 1. HALAMAN UTAMA */}
          {activeSection === 'home' ? (
            <motion.section
              key="section-home"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-12 items-stretch"
            >
              <div className="lg:col-span-7 flex flex-col justify-center">
                {/* Mobile compact hero photo banner with overlaid channel identity */}
                <div className="lg:hidden relative w-full h-32 sm:h-44 rounded-xl overflow-hidden border border-emerald-950/10 bg-[#E6ECE8] mb-3">
                  {!heroImgFailed ? (
                    <img
                      src={heroImageUrl}
                      alt={`Pelataran arsitektur ${masjidName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#E6ECE8] to-[#D1DDD6]">
                      <Wifi className="w-8 h-8 text-[#047857] opacity-60" aria-hidden="true" />
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                  <div className="absolute bottom-0 inset-x-0 px-3 py-2.5 flex items-center gap-2.5 text-white">
                    <div className="w-9 h-9 rounded-full overflow-hidden bg-white border border-white/30 shrink-0">
                      {!avatarImgFailed ? (
                        <img
                          src={logoImageUrl}
                          alt={`Logo ${channelName}`}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#047857]">
                          <Youtube className="w-4 h-4" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-semibold text-xs sm:text-sm truncate">
                        {channelName}
                      </p>
                      <p className="font-mono text-[10px] sm:text-xs text-white/85 truncate">
                        {channelHandle}
                        {portalInfo?.subscriberCount
                          ? ` · ${Number(portalInfo.subscriberCount).toLocaleString('id-ID')} Sub`
                          : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="hidden sm:block text-xs sm:text-sm font-medium text-[#4A5D55] tracking-normal mb-4">
                  Portal WiFi Jamaah <span aria-hidden="true">·</span> Enkripsi End-to-End{' '}
                  <span aria-hidden="true">·</span> Verifikasi YouTube API Real-Time
                </p>

                <h1
                  className="font-display font-bold tracking-tight text-[#0F1F1A] leading-[1.15] mb-2 sm:mb-5"
                  style={{ fontSize: 'clamp(1.32rem, 3.6vw, 3.15rem)', textWrap: 'balance' }}
                >
                  {portalInfo?.invitationHeadline ??
                    'Subscribe Channel YouTube Majelis untuk Akses WiFi Jamaah'}
                </h1>

                <p className="text-xs sm:text-lg text-[#4A5D55] leading-relaxed max-w-2xl line-clamp-2 sm:line-clamp-none mb-3 sm:mb-7">
                  {portalInfo?.invitationBody ??
                    'Mari dukung syiar dakwah dan kajian rutin masjid dengan berlangganan kanal YouTube resmi kami. Setelah subscribe terverifikasi otomatis, kata sandi WiFi langsung tampil untuk perangkat Anda.'}
                </p>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-3 mb-4 sm:mb-7">
                  <a
                    href={channelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleOpenSubscribeChannel}
                    className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 min-h-[44px] w-full sm:w-auto bg-[#047857] hover:bg-[#065F46] text-white font-medium text-sm sm:text-base rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#047857]"
                  >
                    <Youtube className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" aria-hidden="true" />
                    <span>Subscribe Channel Masjid</span>
                    <ExternalLink className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-85 shrink-0" aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    onClick={() => onSelectSection('wifi')}
                    className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 min-h-[44px] w-full sm:w-auto bg-white hover:bg-[#F2F5F3] text-[#0F1F1A] border border-emerald-950/15 font-medium text-sm sm:text-base rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wifi className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                    <span>Ambil Password WiFi</span>
                    <ArrowRight className="w-4 h-4 text-[#4A5D55] shrink-0" aria-hidden="true" />
                  </button>
                </div>

                <div className="pt-3 sm:pt-5 border-t border-emerald-950/10 flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[#4A5D55]">
                  <span className="hidden lg:inline">
                    Kanal: <strong className="font-semibold text-[#0F1F1A]">{channelName}</strong>
                  </span>
                  <span className="hidden lg:inline" aria-hidden="true">·</span>
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#047857] hover:underline font-medium"
                  >
                    <Instagram className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                    <span className="font-mono text-xs sm:text-sm">{instagramHandle}</span>
                  </a>
                  {portalInfo?.subscriberCount ? (
                    <>
                      <span className="hidden lg:inline" aria-hidden="true">·</span>
                      <span className="hidden lg:inline tabular-nums">
                        {Number(portalInfo.subscriberCount).toLocaleString('id-ID')} Subscriber
                      </span>
                    </>
                  ) : null}
                  <span aria-hidden="true">·</span>
                  <span>
                    WiFi:{' '}
                    <strong className="font-mono text-xs sm:text-sm text-[#0F1F1A]">
                      {portalInfo?.ssidPreview ?? 'WiFi-Masjid'}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Desktop Hero Photo Card (hidden on mobile to eliminate bulky card & scroll) */}
              <div className="hidden lg:flex lg:col-span-5">
                <div className="relative w-full min-h-[400px] rounded-2xl overflow-hidden border border-emerald-950/10 bg-[#E6ECE8]">
                  {!heroImgFailed ? (
                    <img
                      src={heroImageUrl}
                      alt={`Pelataran arsitektur ${masjidName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#E6ECE8] to-[#D1DDD6] p-8 text-center">
                      <Wifi className="w-12 h-12 text-[#047857] opacity-60" aria-hidden="true" />
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                  <div className="absolute bottom-0 inset-x-0 p-6 flex items-center gap-3.5 text-white">
                    <div className="w-12 h-12 rounded-full overflow-hidden bg-white shrink-0 border border-white/30">
                      {!avatarImgFailed ? (
                        <img
                          src={logoImageUrl}
                          alt={`Logo ${channelName}`}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#047857]">
                          <Youtube className="w-6 h-6" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display font-semibold text-base truncate">{channelName}</p>
                      <p className="text-xs text-white/85 truncate font-mono">{channelHandle}</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.section>
          ) : null}

          {/* 2. PORTAL WIFI (FLAT LINE LAYOUT ON MOBILE, CARD ON DESKTOP) */}
          {activeSection === 'wifi' ? (
            <motion.section
              key="section-wifi"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="lg:bg-white lg:border lg:border-emerald-950/10 lg:rounded-2xl lg:p-8"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-1.5 sm:gap-4 pb-3 sm:pb-5 mb-3 sm:mb-6 border-b border-emerald-950/10">
                <div>
                  <p className="hidden sm:block text-xs font-medium text-[#047857] mb-1">
                    Validasi Real-Time &amp; Otomatis
                  </p>
                  <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0F1F1A]">
                    Portal WiFi {masjidName}
                  </h1>
                </div>

                <div className="text-[11px] sm:text-sm text-[#4A5D55] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#047857]" aria-hidden="true" />
                    <span>
                      {isInitializingE2ee
                        ? 'Menyiapkan E2EE...'
                        : e2eeSession
                        ? `E2EE · ${e2eeSession.fingerprint}`
                        : 'E2EE nonaktif'}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{deviceId}</span>
                </div>
              </div>

              {isLoadingPortal ? (
                <div className="space-y-3 py-4">
                  <div className="h-10 bg-[#F2F5F3] rounded-lg animate-pulse" />
                  <div className="h-20 bg-[#F2F5F3] rounded-lg animate-pulse" />
                </div>
              ) : portalInfo?.isBlocked ? (
                <div className="py-4 border-b border-red-200 text-red-950 lg:p-6 lg:rounded-xl lg:bg-red-50 lg:border">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 sm:w-6 sm:h-6 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h2 className="font-display font-semibold text-base sm:text-lg mb-1">
                        Jaringan WiFi Dibatasi / Diputus
                      </h2>
                      <p className="text-xs sm:text-sm text-red-900 mb-1.5">
                        Akses perangkat (<span className="font-mono">{deviceId}</span>) ke jaringan WiFi {masjidName} saat ini dihentikan.
                      </p>
                      <p className="text-xs sm:text-sm font-medium text-red-800">
                        Keterangan: {portalInfo.blockReason || 'Melewati batas penggunaan atau kebijakan keamanan jaringan masjid.'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
                  {/* Steps 1 & 2: hidden on mobile once verifyResult is displayed so result fits in 1 screen */}
                  <div className={`${verifyResult ? 'hidden lg:block' : 'block'} lg:col-span-7 space-y-3.5 sm:space-y-5`}>
                    <div className="pb-3.5 sm:pb-5 border-b border-emerald-950/10">
                      <div className="flex items-center justify-between gap-2 mb-1 sm:mb-2">
                        <h2 className="font-display text-sm sm:text-lg font-semibold text-[#0F1F1A]">
                          01. Subscribe Kanal YouTube
                        </h2>
                        {hasClickedSubscribe ? (
                          <span className="text-[11px] sm:text-xs font-medium text-[#047857] inline-flex items-center gap-1 whitespace-nowrap">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Dibuka
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs sm:text-sm text-[#4A5D55] mb-2.5 sm:mb-3.5">
                        Subscribe <strong className="text-[#0F1F1A]">{channelName}</strong>, lalu verifikasi di bawah.
                      </p>
                      <a
                        href={channelUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleOpenSubscribeChannel}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] w-full sm:w-auto bg-[#0F1F1A] hover:bg-[#1E352D] text-white text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Youtube className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">Buka &amp; Subscribe {channelHandle}</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" aria-hidden="true" />
                      </a>
                    </div>

                    <form onSubmit={handleVerifySubmit} className="space-y-3 sm:space-y-4">
                      <h2 className="font-display text-sm sm:text-lg font-semibold text-[#0F1F1A]">
                        02. Verifikasi Subscribe via YouTube API
                      </h2>

                      {!portalInfo?.apiConfigured && portalInfo?.sandboxMode ? (
                        <p className="text-[11px] sm:text-xs text-amber-900 border-b border-amber-200 pb-2 lg:p-3 lg:rounded-lg lg:bg-amber-50 lg:border">
                          <strong>Mode Simulasi Lokal:</strong> Verifikasi &amp; E2EE berjalan dengan simulasi lokal admin.
                        </p>
                      ) : null}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
                        <div>
                          <label
                            htmlFor="youtube-input"
                            className="block text-[11px] sm:text-xs font-medium text-[#0F1F1A] mb-1"
                          >
                            @Handle / Link YouTube Anda
                          </label>
                          <input
                            id="youtube-input"
                            type="text"
                            value={youtubeInput}
                            onChange={(e) => setYoutubeInput(e.target.value)}
                            placeholder="Contoh: @ahmad.jamaah"
                            className="w-full px-3 py-2 min-h-[42px] text-base sm:text-sm bg-white lg:bg-[#FAFBF9] border border-emerald-950/15 rounded-lg text-[#0F1F1A] placeholder:text-[#4A5D55]/60 focus:outline-none focus:ring-2 focus:ring-[#047857] focus:border-transparent"
                            required
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="device-name-input"
                            className="block text-[11px] sm:text-xs font-medium text-[#0F1F1A] mb-1"
                          >
                            Nama Perangkat
                          </label>
                          <input
                            id="device-name-input"
                            type="text"
                            value={deviceName}
                            onChange={(e) => setDeviceName(e.target.value)}
                            placeholder="Contoh: HP Ahmad · Android"
                            className="w-full px-3 py-2 min-h-[42px] text-base sm:text-sm bg-white lg:bg-[#FAFBF9] border border-emerald-950/15 rounded-lg text-[#0F1F1A] focus:outline-none focus:ring-2 focus:ring-[#047857] focus:border-transparent"
                          />
                        </div>
                      </div>

                      {e2eeError ? (
                        <div className="py-2 text-xs text-red-800 flex items-center justify-between gap-2 border-b border-red-200">
                          <span>{e2eeError}</span>
                          <button
                            type="button"
                            onClick={() => void establishE2ee()}
                            className="underline font-medium cursor-pointer shrink-0"
                          >
                            Muat ulang
                          </button>
                        </div>
                      ) : null}

                      {formError ? (
                        <p className="text-xs sm:text-sm text-red-800 py-1.5 border-b border-red-200">
                          {formError}
                        </p>
                      ) : null}

                      <button
                        type="submit"
                        disabled={isVerifying || isInitializingE2ee}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] w-full sm:w-auto bg-[#047857] hover:bg-[#065F46] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#047857]"
                      >
                        {isVerifying ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Memverifikasi via API...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                            <span>Verifikasi &amp; Dapatkan Password WiFi</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>

                  {/* Step 3 Result */}
                  <div className={`${!verifyResult ? 'hidden lg:block' : 'block'} lg:col-span-5`}>
                    {verifyResult?.verified ? (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18 }}
                        className="h-full lg:rounded-xl lg:bg-[#F2F5F3] lg:border lg:border-[#047857]/25 lg:p-5 flex flex-col justify-between gap-3 sm:gap-4"
                      >
                        <div className="pb-2.5 border-b border-emerald-950/10 lg:border-b-0 lg:pb-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="inline-flex items-center gap-1.5 text-[#047857] font-medium text-xs sm:text-sm">
                              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" aria-hidden="true" />
                              <span>Subscribe Terverifikasi</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setVerifyResult(null)}
                              className="lg:hidden text-xs font-medium text-[#4A5D55] underline cursor-pointer"
                            >
                              Ulangi
                            </button>
                          </div>
                          <h3 className="font-display text-base sm:text-lg font-bold text-[#0F1F1A]">
                            Password WiFi Siap Digunakan
                          </h3>
                          <p className="text-[11px] sm:text-xs text-[#4A5D55]">
                            Akun: {verifyResult.userChannelTitle || youtubeInput} · Log #{verifyResult.logId}
                          </p>
                        </div>

                        <div className="divide-y divide-emerald-950/10 border-y border-emerald-950/10 lg:border lg:rounded-lg lg:bg-white lg:px-3.5">
                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] text-[#4A5D55]">SSID WiFi</p>
                              <code className="font-mono text-xs sm:text-sm font-semibold text-[#0F1F1A] break-all">
                                {verifyResult.ssid}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(verifyResult.ssid || '', 'ssid')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-[#0F1F1A] bg-[#F2F5F3] hover:bg-emerald-950/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedSsid ? (
                                <Check className="w-3.5 h-3.5 text-[#047857]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedSsid ? 'Tersalin' : 'Salin'}</span>
                            </button>
                          </div>

                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] text-[#4A5D55]">Password WiFi</p>
                              <code className="font-mono text-base sm:text-lg font-bold text-[#047857] break-all">
                                {verifyResult.wifiPassword}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(verifyResult.wifiPassword || '', 'password')
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] text-xs font-medium text-white bg-[#047857] hover:bg-[#065F46] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedPassword ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedPassword ? 'Tersalin' : 'Salin'}</span>
                            </button>
                          </div>
                        </div>

                        {qrDataUrl ? (
                          <div className="flex items-center gap-3 py-1 lg:bg-white lg:border lg:border-emerald-950/10 lg:rounded-lg lg:p-3">
                            <img
                              src={qrDataUrl}
                              alt="QR Code Sambung WiFi Otomatis"
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-md shrink-0 border border-emerald-950/10 bg-white"
                            />
                            <div className="text-xs text-[#4A5D55] space-y-0.5">
                              <p className="font-semibold text-[#0F1F1A]">Pindai QR untuk Terhubung</p>
                              <p>
                                Sambung otomatis ke{' '}
                                <span className="font-mono text-[#0F1F1A]">{verifyResult.ssid}</span>.
                              </p>
                            </div>
                          </div>
                        ) : null}

                        <div className="pt-2 border-t border-emerald-950/10 lg:border-t-0 lg:pt-0 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4A5D55]">
                          <span>
                            E2EE: <span className="font-mono">{verifyResult.e2eeFingerprint}</span>
                          </span>
                          {sessionUsage ? (
                            <span className="font-mono tabular-nums text-[#0F1F1A]">
                              Pemakaian: {(sessionUsage.usedKb / 1024).toFixed(1)}
                              {sessionUsage.quotaLimitMb > 0 ? `/${sessionUsage.quotaLimitMb} MB` : ' MB'}
                              {' · '}
                              {sessionUsage.elapsedMinutes}
                              {sessionUsage.sessionLimitMinutes > 0
                                ? `/${sessionUsage.sessionLimitMinutes} mnt`
                                : ' mnt'}
                            </span>
                          ) : null}
                        </div>
                      </motion.div>
                    ) : verifyResult && !verifyResult.verified ? (
                      <div className="py-3 border-b border-amber-200 lg:h-full lg:rounded-xl lg:bg-[#FAFBF9] lg:border lg:border-amber-300 lg:p-5 flex flex-col justify-center gap-3">
                        <div className="flex items-start gap-2.5">
                          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <h3 className="font-display font-semibold text-sm sm:text-base text-[#0F1F1A] mb-1">
                              Verifikasi Belum Berhasil
                            </h3>
                            <p className="text-xs sm:text-sm text-[#4A5D55] leading-relaxed">
                              {verifyResult.message}
                            </p>
                          </div>
                        </div>

                        {verifyResult.outcome === 'subscriptions_private' ? (
                          <div className="pt-2 border-t border-amber-200 text-xs text-[#4A5D55] space-y-1">
                            <p className="font-semibold text-[#0F1F1A]">
                              Cara Membuka Privasi Langganan YouTube:
                            </p>
                            <p>YouTube → Setelan → Privasi → Matikan &ldquo;Jaga semua langganan saya tetap pribadi&rdquo;.</p>
                          </div>
                        ) : null}

                        <div className="flex flex-wrap gap-2">
                          {verifyResult.outcome === 'not_subscribed' ? (
                            <a
                              href={channelUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] bg-[#047857] hover:bg-[#065F46] text-white text-xs font-medium rounded-lg transition-colors"
                            >
                              <Youtube className="w-4 h-4" aria-hidden="true" />
                              <span>Subscribe Sekarang</span>
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setVerifyResult(null)}
                            className="lg:hidden flex-1 px-4 py-2 min-h-[42px] text-xs font-medium text-[#0F1F1A] bg-white border border-emerald-950/15 rounded-lg cursor-pointer"
                          >
                            Coba Verifikasi Lagi
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="h-full rounded-xl bg-[#FAFBF9] border border-emerald-950/10 p-5 flex flex-col justify-between gap-5">
                        <div>
                          <p className="text-xs font-medium text-[#4A5D55] mb-1.5">
                            03. Akses WiFi Otomatis
                          </p>
                          <h3 className="font-display text-lg font-semibold text-[#0F1F1A] mb-2">
                            Password Muncul Otomatis di Sini
                          </h3>
                          <p className="text-sm text-[#4A5D55] leading-relaxed">
                            Setelah Anda subscribe kanal YouTube masjid dan memverifikasi akun Anda di samping, kata sandi WiFi terenkripsi end-to-end dan QR Code langsung ditampilkan di area ini.
                          </p>
                        </div>

                        <div className="pt-4 border-t border-emerald-950/10 space-y-1.5 text-xs text-[#4A5D55]">
                          <p>
                            Target WiFi:{' '}
                            <span className="font-mono text-[#0F1F1A]">
                              {portalInfo?.ssidPreview ?? 'WiFi-Masjid'}
                            </span>
                          </p>
                          <p>
                            Batas Per User:{' '}
                            <span className="font-mono text-[#0F1F1A]">
                              {portalInfo?.wifiQuotaMb ? `${portalInfo.wifiQuotaMb} MB` : 'Tanpa batas'} ·{' '}
                              {portalInfo?.wifiSessionMinutes
                                ? `${portalInfo.wifiSessionMinutes} menit`
                                : 'Tanpa batas waktu'}
                            </span>
                          </p>
                          <p>
                            Enkripsi: <span className="text-[#0F1F1A]">ECDH P-256 + AES-256-GCM</span>
                          </p>
                          <p>
                            Status Perangkat:{' '}
                            <span className="text-[#047857] font-medium">Siap Diverifikasi</span>
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.section>
          ) : null}

          {/* 3. DAFTAR KEGIATAN MASJID (1-LINE DIVIDERS ON MOBILE, 2-COL GRID ON DESKTOP) */}
          {activeSection === 'activities' ? (
            <motion.section
              key="section-activities"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-3 sm:space-y-6"
            >
              <div className="flex items-center justify-between gap-3 pb-2.5 sm:pb-0 border-b sm:border-b-0 border-emerald-950/10">
                <div>
                  <p className="hidden sm:block text-xs font-medium text-[#047857] mb-1">
                    Agenda &amp; Syiar {masjidName}
                  </p>
                  <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0F1F1A]">
                    Kegiatan Masjid
                  </h1>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectSection('donation')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2.5 min-h-[38px] sm:min-h-[44px] bg-white hover:bg-[#F2F5F3] text-[#0F1F1A] border border-emerald-950/15 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <HeartHandshake className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#047857]" aria-hidden="true" />
                    <span>Donasi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSection('wifi')}
                    className="hidden sm:inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#047857] hover:bg-[#065F46] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Wifi className="w-4 h-4" aria-hidden="true" />
                    <span>Portal WiFi</span>
                  </button>
                </div>
              </div>

              {activityCategories.length > 2 ? (
                <div className="flex items-center gap-1 p-1 bg-[#F2F5F3] rounded-lg overflow-x-auto w-full sm:w-fit">
                  {activityCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`px-2.5 sm:px-3 py-1.5 min-h-[34px] sm:min-h-[38px] text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        activeCategory === cat
                          ? 'bg-white text-[#0F1F1A] shadow-xs'
                          : 'text-[#4A5D55] hover:text-[#0F1F1A]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              ) : null}

              {filteredActivities.length === 0 ? (
                <p className="py-6 text-center text-xs sm:text-sm text-[#4A5D55] border-y border-emerald-950/10">
                  Belum ada jadwal kegiatan yang ditambahkan oleh pengurus masjid.
                </p>
              ) : (
                <>
                  {/* Mobile: 1-line flat list rows separated by single divider lines (no cards) */}
                  <div className="md:hidden divide-y divide-emerald-950/10 border-b border-emerald-950/10">
                    {filteredActivities.map((item) => {
                      const isExpanded = expandedActivityId === item.id;
                      return (
                        <div key={item.id} className="py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedActivityId(isExpanded ? null : item.id)
                            }
                            className="w-full text-left flex items-center justify-between gap-2.5 min-h-[36px] cursor-pointer"
                          >
                            <span className="font-display text-xs font-semibold text-[#0F1F1A] truncate">
                              {item.title}
                            </span>
                            <span className="text-[11px] font-medium text-[#047857] whitespace-nowrap shrink-0">
                              {item.schedule_text}
                            </span>
                          </button>
                          {isExpanded ? (
                            <div className="pt-1.5 text-[11px] text-[#4A5D55] space-y-0.5">
                              <p>{item.description}</p>
                              <p className="text-[#0F1F1A]">
                                {item.location} · {item.speaker}
                              </p>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Grid */}
                  <div className="hidden md:grid md:grid-cols-2 gap-5">
                    {filteredActivities.map((item) => (
                      <article
                        key={item.id}
                        className="bg-white border border-emerald-950/10 rounded-xl p-6 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <p className="text-xs font-semibold text-[#047857] mb-1.5">
                            {item.category}
                          </p>
                          <h2 className="font-display text-lg font-bold text-[#0F1F1A] leading-snug mb-2">
                            {item.title}
                          </h2>
                          <p className="text-sm text-[#4A5D55] leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        <div className="pt-3.5 border-t border-emerald-950/10 space-y-1.5 text-xs text-[#4A5D55]">
                          <p className="flex items-center gap-2 text-[#0F1F1A] font-medium">
                            <CalendarClock className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                            <span>{item.schedule_text}</span>
                          </p>
                          <p className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-[#4A5D55] shrink-0" aria-hidden="true" />
                            <span>{item.location}</span>
                          </p>
                          <p className="flex items-center gap-2">
                            <User className="w-3.5 h-3.5 text-[#4A5D55] shrink-0" aria-hidden="true" />
                            <span>{item.speaker}</span>
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </motion.section>
          ) : null}

          {/* 4. DONASI MASJID (FLAT 1-LINE DIVIDERS ON MOBILE, CARD ON DESKTOP) */}
          {activeSection === 'donation' ? (
            <motion.section
              key="section-donation"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="lg:bg-white lg:border lg:border-emerald-950/10 lg:rounded-2xl lg:p-8"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start">
                <div className="lg:col-span-7 space-y-3.5 sm:space-y-5">
                  <div>
                    <p className="hidden sm:block text-xs font-medium text-[#047857] mb-1.5">
                      Infaq, Sedekah &amp; Wakaf {masjidName}
                    </p>
                    <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0F1F1A] mb-1.5 sm:mb-3">
                      {donation.headline}
                    </h1>
                    <p className="text-xs sm:text-base text-[#4A5D55] leading-relaxed line-clamp-2 sm:line-clamp-none">
                      {donation.description}
                    </p>
                  </div>

                  {/* Flat 1-line divider block on mobile, boxed on desktop */}
                  <div className="border-y border-emerald-950/10 py-3 space-y-2 lg:rounded-xl lg:bg-[#FAFBF9] lg:border lg:p-5 lg:space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] sm:text-xs text-[#4A5D55]">{donation.bankName}</p>
                        <code className="font-mono text-lg sm:text-2xl font-bold text-[#047857] tabular-nums break-all">
                          {donation.accountNumber}
                        </code>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleCopyText(donation.accountNumber, 'account')}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-[44px] text-xs sm:text-sm font-medium text-white bg-[#047857] hover:bg-[#065F46] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedAccount ? (
                          <Check className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Copy className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{copiedAccount ? 'Tersalin' : 'Salin Rekening'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] sm:text-xs text-[#4A5D55]">
                      <span>
                        a.n. <strong className="font-semibold text-[#0F1F1A]">{donation.accountHolder}</strong>
                      </span>
                      <span>{donation.contact}</span>
                    </div>
                  </div>

                  {/* Allocation details shown on tablet/desktop to keep mobile 1-screen */}
                  <div className="hidden sm:grid sm:grid-cols-3 gap-3 text-xs text-[#4A5D55]">
                    <div className="p-3.5 rounded-lg bg-[#FAFBF9] border border-emerald-950/10">
                      <p className="font-semibold text-[#0F1F1A] mb-0.5">Operasional &amp; Ibadah</p>
                      <p>Listrik, air wudhu, kebersihan, dan fasilitas kenyamanan shalat jamaah.</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#FAFBF9] border border-emerald-950/10">
                      <p className="font-semibold text-[#0F1F1A] mb-0.5">Kajian &amp; Pendidikan</p>
                      <p>Dukungan kajian rutin, TPA/TPQ Al-Qur&apos;an, dan siaran dakwah.</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#FAFBF9] border border-emerald-950/10">
                      <p className="font-semibold text-[#0F1F1A] mb-0.5">Sosial &amp; Jumat Berkah</p>
                      <p>Santunan anak yatim, dhuafa, serta konsumsi Jumat Berkah jamaah.</p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div className="lg:rounded-xl lg:bg-[#F2F5F3] lg:border lg:border-[#047857]/20 lg:p-6 flex flex-col items-stretch lg:items-center lg:text-center gap-3.5 sm:gap-4">
                    {donation.qrisImageUrl && !qrisImgFailed ? (
                      <div className="flex lg:flex-col items-center gap-3.5">
                        <div className="bg-white p-1.5 sm:p-2.5 rounded-lg border border-emerald-950/10 shrink-0">
                          <img
                            src={donation.qrisImageUrl}
                            alt={`QRIS Donasi ${masjidName}`}
                            referrerPolicy="no-referrer"
                            onError={() => setQrisImgFailed(true)}
                            className="w-28 h-36 sm:w-52 sm:h-auto sm:max-h-72 object-contain"
                          />
                        </div>
                        <div className="space-y-0.5 text-left lg:text-center">
                          <p className="font-display font-semibold text-sm sm:text-base text-[#0F1F1A]">
                            Pindai QRIS Infaq Masjid
                          </p>
                          <p className="text-[11px] sm:text-xs text-[#4A5D55]">
                            Mendukung pembayaran e-wallet dan mobile banking.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex lg:flex-col items-center gap-3 py-1">
                        <div className="w-10 h-10 lg:w-14 lg:h-14 rounded-xl bg-white border border-emerald-950/10 flex items-center justify-center text-[#047857] shrink-0">
                          <QrCode className="w-5 h-5 lg:w-7 lg:h-7" aria-hidden="true" />
                        </div>
                        <div className="text-left lg:text-center">
                          <p className="font-display font-semibold text-xs sm:text-base text-[#0F1F1A]">
                            Salurkan Infaq Terbaik Anda
                          </p>
                          <p className="text-[11px] sm:text-xs text-[#4A5D55]">
                            Transfer langsung ke rekening {donation.bankName} a.n. {donation.accountHolder}.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="w-full pt-2.5 lg:pt-3 border-t border-emerald-950/10 flex flex-row gap-2">
                      <a
                        href={instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] bg-white border border-emerald-950/15 hover:bg-[#FAFBF9] text-xs font-medium text-[#0F1F1A] rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Instagram className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
                        <span>Info IG</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onSelectSection('activities')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] bg-[#047857] hover:bg-[#065F46] text-xs font-medium text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Kegiatan</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.section>
          ) : null}
        </div>
      </main>

      {/* Compact Single-Line Footer */}
      <footer className="shrink-0 border-t border-emerald-950/10 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 sm:py-4 flex flex-row items-center justify-between gap-2 text-[11px] sm:text-xs text-[#4A5D55]">
          <p className="truncate">
            {masjidName} <span className="hidden sm:inline">· Portal WiFi Jamaah &amp; Syiar Digital</span>
          </p>
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            <a
              href={channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#047857] hover:underline font-medium inline-flex items-center gap-1"
            >
              <Youtube className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sm:hidden">YouTube</span>
              <span className="hidden sm:inline">YouTube {channelHandle}</span>
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#047857] hover:underline font-medium inline-flex items-center gap-1"
            >
              <Instagram className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sm:hidden">Instagram</span>
              <span className="hidden sm:inline">Instagram {instagramHandle}</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
