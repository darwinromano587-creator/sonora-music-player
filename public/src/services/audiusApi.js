const APP_NAME = 'Sonora';
const DEFAULT_HOST = 'https://discoveryprovider.audius.co';
let cachedHost = null;
const trendingCache = new Map();

async function getAudiusHost() {
  if (cachedHost) return cachedHost;
  try {
    const resp = await fetch('https://api.audius.co', {
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const json = await resp.json();
      const hosts = Array.isArray(json?.data) ? json.data : [];
      const firstHttps = hosts.find((h) => typeof h === 'string' && h.startsWith('https://'));
      if (firstHttps) {
        cachedHost = firstHttps.replace(/\/+$/, '');
        return cachedHost;
      }
    }
  } catch {
    // Fallback to default discovery provider
  }
  cachedHost = DEFAULT_HOST;
  return cachedHost;
}

export function normalizeAudiusTrack(item, host = DEFAULT_HOST) {
  if (!item || !item.id) return null;
  const cover =
    item.artwork?.['480x480'] ||
    item.artwork?.['150x150'] ||
    item.artwork?.['1000x1000'] ||
    '/covers/cover_analog_pulse.png';
  return {
    id: `audius-${item.id}`,
    audiusId: item.id,
    title: item.title || 'Pista de Audius',
    artist: item.user?.name || item.user?.handle || 'Artista en Audius',
    album: item.genre || 'Audius Gratis',
    genre: item.genre || '',
    duration: Math.round(Number(item.duration) || 0),
    cover,
    source: 'audius',
    streamUrl: `${host}/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=${APP_NAME}`,
    externalUrl: item.permalink ? `https://audius.co${item.permalink}` : 'https://audius.co',
  };
}

export async function getAudiusTrending(genre = 'all', limit = 15) {
  const cleanGenre = (genre || 'all').trim() || 'all';
  const cacheKey = `${cleanGenre}:${limit}`;
  if (trendingCache.has(cacheKey)) {
    return trendingCache.get(cacheKey);
  }

  const host = await getAudiusHost();
  const params = new URLSearchParams({
    app_name: APP_NAME,
    limit: String(limit),
  });
  if (cleanGenre !== 'all') {
    params.set('genre', cleanGenre);
  }

  const resp = await fetch(`${host}/v1/tracks/trending?${params.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`No se pudieron cargar tendencias de Audius (${resp.status}).`);
  }

  const data = await resp.json();
  let tracks = (data.data || []).map((item) => normalizeAudiusTrack(item, host)).filter(Boolean);

  // Fallback to search if a specific genre shelf has no trending entries
  if (tracks.length === 0 && cleanGenre !== 'all') {
    tracks = await searchAudiusTracks(cleanGenre, limit);
  }

  if (tracks.length > 0) {
    trendingCache.set(cacheKey, tracks);
  }
  return tracks;
}

export async function searchAudiusTracks(query, limit = 15) {
  const q = (query || '').trim();
  if (!q) return [];
  const host = await getAudiusHost();
  const params = new URLSearchParams({
    query: q,
    app_name: APP_NAME,
    limit: String(limit),
  });
  const resp = await fetch(`${host}/v1/tracks/search?${params.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Error buscando en Audius (${resp.status}).`);
  }
  const data = await resp.json();
  return (data.data || []).map((item) => normalizeAudiusTrack(item, host)).filter(Boolean);
}
