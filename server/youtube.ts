export interface MasjidChannelStats {
  channelId: string;
  title: string;
  customUrl: string | null;
  subscriberCount: string | null;
  videoCount: string | null;
  fetchedFromApi: boolean;
  apiStatusMessage: string | null;
}

export interface SubscriptionCheckResult {
  outcome:
    | 'verified'
    | 'not_subscribed'
    | 'subscriptions_private'
    | 'channel_not_found'
    | 'api_not_configured'
    | 'api_error';
  verificationMethod: 'youtube_api_key' | 'demo_sandbox';
  userChannelId: string | null;
  userChannelTitle: string | null;
  message: string;
  apiErrorDetail?: string;
}

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

interface CachedChannelMeta {
  data: MasjidChannelStats;
  expiresAt: number;
}

let cachedMasjidStats: CachedChannelMeta | null = null;

function getSanitizedYouTubeApiKey(): string {
  const raw = process.env.YOUTUBE_API_KEY?.trim() ?? '';
  const unquoted = raw.replace(/^["']|["']$/g, '').trim();
  if (!unquoted || unquoted === 'MY_YOUTUBE_API_KEY' || unquoted === 'YOUR_YOUTUBE_API_KEY') {
    return '';
  }
  return unquoted;
}

export function isYouTubeApiConfigured(): boolean {
  return getSanitizedYouTubeApiKey().length > 0;
}

export function clearMasjidChannelCache(): void {
  cachedMasjidStats = null;
}

interface GoogleApiErrorParsed {
  reason: string | null;
  message: string;
  isKeyOrConfigError: boolean;
}

async function parseGoogleApiError(res: Response): Promise<GoogleApiErrorParsed> {
  try {
    const body = (await res.json()) as {
      error?: {
        message?: string;
        errors?: Array<{ reason?: string; message?: string }>;
        details?: Array<{ reason?: string }>;
      };
    };
    const reason =
      body.error?.errors?.[0]?.reason ?? body.error?.details?.[0]?.reason ?? null;
    const rawMessage = body.error?.message ?? `HTTP ${res.status}`;
    const isKeyOrConfigError =
      reason === 'keyInvalid' ||
      reason === 'API_KEY_INVALID' ||
      reason === 'accessNotConfigured' ||
      reason === 'API_KEY_SERVICE_BLOCKED' ||
      reason === 'ipRefererBlocked' ||
      /api key not valid|has not been used in project|service.*disabled/i.test(rawMessage);

    return {
      reason,
      message: rawMessage,
      isKeyOrConfigError,
    };
  } catch {
    return {
      reason: null,
      message: `HTTP ${res.status}`,
      isKeyOrConfigError: false,
    };
  }
}

function extractHandleOrChannelId(rawInput: string): {
  type: 'id' | 'handle' | 'username' | 'invalid';
  value: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 200) {
    return { type: 'invalid', value: '' };
  }

  // Reject unsafe schemes or script payloads
  if (/[<>;"'`]/.test(trimmed) || /^(javascript|data|vbscript):/i.test(trimmed)) {
    return { type: 'invalid', value: '' };
  }

  // Direct Channel ID (starts with UC, 22-30 chars)
  if (/^UC[a-zA-Z0-9_-]{20,30}$/.test(trimmed)) {
    return { type: 'id', value: trimmed };
  }

  // Direct @handle
  if (/^@[a-zA-Z0-9._-]{2,60}$/.test(trimmed)) {
    return { type: 'handle', value: trimmed };
  }

  // Parse YouTube URL safely without ever fetching arbitrary URLs
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.includes('youtube.com') ||
    trimmed.includes('youtu.be')
  ) {
    try {
      const normalized = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
      const url = new URL(normalized);
      const allowedHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];
      if (!allowedHosts.includes(url.hostname.toLowerCase())) {
        return { type: 'invalid', value: '' };
      }

      const channelMatch = url.pathname.match(/^\/channel\/(UC[a-zA-Z0-9_-]{20,30})/);
      if (channelMatch) {
        return { type: 'id', value: channelMatch[1] };
      }

      const handleMatch = url.pathname.match(/^\/(@[a-zA-Z0-9._-]{2,60})/);
      if (handleMatch) {
        return { type: 'handle', value: handleMatch[1] };
      }

      const userMatch = url.pathname.match(/^\/user\/([a-zA-Z0-9._-]{2,60})/);
      if (userMatch) {
        return { type: 'username', value: userMatch[1] };
      }
    } catch {
      return { type: 'invalid', value: '' };
    }
  }

  // Fallback bare username -> treat as handle
  if (/^[a-zA-Z0-9._-]{3,50}$/.test(trimmed)) {
    return { type: 'handle', value: `@${trimmed}` };
  }

  return { type: 'invalid', value: '' };
}

export async function fetchMasjidChannelStats(
  channelId: string,
  fallbackName: string,
  fallbackHandle: string
): Promise<MasjidChannelStats> {
  const apiKey = getSanitizedYouTubeApiKey();
  if (!apiKey) {
    return {
      channelId,
      title: fallbackName,
      customUrl: fallbackHandle,
      subscriberCount: null,
      videoCount: null,
      fetchedFromApi: false,
      apiStatusMessage: 'YOUTUBE_API_KEY belum diatur di Environment Secrets.',
    };
  }

  if (
    cachedMasjidStats &&
    cachedMasjidStats.data.channelId === channelId &&
    cachedMasjidStats.expiresAt > Date.now()
  ) {
    return cachedMasjidStats.data;
  }

  try {
    const query = new URLSearchParams({
      part: 'snippet,statistics',
      key: apiKey,
    });
    if (/^UC[a-zA-Z0-9_-]{20,30}$/.test(channelId.trim())) {
      query.set('id', channelId.trim());
    } else if (fallbackHandle) {
      query.set('forHandle', fallbackHandle.startsWith('@') ? fallbackHandle : `@${fallbackHandle}`);
    } else {
      query.set('id', channelId.trim());
    }

    const res = await fetch(`${YT_API_BASE}/channels?${query.toString()}`, {
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      const err = await parseGoogleApiError(res);
      return {
        channelId,
        title: fallbackName,
        customUrl: fallbackHandle,
        subscriberCount: null,
        videoCount: null,
        fetchedFromApi: false,
        apiStatusMessage: `YouTube API (${res.status}): ${err.message}`,
      };
    }

    const json = (await res.json()) as {
      items?: Array<{
        id: string;
        snippet?: { title?: string; customUrl?: string };
        statistics?: { subscriberCount?: string; videoCount?: string };
      }>;
    };

    const item = json.items?.[0];
    if (!item) {
      return {
        channelId,
        title: fallbackName,
        customUrl: fallbackHandle,
        subscriberCount: null,
        videoCount: null,
        fetchedFromApi: false,
        apiStatusMessage: `Channel ID "${channelId}" tidak ditemukan di YouTube Data API.`,
      };
    }

    const stats: MasjidChannelStats = {
      channelId: item.id,
      title: item.snippet?.title ?? fallbackName,
      customUrl: item.snippet?.customUrl ?? fallbackHandle,
      subscriberCount: item.statistics?.subscriberCount ?? null,
      videoCount: item.statistics?.videoCount ?? null,
      fetchedFromApi: true,
      apiStatusMessage: 'Terhubung dengan YouTube Data API v3',
    };

    cachedMasjidStats = {
      data: stats,
      expiresAt: Date.now() + 60_000,
    };

    return stats;
  } catch {
    return {
      channelId,
      title: fallbackName,
      customUrl: fallbackHandle,
      subscriberCount: null,
      videoCount: null,
      fetchedFromApi: false,
      apiStatusMessage: 'Koneksi ke YouTube Data API timeout.',
    };
  }
}

export async function verifyYouTubeSubscription(params: {
  userInput: string;
  masjidChannelId: string;
  masjidHandle: string;
  sandboxMode: boolean;
}): Promise<SubscriptionCheckResult> {
  const parsed = extractHandleOrChannelId(params.userInput);
  if (parsed.type === 'invalid') {
    return {
      outcome: 'channel_not_found',
      verificationMethod: 'youtube_api_key',
      userChannelId: null,
      userChannelTitle: null,
      message:
        'Format akun YouTube tidak valid. Masukkan @handle YouTube (contoh: @ahmad.jamaah), tautan profil YouTube, atau Channel ID (UC...).',
    };
  }

  const apiKey = getSanitizedYouTubeApiKey();

  if (!apiKey) {
    if (params.sandboxMode) {
      return {
        outcome: 'verified',
        verificationMethod: 'demo_sandbox',
        userChannelId: parsed.type === 'id' ? parsed.value : `SIM-${parsed.value.replace('@', '')}`,
        userChannelTitle: parsed.value,
        message:
          'Terverifikasi melalui Mode Simulasi Lokal (YOUTUBE_API_KEY belum diatur di server).',
      };
    }

    return {
      outcome: 'api_not_configured',
      verificationMethod: 'youtube_api_key',
      userChannelId: null,
      userChannelTitle: null,
      message:
        'Kunci YouTube Data API v3 (YOUTUBE_API_KEY) belum diatur oleh admin di server. Hubungi pengurus masjid atau aktifkan Mode Simulasi pada panel admin.',
    };
  }

  try {
    // Step 1: Resolve user's YouTube channel via channels.list
    const channelQuery = new URLSearchParams({
      part: 'snippet',
      key: apiKey,
    });
    if (parsed.type === 'id') {
      channelQuery.set('id', parsed.value);
    } else if (parsed.type === 'username') {
      channelQuery.set('forUsername', parsed.value);
    } else {
      channelQuery.set('forHandle', parsed.value);
    }

    const channelRes = await fetch(`${YT_API_BASE}/channels?${channelQuery.toString()}`, {
      signal: AbortSignal.timeout(7000),
    });

    if (!channelRes.ok) {
      const err = await parseGoogleApiError(channelRes);
      if (err.isKeyOrConfigError && params.sandboxMode) {
        return {
          outcome: 'verified',
          verificationMethod: 'demo_sandbox',
          userChannelId: parsed.type === 'id' ? parsed.value : `SIM-${parsed.value.replace('@', '')}`,
          userChannelTitle: parsed.value,
          message:
            'Terverifikasi melalui Mode Simulasi Lokal (YOUTUBE_API_KEY pada server belum valid/aktif untuk YouTube Data API v3).',
          apiErrorDetail: err.message,
        };
      }

      return {
        outcome: 'api_error',
        verificationMethod: 'youtube_api_key',
        userChannelId: null,
        userChannelTitle: null,
        message: err.isKeyOrConfigError
          ? `Kunci YOUTUBE_API_KEY bermasalah (${err.message}). Periksa API Key & aktifkan YouTube Data API v3 di Google Cloud Console.`
          : `YouTube API menolak permintaan (HTTP ${channelRes.status}: ${err.message}).`,
        apiErrorDetail: err.message,
      };
    }

    const channelJson = (await channelRes.json()) as {
      items?: Array<{ id: string; snippet?: { title?: string } }>;
    };

    const userChannel = channelJson.items?.[0];
    if (!userChannel) {
      return {
        outcome: 'channel_not_found',
        verificationMethod: 'youtube_api_key',
        userChannelId: null,
        userChannelTitle: null,
        message: `Channel atau handle YouTube "${parsed.value}" tidak ditemukan. Pastikan penulisan @handle sesuai profil YouTube Anda.`,
      };
    }

    // Resolve masjid target channel ID if masjidHandle is provided instead of UC...
    let targetChannelId = params.masjidChannelId.trim();
    if (!/^UC[a-zA-Z0-9_-]{20,30}$/.test(targetChannelId) && params.masjidHandle) {
      const targetQuery = new URLSearchParams({
        part: 'id',
        forHandle: params.masjidHandle.startsWith('@') ? params.masjidHandle : `@${params.masjidHandle}`,
        key: apiKey,
      });
      const targetRes = await fetch(`${YT_API_BASE}/channels?${targetQuery.toString()}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (targetRes.ok) {
        const targetJson = (await targetRes.json()) as { items?: Array<{ id: string }> };
        if (targetJson.items?.[0]?.id) {
          targetChannelId = targetJson.items[0].id;
        }
      }
    }

    // Step 2: Check subscriptions.list in real-time using API key
    const subQuery = new URLSearchParams({
      part: 'snippet',
      channelId: userChannel.id,
      forChannelId: targetChannelId,
      key: apiKey,
    });

    const subRes = await fetch(`${YT_API_BASE}/subscriptions?${subQuery.toString()}`, {
      signal: AbortSignal.timeout(7000),
    });

    if (subRes.status === 403) {
      const err = await parseGoogleApiError(subRes);
      if (err.reason === 'subscriptionForbidden') {
        return {
          outcome: 'subscriptions_private',
          verificationMethod: 'youtube_api_key',
          userChannelId: userChannel.id,
          userChannelTitle: userChannel.snippet?.title ?? parsed.value,
          message:
            'Daftar langganan (Subscriptions) akun YouTube Anda masih disetel Privat. Buka YouTube → Setelan → Privasi → matikan "Jaga semua langganan saya tetap pribadi", lalu klik verifikasi lagi.',
        };
      }
    }

    if (!subRes.ok) {
      const err = await parseGoogleApiError(subRes);
      return {
        outcome: 'api_error',
        verificationMethod: 'youtube_api_key',
        userChannelId: userChannel.id,
        userChannelTitle: userChannel.snippet?.title ?? parsed.value,
        message: `YouTube API mengembalikan status ${subRes.status} (${err.message}) saat memeriksa langganan.`,
        apiErrorDetail: err.message,
      };
    }

    const subJson = (await subRes.json()) as {
      items?: Array<{ id: string; snippet?: { title?: string } }>;
    };

    if (subJson.items && subJson.items.length > 0) {
      return {
        outcome: 'verified',
        verificationMethod: 'youtube_api_key',
        userChannelId: userChannel.id,
        userChannelTitle: userChannel.snippet?.title ?? parsed.value,
        message: 'Langganan terverifikasi secara real-time melalui YouTube Data API v3.',
      };
    }

    return {
      outcome: 'not_subscribed',
      verificationMethod: 'youtube_api_key',
      userChannelId: userChannel.id,
      userChannelTitle: userChannel.snippet?.title ?? parsed.value,
      message:
        'Akun Anda belum terdeteksi berlangganan kanal YouTube masjid. Silakan tekan tombol Subscribe pada halaman kanal terlebih dahulu lalu coba verifikasi kembali.',
    };
  } catch {
    return {
      outcome: 'api_error',
      verificationMethod: 'youtube_api_key',
      userChannelId: null,
      userChannelTitle: null,
      message: 'Koneksi ke server YouTube API mengalami timeout. Silakan coba kembali.',
    };
  }
}
