import { store } from './storage/stateStore.js';
import { audioGraph } from './player/audioGraph.js';
import { engine } from './player/engine.js';
import { handleSpotifyCallback, isSpotifyConnected, startSpotifyLogin } from './services/spotifyAuth.js';
import {
  getCurrentUserProfile,
  getLikedTracks,
  getPlaylistTracks,
  getUserPlaylists,
} from './services/spotifyApi.js';
import { handleYouTubeCallback, isYouTubeConnected, startYouTubeLogin } from './services/youtubeAuth.js';
import {
  getYouTubeChannelProfile,
  getYouTubeLikedVideos,
  getYouTubeUserPlaylists,
  importYouTubePlaylist,
} from './services/youtubeApi.js';
import { escapeHtml, icon } from './ui/icons.js';
import { showToast } from './ui/toast.js';
import { closeModal, openConnectServicesModal, openPlaylistModal } from './ui/modals.js';
import { rightPanel } from './ui/rightPanel.js';
import { initPlayerBar } from './ui/playerBar.js';
import { views } from './ui/views.js';

function applyTheme(theme) {
  const safe = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', safe);
  for (const id of ['btn-theme-toggle', 'btn-mobile-theme-toggle']) {
    const btn = document.getElementById(id);
    if (btn) {
      btn.innerHTML = icon(safe === 'dark' ? 'sun' : 'moon');
      btn.setAttribute('aria-label', safe === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
      btn.title = safe === 'dark' ? 'Tema claro' : 'Tema oscuro';
    }
  }
}

function renderSidebarPlaylists() {
  const list = document.getElementById('sidebar-playlist-list');
  if (!list) return;
  const playlists = store.getState().playlists;
  list.innerHTML = playlists
    .map(
      (pl) => `
      <li>
        <button
          type="button"
          class="nav-item ${views.route.name === 'playlist' && views.route.playlistId === pl.id ? 'is-active' : ''}"
          data-nav="playlist"
          data-playlist-id="${escapeHtml(pl.id)}"
        >
          ${icon('music')}
          <span class="nav-item-label">${escapeHtml(pl.name)}</span>
          <span class="nav-item-count">${pl.trackIds.length}</span>
        </button>
      </li>
    `
    )
    .join('');
}

function renderServiceDots() {
  const spDot = document.getElementById('dot-spotify-status');
  const ytDot = document.getElementById('dot-youtube-status');
  const spConnected = isSpotifyConnected();
  const ytConnected = isYouTubeConnected();

  if (spDot) {
    spDot.classList.toggle('is-spotify-on', spConnected);
    spDot.title = spConnected ? 'Spotify conectado' : 'Spotify sin conectar';
  }
  if (ytDot) {
    ytDot.classList.toggle('is-youtube-on', ytConnected);
    ytDot.title = ytConnected ? 'YouTube conectado' : 'YouTube sin conectar';
  }
}

export async function connectSpotifySmart() {
  const { spotifyClientId } = store.getState().credentials;
  if (!isSpotifyConnected() && (spotifyClientId || '').trim()) {
    try {
      await startSpotifyLogin(spotifyClientId);
      return;
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
  openConnectServicesModal('spotify');
}

export function connectYouTubeSmart() {
  const { youtubeClientId } = store.getState().credentials;
  if (!isYouTubeConnected() && (youtubeClientId || '').trim()) {
    try {
      startYouTubeLogin(youtubeClientId);
      return;
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
  openConnectServicesModal('youtube');
}

async function loadRuntimeConfig() {
  try {
    const resp = await fetch('/api/config', { cache: 'no-store' });
    if (!resp.ok) return;
    const cfg = await resp.json();
    const cur = store.getState().credentials;
    const patch = {};
    if (cfg.spotifyClientId && !cur.spotifyClientId) {
      patch.spotifyClientId = cfg.spotifyClientId;
    }
    if (cfg.youtubeClientId && !cur.youtubeClientId) {
      patch.youtubeClientId = cfg.youtubeClientId;
    }
    if (cfg.youtubeApiKey && !cur.youtubeApiKey) {
      patch.youtubeApiKey = cfg.youtubeApiKey;
    }
    if (Object.keys(patch).length > 0) {
      store.updateCredentials(patch);
    }
  } catch {
    // Optional config endpoint unavailable offline
  }
}

async function autoSyncSpotifyLibrary() {
  try {
    await getCurrentUserProfile();
    showToast('Spotify conectado. Importando tus canciones y playlists automáticamente...', 'info');
    let importedCount = 0;

    const liked = await getLikedTracks(25).catch(() => []);
    if (liked.length) {
      store.addTracks(liked);
      importedCount += liked.length;
    }

    const pls = await getUserPlaylists(3).catch(() => []);
    const existingNames = new Set(store.getState().playlists.map((p) => p.name));
    for (const pl of pls) {
      const tracks = await getPlaylistTracks(pl.id, 20).catch(() => []);
      if (tracks.length) {
        store.addTracks(tracks);
        const plName = `Spotify: ${pl.name}`;
        if (!existingNames.has(plName)) {
          store.createPlaylist(plName, pl.description, tracks.map((t) => t.id));
          existingNames.add(plName);
        }
        importedCount += tracks.length;
      }
    }

    showToast(
      importedCount > 0
        ? `Spotify sincronizado: ${importedCount} canciones agregadas a tu biblioteca.`
        : 'Spotify conectado correctamente con PKCE.',
      'success'
    );
  } catch (err) {
    showToast(err?.message || 'Spotify devolvió un error al validar tu cuenta.', 'error');
  }
}

async function autoSyncYouTubeLibrary() {
  try {
    await getYouTubeChannelProfile().catch(() => null);
    showToast('YouTube conectado. Importando tus playlists y videos marcados con Me gusta...', 'info');
    let importedCount = 0;

    const liked = await getYouTubeLikedVideos(25).catch(() => []);
    if (liked.length) {
      store.addTracks(liked);
      importedCount += liked.length;
    }

    const pls = await getYouTubeUserPlaylists(5).catch(() => []);
    const existingNames = new Set(store.getState().playlists.map((p) => p.name));
    for (const pl of pls.slice(0, 3)) {
      const tracks = await importYouTubePlaylist(pl.id, '', 25).catch(() => []);
      if (tracks.length) {
        store.addTracks(tracks);
        const plName = `YouTube: ${pl.name}`;
        if (!existingNames.has(plName)) {
          store.createPlaylist(plName, pl.description, tracks.map((t) => t.id));
          existingNames.add(plName);
        }
        importedCount += tracks.length;
      }
    }

    showToast(
      importedCount > 0
        ? `YouTube sincronizado: ${importedCount} pistas agregadas a tu biblioteca.`
        : 'YouTube conectado correctamente.',
      'success'
    );
  } catch {
    showToast('YouTube conectado correctamente.', 'success');
  }
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) {
      return;
    }

    if (e.key === 'Escape') {
      closeModal();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      engine.togglePlay();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      engine.seek(engine.currentTime + 5);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      engine.seek(engine.currentTime - 5);
    } else if (e.shiftKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      engine.next();
    } else if (e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      engine.prev();
    } else if (e.key.toLowerCase() === 'm') {
      engine.toggleMute();
    } else if (e.key.toLowerCase() === 'q') {
      rightPanel.toggleOpen();
    }
  });
}

function setupPwaInstall() {
  let deferredPrompt = null;
  const desktopBtn = document.getElementById('btn-install-pwa');
  const mobileBtn = document.getElementById('btn-mobile-install-pwa');

  const setButtonsVisible = (visible) => {
    if (desktopBtn) desktopBtn.hidden = !visible;
    if (mobileBtn) mobileBtn.hidden = !visible;
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    setButtonsVisible(true);
  });

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null;
    setButtonsVisible(false);
    if (choice?.outcome === 'accepted') {
      showToast('Sonora se está instalando como aplicación en tu equipo.', 'success');
    }
  };

  desktopBtn?.addEventListener('click', handleInstallClick);
  mobileBtn?.addEventListener('click', handleInstallClick);

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setButtonsVisible(false);
    showToast('Sonora instalada correctamente en tu dispositivo.', 'success');
  });
}

async function bootstrap() {
  const initialState = store.getState();
  applyTheme(initialState.theme);
  audioGraph.setEqEnabled(initialState.eq.enabled);
  audioGraph.setEqBands(initialState.eq.gains);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('No se pudo registrar el Service Worker:', err);
    });
  }

  document.addEventListener(
    'error',
    (e) => {
      const target = e.target;
      if (target && target.tagName === 'IMG' && !target.dataset.fallbackApplied) {
        target.dataset.fallbackApplied = '1';
        target.src = '/covers/cover_analog_pulse.png';
      }
    },
    true
  );

  await loadRuntimeConfig();

  // Handle Spotify OAuth 2.0 PKCE Callback
  try {
    const spToken = await handleSpotifyCallback();
    if (spToken) {
      autoSyncSpotifyLibrary();
    }
  } catch (err) {
    showToast(err.message || 'Error completando acceso a Spotify.', 'error');
  }

  // Handle Google/YouTube OAuth 2.0 Callback
  try {
    const ytToken = handleYouTubeCallback();
    if (ytToken) {
      autoSyncYouTubeLibrary();
    }
  } catch (err) {
    showToast(err.message || 'Error completando acceso a YouTube.', 'error');
  }

  rightPanel.init();
  initPlayerBar();
  views.init();
  renderSidebarPlaylists();
  renderServiceDots();
  setupKeyboardShortcuts();
  setupPwaInstall();

  // Global navigation handler (sidebar + mobile nav)
  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-nav]');
    if (!navBtn) return;
    const nav = navBtn.getAttribute('data-nav');
    const plId = navBtn.getAttribute('data-playlist-id') || null;
    views.navigate(nav, plId);
    renderSidebarPlaylists();
  });

  const toggleTheme = () => {
    const next = store.getState().theme === 'dark' ? 'light' : 'dark';
    store.setTheme(next);
    applyTheme(next);
  };
  document.getElementById('btn-theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('btn-mobile-theme-toggle')?.addEventListener('click', toggleTheme);

  document.getElementById('btn-connect-services')?.addEventListener('click', () => openConnectServicesModal());
  document.getElementById('btn-topbar-connect')?.addEventListener('click', () => openConnectServicesModal());
  document.getElementById('btn-quick-spotify')?.addEventListener('click', connectSpotifySmart);
  document.getElementById('btn-quick-youtube')?.addEventListener('click', connectYouTubeSmart);

  document.getElementById('btn-mobile-panel-shortcut')?.addEventListener('click', () => {
    rightPanel.toggleOpen();
  });
  document.getElementById('btn-create-playlist')?.addEventListener('click', () => {
    openPlaylistModal(null, (pl) => {
      views.navigate('playlist', pl.id);
      renderSidebarPlaylists();
    });
  });

  // Topbar Quick Search
  document.getElementById('topbar-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('topbar-search-input');
    views.setSearchFromTopbar(input?.value || '');
    renderSidebarPlaylists();
  });

  // Backdrop click closes modal
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') {
      closeModal();
    }
  });

  store.subscribe((_, reason) => {
    if (reason === 'playlists') renderSidebarPlaylists();
    if (reason === 'credentials') renderServiceDots();
    if (reason === 'theme') applyTheme(store.getState().theme);
  });

  engine.subscribe((_, eventType, detail) => {
    if (eventType === 'error' && detail?.message) {
      if (detail.source === 'spotify' && !isSpotifyConnected()) {
        showToast(detail.message, 'error', {
          label: 'Conectar',
          onClick: () => openConnectServicesModal('spotify'),
        });
      } else {
        showToast(detail.message, 'error');
      }
    } else if (eventType === 'sleepExpired') {
      showToast('Temporizador de apagado completado. Reproducción pausada.', 'info');
    } else if (eventType === 'embedHint') {
      showToast('Usa el botón ▶ dentro del reproductor oficial de Spotify en el panel derecho.', 'info');
    }
  });
}

bootstrap();
