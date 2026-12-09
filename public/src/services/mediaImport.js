import { store } from '../storage/stateStore.js';
import { saveAudioFile } from '../storage/localDb.js';
import { parseYouTubeUrl, fetchYouTubeTrackByUrl, importYouTubePlaylist } from './youtubeApi.js';
import { isSpotifyConnected } from './spotifyAuth.js';
import { fetchSpotifyTrackById, getPlaylistTracks } from './spotifyApi.js';

function parseSpotifyUrl(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    if (u.hostname.toLowerCase() !== 'open.spotify.com') return null;
    const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
    // Handle optional locale prefix like /intl-es/track/...
    const cleanParts = parts[0]?.startsWith('intl-') ? parts.slice(1) : parts;
    const type = cleanParts[0];
    const id = cleanParts[1];
    if (!type || !id) return null;
    if (!['track', 'playlist', 'album'].includes(type)) return null;
    return { type, id, canonicalUrl: `https://open.spotify.com/${type}/${id}` };
  } catch {
    return null;
  }
}

function isDirectAudioUrl(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    return /\.(mp3|wav|ogg|m4a|flac|aac|opus)(\?.*)?$/i.test(u.pathname);
  } catch {
    return false;
  }
}

export async function importFromUrl(rawUrl) {
  const input = (rawUrl || '').trim();
  if (!input) {
    throw new Error('Pega un enlace válido de YouTube, Spotify o audio directo.');
  }

  // 1. YouTube URL
  const yt = parseYouTubeUrl(input);
  if (yt) {
    if (yt.videoId) {
      const track = await fetchYouTubeTrackByUrl(yt.canonicalUrl);
      store.addTracks([track]);
      return { tracks: [track], message: `Agregado desde YouTube: ${track.title}` };
    }
    if (yt.playlistId) {
      const { youtubeApiKey } = store.getState().credentials;
      const tracks = await importYouTubePlaylist(yt.playlistId, youtubeApiKey);
      store.addTracks(tracks);
      return { tracks, message: `Se importaron ${tracks.length} pistas de la playlist de YouTube.` };
    }
  }

  // 2. Spotify URL (track, album, or playlist — works with or without account!)
  const sp = parseSpotifyUrl(input);
  if (sp) {
    if (sp.type === 'track' && isSpotifyConnected()) {
      try {
        const apiTrack = await fetchSpotifyTrackById(sp.id);
        if (apiTrack) {
          apiTrack.spotifyType = 'track';
          store.addTracks([apiTrack]);
          return { tracks: [apiTrack], message: `Agregado desde Spotify: ${apiTrack.title}` };
        }
      } catch {
        // Fallback to oEmbed below
      }
    }

    if (sp.type === 'playlist' && isSpotifyConnected()) {
      try {
        const tracks = await getPlaylistTracks(sp.id);
        if (tracks.length) {
          store.addTracks(tracks);
          return { tracks, message: `Se importaron ${tracks.length} canciones desde Spotify.` };
        }
      } catch {
        // Fallback to oEmbed playlist card below
      }
    }

    const typeLabels = {
      track: 'Pista de Spotify',
      album: 'Álbum de Spotify',
      playlist: 'Playlist de Spotify',
    };
    let title = typeLabels[sp.type] || 'Spotify';
    let cover = '/covers/cover_amber_vinyl.png';
    try {
      const resp = await fetch(`/api/oembed/spotify?url=${encodeURIComponent(sp.canonicalUrl)}`);
      if (resp.ok) {
        const meta = await resp.json();
        if (meta.title) title = meta.title;
        if (meta.thumbnail_url) cover = meta.thumbnail_url;
      }
    } catch {
      // Fallback metadata works offline
    }

    const track = {
      id: `spotify-${sp.type}-${sp.id}`,
      spotifyId: sp.id,
      spotifyType: sp.type,
      spotifyUri: `spotify:${sp.type}:${sp.id}`,
      title,
      artist: 'Spotify (modo gratuito oficial)',
      album: typeLabels[sp.type] || 'Spotify',
      duration: sp.type === 'track' ? 180 : 0,
      cover,
      source: 'spotify',
      externalUrl: sp.canonicalUrl,
    };
    store.addTracks([track]);
    return { tracks: [track], message: `Agregado desde Spotify: ${track.title}` };
  }

  // 3. Direct Audio File URL
  if (isDirectAudioUrl(input)) {
    const parsed = new URL(input);
    const filename = decodeURIComponent(parsed.pathname.split('/').pop() || 'Audio directo');
    const cleanTitle = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const id = `direct-${btoa(unescape(encodeURIComponent(input))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 18)}`;
    const track = {
      id,
      title: cleanTitle || 'Audio remoto',
      artist: parsed.hostname,
      album: 'Flujo Directo',
      duration: 0,
      cover: '/covers/cover_coastal_tape.png',
      source: 'local',
      streamUrl: input,
    };
    store.addTracks([track]);
    return { tracks: [track], message: `Audio directo agregado: ${track.title}` };
  }

  throw new Error('Enlace no reconocido. Usa un enlace de YouTube, Spotify o archivo de audio (.mp3/.wav/.ogg/.m4a/.flac).');
}

function parseFilenameMeta(filename) {
  const base = filename.replace(/\.[^.]+$/, '').trim();
  const sep = base.indexOf(' - ');
  if (sep > 0) {
    return {
      artist: base.slice(0, sep).trim() || 'Archivo local',
      title: base.slice(sep + 3).trim() || base,
    };
  }
  return {
    artist: 'Biblioteca Local',
    title: base.replace(/_/g, ' ').trim() || 'Pista local',
  };
}

function probeAudioDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

const LOCAL_COVERS = [
  '/covers/cover_amber_vinyl.png',
  '/covers/cover_midnight_keys.png',
  '/covers/cover_coastal_tape.png',
  '/covers/cover_botanical_dub.png',
  '/covers/cover_nordic_ambient.png',
  '/covers/cover_analog_pulse.png',
];

export async function importLocalFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => {
    if (f.type && f.type.startsWith('audio/')) return true;
    return /\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i.test(f.name);
  });

  if (files.length === 0) {
    throw new Error('No se seleccionaron archivos de audio compatibles.');
  }

  const imported = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const duration = await probeAudioDuration(file);
    const meta = parseFilenameMeta(file.name);

    await saveAudioFile(id, file, { name: file.name });

    imported.push({
      id,
      localFileId: id,
      title: meta.title,
      artist: meta.artist,
      album: 'Archivo Local (Sin Anuncios)',
      duration,
      cover: LOCAL_COVERS[(imported.length + file.name.length) % LOCAL_COVERS.length],
      source: 'local',
      fileSize: file.size,
      fileName: file.name,
    });
  }

  store.addTracks(imported);
  return imported;
}
