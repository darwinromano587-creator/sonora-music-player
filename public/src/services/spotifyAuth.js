import { store } from '../storage/stateStore.js';

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SESSION_VERIFIER_KEY = 'sonora_sp_verifier';
const SESSION_STATE_KEY = 'sonora_sp_state';
const SESSION_CLIENT_KEY = 'sonora_sp_client_id';

export const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read',
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ');

export function getRedirectUri() {
  return `${window.location.origin}/callback`;
}

function generateRandomString(length = 64) {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const values = new Uint8Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, (v) => charset[v % charset.length]).join('');
}

async function createCodeChallenge(verifier) {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function startSpotifyLogin(clientIdInput) {
  const clientId = (clientIdInput || store.getState().credentials.spotifyClientId || '').trim();
  if (!clientId) {
    throw new Error('Ingresa tu Spotify Client ID antes de conectar.');
  }

  store.updateCredentials({ spotifyClientId: clientId });

  const verifier = generateRandomString(64);
  const state = generateRandomString(24);
  const challenge = await createCodeChallenge(verifier);

  sessionStorage.setItem(SESSION_VERIFIER_KEY, verifier);
  sessionStorage.setItem(SESSION_STATE_KEY, state);
  sessionStorage.setItem(SESSION_CLIENT_KEY, clientId);

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: getRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
    scope: SPOTIFY_SCOPES,
  });

  window.location.assign(`${SPOTIFY_AUTHORIZE_URL}?${params.toString()}`);
}

export async function handleSpotifyCallback() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  const returnedState = url.searchParams.get('state');

  if (!code && !error) {
    return null;
  }

  // Clean URL cleanly regardless of outcome
  const cleanUrl = () => {
    window.history.replaceState({}, document.title, '/');
  };

  if (error) {
    cleanUrl();
    throw new Error(`Spotify canceló la autorización: ${error}`);
  }

  const expectedState = sessionStorage.getItem(SESSION_STATE_KEY);
  const verifier = sessionStorage.getItem(SESSION_VERIFIER_KEY);
  const clientId =
    sessionStorage.getItem(SESSION_CLIENT_KEY) ||
    store.getState().credentials.spotifyClientId;

  sessionStorage.removeItem(SESSION_STATE_KEY);
  sessionStorage.removeItem(SESSION_VERIFIER_KEY);
  sessionStorage.removeItem(SESSION_CLIENT_KEY);

  if (!verifier || !clientId || !returnedState || returnedState !== expectedState) {
    cleanUrl();
    throw new Error('La verificación de seguridad (state/PKCE) de Spotify no coincidió.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getRedirectUri(),
    code_verifier: verifier,
  });

  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const payload = await response.json();
  cleanUrl();

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || 'No se pudo obtener el token de Spotify.');
  }

  const expiresAt = Date.now() + (Number(payload.expires_in) || 3600) * 1000;
  store.updateCredentials({
    spotifyClientId: clientId,
    spotifyAccessToken: payload.access_token,
    spotifyRefreshToken: payload.refresh_token || '',
    spotifyExpiresAt: expiresAt,
  });

  return payload.access_token;
}

export async function refreshSpotifyToken() {
  const { spotifyClientId, spotifyRefreshToken } = store.getState().credentials;
  if (!spotifyClientId || !spotifyRefreshToken) {
    return null;
  }

  const body = new URLSearchParams({
    client_id: spotifyClientId,
    grant_type: 'refresh_token',
    refresh_token: spotifyRefreshToken,
  });

  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    store.clearSpotifyAuth();
    return null;
  }

  const payload = await response.json();
  if (!payload.access_token) {
    store.clearSpotifyAuth();
    return null;
  }

  store.updateCredentials({
    spotifyAccessToken: payload.access_token,
    spotifyRefreshToken: payload.refresh_token || spotifyRefreshToken,
    spotifyExpiresAt: Date.now() + (Number(payload.expires_in) || 3600) * 1000,
  });

  return payload.access_token;
}

export async function getValidSpotifyToken() {
  const { spotifyAccessToken, spotifyExpiresAt, spotifyRefreshToken } = store.getState().credentials;
  if (!spotifyAccessToken) return null;

  if (Date.now() < (spotifyExpiresAt || 0) - 60_000) {
    return spotifyAccessToken;
  }

  if (spotifyRefreshToken) {
    return await refreshSpotifyToken();
  }

  return spotifyAccessToken;
}

export function isSpotifyConnected() {
  const { spotifyAccessToken } = store.getState().credentials;
  return Boolean(spotifyAccessToken);
}

export function logoutSpotify() {
  store.clearSpotifyAuth();
}
