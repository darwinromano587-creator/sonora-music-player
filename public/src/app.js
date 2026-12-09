import { store } from './storage/stateStore.js';
import { audioGraph } from './player/audioGraph.js';
import { engine } from './player/engine.js';
import { handleSpotifyCallback, isSpotifyConnected } from './services/spotifyAuth.js';
import { getCurrentUserProfile } from './services/spotifyApi.js';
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
  const ytKeySet = Boolean(store.getState().credentials.youtubeApiKey);

  if (spDot) {
    spDot.classList.toggle('is-spotify-on', spConnected);
    spDot.title = spConnected ? 'Spotify conectado' : 'Spotify desconectado';
  }
  if (ytDot) {
    ytDot.classList.toggle('is-youtube-on', true);
    ytDot.title = ytKeySet ? 'YouTube conectado (API + Enlaces)' : 'YouTube activo por enlaces';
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

  // Handle Spotify OAuth 2.0 PKCE Callback if returning from accounts.spotify.com
  try {
    const token = await handleSpotifyCallback();
    if (token) {
      await getCurrentUserProfile().catch(() => null);
      showToast('Spotify conectado correctamente con PKCE.', 'success');
    }
  } catch (err) {
    showToast(err.message || 'Error completando acceso a Spotify.', 'error');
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

  document.getElementById('btn-connect-services')?.addEventListener('click', openConnectServicesModal);
  document.getElementById('btn-topbar-connect')?.addEventListener('click', openConnectServicesModal);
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
          onClick: openConnectServicesModal,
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
