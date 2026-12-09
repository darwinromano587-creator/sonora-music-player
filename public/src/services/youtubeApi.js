import { store } from '../storage/stateStore.js';
import { getValidYouTubeToken } from './youtubeAuth.js';

const YT_DATA_API_BASE = 'https://www.googleapis.com/youtube/v3';

export function parseYouTubeUrl(input) {
  const raw = (input || '').trim();
  if (!raw) return null;

  // Raw 11-char video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    return { videoId: raw, playlistId: null, canonicalUrl: `https://www.youtube.com/watch?v=${raw}` };
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const validHosts = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be',
  ]);
  if (!validHosts.has(host)) return null;

  let videoId = null;
  const playlistId = parsed.searchParams.get('list');

  if (host === 'youtu.be') {
    videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || null;
  } else if (parsed.pathname.startsWith('/shorts/')) {
    videoId = parsed.pathname.split('/')[2] || null;
  } else if (parsed.pathname.startsWith('/embed/')) {
    videoId = parsed.pathname.split('/')[2] || null;
  } else {
    videoId = parsed.searchParams.get('v');
  }

  if (videoId && !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    videoId = null;
  }

  if (!videoId && !playlistId) return null;

  return {
    videoId,
    playlistId,
    canonicalUrl: videoId
      ? `https://www.youtube.com/watch?v=${videoId}`
      : `https://www.youtube.com/playlist?list=${playlistId}`,
  };
}

export function parseIso8601Duration(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

async function ytApiFetch(pathWithQuery, apiKey = '') {
  const oauthToken = getValidYouTubeToken();
  const key = (apiKey || store.getState().credentials.youtubeApiKey || '').trim();

  if (!oauthToken && !key) {
    throw new Error('Conecta tu cuenta de YouTube (Google OAuth) o ingresa una YouTube Data API v3 Key.');
  }

  const sep = pathWithQuery.includes('?') ? '&' : '?';
  const url = oauthToken
    ? `${YT_DATA_API_BASE}${pathWithQuery}`
    : `${YT_DATA_API_BASE}${pathWithQuery}${sep}key=${encodeURIComponent(key)}`;

  const headers = oauthToken ? { Authorization: `Bearer ${oauthToken}` } : {};
  const resp = await fetch(url, { headers });
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok) {
    throw new Error(data?.error?.message || `Error en YouTube API (${resp.status})`);
  }
  return data;
}

export async function fetchYouTubeTrackByUrl(rawUrl) {
  const parsed = parseYouTubeUrl(rawUrl);
  if (!parsed || !parsed.videoId) {
    throw new Error('Enlace de YouTube inválido. Pega un enlace de video válido (youtube.com o youtu.be).');
  }

  const videoId = parsed.videoId;
  let title = `Video de YouTube (${videoId})`;
  let artist = 'YouTube Oficial';
  let cover = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  try {
    const resp = await fetch(`/api/oembed/youtube?url=${encodeURIComponent(parsed.canonicalUrl)}`);
    if (resp.ok) {
      const meta = await resp.json();
      if (meta.title) title = meta.title;
      if (meta.author_name) artist = meta.author_name;
      if (meta.thumbnail_url) cover = meta.thumbnail_url;
    }
  } catch {
    // Fallback thumbnail/title works offline or if oEmbed fails
  }

  return {
    id: `youtube-${videoId}`,
    youtubeId: videoId,
    title,
    artist,
    album: 'YouTube',
    duration: 0,
    cover,
    source: 'youtube',
    externalUrl: parsed.canonicalUrl,
  };
}

export async function getYouTubeChannelProfile() {
  const data = await ytApiFetch('/channels?part=snippet&mine=true');
  const item = data.items?.[0];
  const profile = item
    ? {
        id: item.id,
        title: item.snippet?.title || 'Canal de YouTube',
        avatar: item.snippet?.thumbnails?.default?.url || '',
      }
    : {
        id: 'yt-user',
        title: 'Cuenta de YouTube conectada',
        avatar: '',
      };
  store.updateCredentials({ youtubeProfile: profile });
  return profile;
}

export async function getYouTubeUserPlaylists(limit = 6) {
  const data = await ytApiFetch(`/playlists?part=snippet,contentDetails&mine=true&maxResults=${limit}`);
  return (data.items || []).map((pl) => ({
    id: pl.id,
    name: pl.snippet?.title || 'Playlist de YouTube',
    description: pl.snippet?.description || '',
    total: pl.contentDetails?.itemCount || 0,
  }));
}

export async function getYouTubeLikedVideos(limit = 25) {
  const data = await ytApiFetch(`/videos?part=snippet,contentDetails&myRating=like&maxResults=${limit}`);
  return (data.items || [])
    .map((item) => {
      const videoId = item.id;
      if (!videoId) return null;
      const sn = item.snippet || {};
      return {
        id: `youtube-${videoId}`,
        youtubeId: videoId,
        title: sn.title || 'Video de YouTube',
        artist: sn.channelTitle || 'YouTube',
        album: 'Me gusta en YouTube',
        duration: parseIso8601Duration(item.contentDetails?.duration),
        cover:
          sn.thumbnails?.high?.url ||
          sn.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        source: 'youtube',
        externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    })
    .filter(Boolean);
}

export async function searchYouTube(query, apiKey = '', maxResults = 12) {
  const q = (query || '').trim();
  if (!q) return [];

  const searchData = await ytApiFetch(
    `/search?part=snippet&type=video&videoCategoryId=10&maxResults=${maxResults}&q=${encodeURIComponent(q)}`,
    apiKey
  );

  const items = searchData.items || [];
  const ids = items.map((i) => i.id?.videoId).filter(Boolean);
  const durations = new Map();

  if (ids.length > 0) {
    try {
      const detailsData = await ytApiFetch(
        `/videos?part=contentDetails&id=${encodeURIComponent(ids.join(','))}`,
        apiKey
      );
      for (const v of detailsData.items || []) {
        durations.set(v.id, parseIso8601Duration(v.contentDetails?.duration));
      }
    } catch {
      // Duration enrichment is optional
    }
  }

  return items
    .map((item) => {
      const videoId = item.id?.videoId;
      if (!videoId) return null;
      const sn = item.snippet || {};
      return {
        id: `youtube-${videoId}`,
        youtubeId: videoId,
        title: sn.title || 'Video de YouTube',
        artist: sn.channelTitle || 'YouTube',
        album: 'YouTube',
        duration: durations.get(videoId) || 0,
        cover:
          sn.thumbnails?.high?.url ||
          sn.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        source: 'youtube',
        externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    })
    .filter(Boolean);
}

export async function importYouTubePlaylist(playlistId, apiKey = '', maxResults = 25) {
  const data = await ytApiFetch(
    `/playlistItems?part=snippet&maxResults=${maxResults}&playlistId=${encodeURIComponent(playlistId)}`,
    apiKey
  );

  return (data.items || [])
    .map((item) => {
      const sn = item.snippet || {};
      const videoId = sn.resourceId?.videoId;
      if (!videoId) return null;
      return {
        id: `youtube-${videoId}`,
        youtubeId: videoId,
        title: sn.title || 'Video de YouTube',
        artist: sn.videoOwnerChannelTitle || sn.channelTitle || 'YouTube',
        album: 'Playlist de YouTube',
        duration: 0,
        cover:
          sn.thumbnails?.high?.url ||
          sn.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        source: 'youtube',
        externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    })
    .filter(Boolean);
}
