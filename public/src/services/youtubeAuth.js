import { store } from '../storage/stateStore.js';

const YOUTUBE_OAUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const SESSION_YT_STATE_KEY = 'sonora_yt_state';

export function getYouTubeRedirectUri() {
  return `${window.location.origin}/callback`;
}

function generateRandomState(length = 32) {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => charset[b % charset.length]).join('');
}

export function startYouTubeLogin(clientIdInput) {
  const clientId = (clientIdInput || store.getState().credentials.youtubeClientId || '').trim();
  if (!clientId) {
    throw new Error('Ingresa tu Google OAuth Client ID (para YouTube) antes de conectar.');
  }

  store.updateCredentials({ youtubeClientId: clientId });

  const state = generateRandomState(32);
  sessionStorage.setItem(SESSION_YT_STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getYouTubeRedirectUri(),
    response_type: 'token',
    scope: YOUTUBE_SCOPE,
    state,
    include_granted_scopes: 'true',
    prompt: 'select_account',
  });

  window.location.assign(`${YOUTUBE_OAUTH_URL}?${params.toString()}`);
}

export function handleYouTubeCallback() {
  const hash = window.location.hash || '';
  if (!hash || hash.length < 2) {
    return null;
  }

  const expectedState = sessionStorage.getItem(SESSION_YT_STATE_KEY);
  const params = new URLSearchParams(hash.slice(1));
  const accessToken = params.get('access_token');
  const returnedState = params.get('state');
  const error = params.get('error');

  if (!expectedState && !accessToken && !error) {
    return null;
  }

  const cleanUrl = () => {
    window.history.replaceState({}, document.title, '/');
  };

  sessionStorage.removeItem(SESSION_YT_STATE_KEY);

  if (error) {
    cleanUrl();
    throw new Error(`Google/YouTube canceló la autorización: ${error}`);
  }

  if (!accessToken || !expectedState || returnedState !== expectedState) {
    cleanUrl();
    throw new Error('La verificación de seguridad (state) de Google/YouTube no coincidió.');
  }

  const expiresInSec = Number(params.get('expires_in')) || 3600;
  const expiresAt = Date.now() + expiresInSec * 1000;

  store.updateCredentials({
    youtubeAccessToken: accessToken,
    youtubeExpiresAt: expiresAt,
  });

  cleanUrl();
  return accessToken;
}

export function getValidYouTubeToken() {
  const { youtubeAccessToken, youtubeExpiresAt } = store.getState().credentials;
  if (!youtubeAccessToken) return null;

  if (Date.now() < (youtubeExpiresAt || 0) - 60_000) {
    return youtubeAccessToken;
  }

  store.clearYouTubeAuth();
  return null;
}

export function isYouTubeConnected() {
  return Boolean(getValidYouTubeToken());
}

export function logoutYouTube() {
  store.clearYouTubeAuth();
}
