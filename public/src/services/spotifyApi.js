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

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `Error de Spotify (${response.status})`;
    throw new Error(message);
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
    product: profile.product || 'free',
    avatar: profile.images?.[0]?.url || '',
  };
  store.updateCredentials({ spotifyProfile: compact });
  return compact;
}

export async function searchSpotifyTracks(query, limit = 15) {
  const q = (query || '').trim();
  if (!q) return [];
  const data = await spotifyFetch(
    `/search?type=track&limit=${limit}&q=${encodeURIComponent(q)}`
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
    total: pl.tracks?.total || 0,
    cover: pl.images?.[0]?.url || '/covers/cover_amber_vinyl.png',
  }));
}

export async function getPlaylistTracks(playlistId, limit = 40) {
  const data = await spotifyFetch(`/playlists/${encodeURIComponent(playlistId)}/tracks?limit=${limit}`);
  return (data.items || [])
    .map((entry) => normalizeSpotifyTrack(entry.track))
    .filter(Boolean);
}

export async function getLikedTracks(limit = 30) {
  const data = await spotifyFetch(`/me/tracks?limit=${limit}`);
  return (data.items || [])
    .map((entry) => normalizeSpotifyTrack(entry.track))
    .filter(Boolean);
}

export async function startPlaybackOnDevice(deviceId, spotifyUri) {
  await spotifyFetch(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    body: JSON.stringify({ uris: [spotifyUri] }),
  });
}
