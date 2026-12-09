import { store } from '../storage/stateStore.js';
import { getValidSpotifyToken } from './spotifyAuth.js';

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

async function spotifyFetch(endpoint, options = {}) {
  const token = await getValidSpotifyToken();
  if (!token) {
    throw new Error('Conecta tu cuenta de Spotify primero.');
  }

  const response = await fetch(`${SPOTIFY_API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (response.status === 204) {
    return null;
  }

  const rawText = await response.text();
  let data = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    const apiMsg = (data?.error?.message || rawText || '').trim();
    let message = apiMsg || `Error de Spotify (${response.status})`;

    if (response.status === 403) {
      const detail = apiMsg && apiMsg.toLowerCase() !== 'forbidden' ? ` (${apiMsg})` : '';
      if (/not registered|allowlist|dashboard/i.test(apiMsg)) {
        message = `Acceso denegado por Spotify (403)${detail}. Agrega tu correo de Spotify en Developer Dashboard → tu app → Settings → User Management.`;
      } else if (/premium/i.test(apiMsg)) {
        message = `Spotify requiere Premium para su Web API en Modo Desarrollo (403)${detail}. Si usas Spotify Free, desconecta OAuth y pega enlaces de open.spotify.com en "Buscar y Agregar" para usar el reproductor oficial embebido.`;
      } else {
        message = `Spotify rechazó la consulta (403)${detail}. Desde 2026 Spotify exige dos cosas para apps en Modo Desarrollo: (1) tener Spotify Premium en la cuenta dueña de la app y (2) agregar tu correo en Developer Dashboard → Settings → User Management. Si usas Spotify Free, pega enlaces de open.spotify.com arriba en "Buscar y Agregar" sin conectar OAuth.`;
      }
    }

    const err = new Error(message);
    err.status = response.status;
    err.apiMessage = apiMsg;
    throw err;
  }
  return data;
}

export function normalizeSpotifyTrack(item) {
  if (!item || !item.id) return null;
  const cover =
    item.album?.images?.[0]?.url ||
    item.album?.images?.[1]?.url ||
    '/covers/cover_amber_vinyl.png';
  const artists = (item.artists || []).map((a) => a.name).filter(Boolean).join(', ');
  return {
    id: `spotify-${item.id}`,
    spotifyId: item.id,
    spotifyUri: item.uri || `spotify:track:${item.id}`,
    title: item.name || 'Pista de Spotify',
    artist: artists || 'Artista en Spotify',
    album: item.album?.name || 'Spotify',
    duration: Math.round((item.duration_ms || 180000) / 1000),
    cover,
    source: 'spotify',
    externalUrl: item.external_urls?.spotify || `https://open.spotify.com/track/${item.id}`,
  };
}

export async function getCurrentUserProfile() {
  const profile = await spotifyFetch('/me');
  const compact = {
    id: profile.id,
    displayName: profile.display_name || profile.id,
    email: profile.email || '',
    product: profile.product || '',
    avatar: profile.images?.[0]?.url || '',
  };
  store.updateCredentials({ spotifyProfile: compact });
  return compact;
}

export async function searchSpotifyTracks(query, limit = 10) {
  const q = (query || '').trim();
  if (!q) return [];
  const safeLimit = Math.max(1, Math.min(10, Number(limit) || 10));
  const data = await spotifyFetch(
    `/search?type=track&limit=${safeLimit}&q=${encodeURIComponent(q)}`
  );
  return (data.tracks?.items || []).map(normalizeSpotifyTrack).filter(Boolean);
}

export async function fetchSpotifyTrackById(trackId) {
  const item = await spotifyFetch(`/tracks/${encodeURIComponent(trackId)}`);
  return normalizeSpotifyTrack(item);
}

export async function getUserPlaylists(limit = 20) {
  const data = await spotifyFetch(`/me/playlists?limit=${limit}`);
  return (data.items || []).map((pl) => ({
    id: pl.id,
    name: pl.name,
    description: pl.description || '',
    total: pl.items?.total ?? pl.tracks?.total ?? 0,
    cover: pl.images?.[0]?.url || '/covers/cover_amber_vinyl.png',
  }));
}

export async function getPlaylistTracks(playlistId, limit = 40) {
  const encodedId = encodeURIComponent(playlistId);
  let data;
  try {
    data = await spotifyFetch(`/playlists/${encodedId}/items?limit=${limit}`);
  } catch (err) {
    if (err?.status === 404) {
      data = await spotifyFetch(`/playlists/${encodedId}/tracks?limit=${limit}`);
    } else {
      throw err;
    }
  }
  return (data.items || [])
    .map((entry) => normalizeSpotifyTrack(entry.item || entry.track))
    .filter(Boolean);
}

export async function getLikedTracks(limit = 30) {
  const data = await spotifyFetch(`/me/tracks?limit=${limit}`);
  return (data.items || [])
    .map((entry) => normalizeSpotifyTrack(entry.item || entry.track))
    .filter(Boolean);
}

export async function startPlaybackOnDevice(deviceId, spotifyUri) {
  await spotifyFetch(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    body: JSON.stringify({ uris: [spotifyUri] }),
  });
}
