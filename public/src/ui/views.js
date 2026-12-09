import { store } from '../storage/stateStore.js';
import { listAudioFiles } from '../storage/localDb.js';
import { CURATED_RADIO_STATIONS } from '../data/freeRadioStations.js';
import { engine } from '../player/engine.js';
import { importFromUrl, importLocalFiles } from '../services/mediaImport.js';
import { isSpotifyConnected, startSpotifyLogin } from '../services/spotifyAuth.js';
import { searchSpotifyTracks } from '../services/spotifyApi.js';
import { isYouTubeConnected, startYouTubeLogin } from '../services/youtubeAuth.js';
import { searchYouTube } from '../services/youtubeApi.js';
import { getAudiusTrending, searchAudiusTracks } from '../services/audiusApi.js';
import { getRadioStationsByTag, searchRadioStations } from '../services/radioApi.js';
import { escapeHtml, formatTime, icon, renderSourceBadge } from './icons.js';
import { showToast } from './toast.js';
import {
  openAddToPlaylistModal,
  openConnectServicesModal,
  openPickTracksForPlaylistModal,
  openPlaylistModal,
} from './modals.js';

const AUDIUS_GENRES = [
  { id: 'all', label: 'Tendencias' },
  { id: 'Latin', label: 'Latino' },
  { id: 'Pop', label: 'Pop' },
  { id: 'Electronic', label: 'Electrónica' },
  { id: 'Hip-Hop/Rap', label: 'Hip-Hop' },
  { id: 'Lo-Fi', label: 'Lo-Fi' },
  { id: 'Rock', label: 'Rock' },
  { id: 'Jazz', label: 'Jazz' },
  { id: 'Ambient', label: 'Ambient' },
];

const HOME_GENRES = AUDIUS_GENRES.filter((g) => g.id !== 'all');

const RADIO_TAGS = [
  { id: 'curated', label: 'Sin Comerciales (Curadas)' },
  { id: 'lofi', label: 'Lo-Fi' },
  { id: 'jazz', label: 'Jazz' },
  { id: 'ambient', label: 'Ambient' },
  { id: 'classical', label: 'Clásica' },
  { id: 'electronic', label: 'Electrónica' },
  { id: 'rock', label: 'Rock' },
  { id: 'latin', label: 'Latina' },
];

class ViewsController {
  constructor() {
    this.route = { name: 'home', playlistId: null };
    this.homeSourceFilter = 'all';
    this.librarySourceFilter = 'all';
    this.libraryFavOnly = false;
    this.librarySort = 'recent';
    this.libraryQuery = '';
    this.searchQuery = '';
    this.searchSource = 'all';
    this.searchResults = [];
    this.searchBusy = false;
    this.searchError = '';

    // Auto-loaded Home Repertoire
    this.homeTrending = [];
    this.homeTrendingBusy = false;
    this.homeTrendingLoaded = false;
    this.homeTrendingError = '';

    this.homeGenre = 'Latin';
    this.homeGenreTracks = [];
    this.homeGenreBusy = false;
    this.homeGenreLoaded = false;
    this.homeGenreError = '';

    // Free Discovery Tab
    this.freeTab = 'audius'; // 'audius' | 'radio'
    this.audiusGenre = 'all';
    this.audiusQuery = '';
    this.audiusTracks = [];
    this.audiusBusy = false;
    this.audiusLoaded = false;
    this.audiusError = '';

    this.radioTag = 'curated';
    this.radioQuery = '';
    this.radioStations = [...CURATED_RADIO_STATIONS];
    this.radioBusy = false;
    this.radioError = '';
  }

  init() {
    this.container = document.getElementById('main-view');
    this.headingEl = document.getElementById('view-heading');

    engine.subscribe((_, eventType) => {
      if (['state', 'trackChange'].includes(eventType)) {
        this._syncPlayingRowHighlight();
      }
    });

    store.subscribe((_, reason) => {
      if (['tracks', 'playlists', 'favorites'].includes(reason)) {
        this.render();
      }
    });

    this.render();
  }

  navigate(name, playlistId = null) {
    this.route = { name, playlistId };
    this.render();
  }

  setSearchFromTopbar(q) {
    this.searchQuery = q;
    if (this.route.name !== 'search') {
      this.route = { name: 'search', playlistId: null };
    }
    this.render();
    this._executeUnifiedSearch();
  }

  _syncPlayingRowHighlight() {
    if (!this.container) return;
    const currentId = engine.currentTrack?.id;
    this.container.querySelectorAll('[data-track-id]').forEach((row) => {
      const id = row.getAttribute('data-track-id');
      row.classList.toggle('is-current', id === currentId);
    });
    this.container.querySelectorAll('[data-card-track-id]').forEach((card) => {
      const id = card.getAttribute('data-card-track-id');
      card.classList.toggle('is-playing', id === currentId && engine.isPlaying);
    });
  }

  _updateNavigationUi() {
    const map = {
      home: 'Inicio',
      free: 'Descubrir Gratis',
      search: 'Buscar y Agregar',
      library: 'Tu Biblioteca',
      upload: 'Subir Música Local',
      playlist: 'Playlist',
    };

    if (this.headingEl) {
      if (this.route.name === 'playlist') {
        const pl = store.getState().playlists.find((p) => p.id === this.route.playlistId);
        this.headingEl.textContent = pl ? pl.name : 'Playlist';
      } else {
        this.headingEl.textContent = map[this.route.name] || 'Sonora';
      }
    }

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      const navTarget = btn.getAttribute('data-nav');
      const plTarget = btn.getAttribute('data-playlist-id') || null;
      const isActive =
        navTarget === this.route.name &&
        (navTarget !== 'playlist' || plTarget === this.route.playlistId);
      btn.classList.toggle('is-active', isActive);
    });
  }

  render() {
    if (!this.container) return;
    this._updateNavigationUi();

    switch (this.route.name) {
      case 'free':
        this._renderFree();
        break;
      case 'search':
        this._renderSearch();
        break;
      case 'library':
        this._renderLibrary();
        break;
      case 'upload':
        this._renderUpload();
        break;
      case 'playlist':
        this._renderPlaylist(this.route.playlistId);
        break;
      case 'home':
      default:
        this._renderHome();
        break;
    }
  }

  _renderSkeletonCards(count = 6) {
    return Array.from({ length: count })
      .map(
        () => `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton-art"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line skeleton-line--short"></div>
        </div>
      `
      )
      .join('');
  }

  _renderAlbumCards(tracks, shelfName) {
    return tracks
      .map((t, idx) => {
        const isPlayingThis = engine.currentTrack?.id === t.id && engine.isPlaying;
        return `
          <article class="album-card ${isPlayingThis ? 'is-playing' : ''}" data-shelf="${escapeHtml(shelfName)}" data-shelf-idx="${idx}" data-card-track-id="${escapeHtml(t.id)}">
            <div class="album-cover-wrap">
              <img class="album-cover" src="${escapeHtml(t.cover || '/covers/cover_amber_vinyl.png')}" alt="${escapeHtml(t.title)}" loading="lazy" />
              <button type="button" class="album-play-fab" aria-label="Reproducir ${escapeHtml(t.title)}">
                ${icon(isPlayingThis ? 'pause' : 'play')}
              </button>
            </div>
            <div>
              <h3 class="album-card-title">${escapeHtml(t.title)}</h3>
              <p class="album-card-sub">${escapeHtml(t.artist)}</p>
            </div>
          </article>
        `;
      })
      .join('');
  }

  _bindShelfCards(shelfName, tracks) {
    this.container.querySelectorAll(`[data-shelf="${shelfName}"]`).forEach((card) => {
      card.addEventListener('click', () => {
        const idx = Number(card.getAttribute('data-shelf-idx'));
        const clicked = tracks[idx];
        if (!clicked) return;
        if (!store.getTrackById(clicked.id)) {
          store.addTracks([clicked]);
        }
        if (engine.currentTrack?.id === clicked.id) {
          engine.togglePlay();
        } else {
          engine.setQueueAndPlay(tracks, idx);
        }
      });
    });
  }

  _renderTrackTable(tracks, options = {}) {
    const {
      emptyMessage = 'No hay pistas en esta lista todavía.',
      playlistId = null,
      allowDelete = false,
      tableId = 'main',
    } = options;

    if (!tracks.length) {
      return `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
    }

    const favorites = new Set(store.getState().favorites);
    const currentId = engine.currentTrack?.id;

    const rows = tracks
      .map((t, idx) => {
        const isCurrent = t.id === currentId;
        const isFav = favorites.has(t.id);
        const canDelete = allowDelete && t.source !== 'studio';
        const durLabel = t.isLive ? 'EN VIVO' : t.duration ? formatTime(t.duration) : '—';

        return `
          <div class="track-row ${isCurrent ? 'is-current' : ''}" data-track-id="${escapeHtml(t.id)}" data-track-index="${idx}" role="button" tabindex="0" aria-label="Reproducir ${escapeHtml(t.title)}">
            <div class="track-index-cell">
              <span class="track-index-num">${idx + 1}</span>
              <span class="track-index-play">${icon('play')}</span>
            </div>
            <div class="track-main">
              <img class="track-thumb" src="${escapeHtml(t.cover || '/covers/cover_amber_vinyl.png')}" alt="" loading="lazy" />
              <div class="track-meta">
                <div class="track-name">${escapeHtml(t.title)}</div>
                <div class="track-artist">${escapeHtml(t.artist)}</div>
              </div>
            </div>
            <div class="track-album track-col-album">${escapeHtml(t.album || '—')}</div>
            <div class="track-col-source">${renderSourceBadge(t.source)}</div>
            <div class="track-duration track-col-duration">${durLabel}</div>
            <div class="track-actions">
              <button type="button" class="icon-btn ${isFav ? 'is-active' : ''}" data-action="fav" data-id="${escapeHtml(t.id)}" aria-label="Favorito" title="Favorito">
                ${icon(isFav ? 'heartFilled' : 'heart')}
              </button>
              <button type="button" class="icon-btn" data-action="queue" data-id="${escapeHtml(t.id)}" aria-label="Agregar a cola" title="Agregar a la cola">
                ${icon('queue')}
              </button>
              <button type="button" class="icon-btn" data-action="playlist" data-id="${escapeHtml(t.id)}" aria-label="Agregar a playlist" title="Agregar a playlist">
                ${icon('plus')}
              </button>
              ${
                playlistId
                  ? `<button type="button" class="icon-btn" data-action="remove-from-pl" data-id="${escapeHtml(t.id)}" data-pl="${escapeHtml(playlistId)}" aria-label="Quitar de playlist" title="Quitar de playlist">${icon('x')}</button>`
                  : ''
              }
              ${
                canDelete
                  ? `<button type="button" class="icon-btn" data-action="delete-track" data-id="${escapeHtml(t.id)}" aria-label="Eliminar pista" title="Eliminar">${icon('trash')}</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="track-table" data-track-table="${escapeHtml(tableId)}">
        <div class="track-table-head">
          <div style="text-align:center;">#</div>
          <div>Título / Artista</div>
          <div class="track-col-album">Álbum</div>
          <div class="track-col-source">Fuente</div>
          <div class="track-col-duration" style="text-align:right;">Duración</div>
          <div style="text-align:right;">Acciones</div>
        </div>
        ${rows}
      </div>
    `;
  }

  _bindTrackTableEvents(tracks, tableId = 'main') {
    const table = this.container.querySelector(`[data-track-table="${tableId}"]`);
    if (!table) return;

    const trackMap = new Map(tracks.map((t) => [t.id, t]));
    const ensureStored = (track) => {
      if (track && !store.getTrackById(track.id)) {
        store.addTracks([track]);
      }
    };

    table.addEventListener('click', async (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        e.stopPropagation();
        const action = actionBtn.getAttribute('data-action');
        const id = actionBtn.getAttribute('data-id');
        const track = trackMap.get(id) || store.getTrackById(id);
        if (!track) return;

        if (action === 'fav') {
          ensureStored(track);
          const added = store.toggleFavorite(id);
          showToast(added ? 'Agregado a Favoritos.' : 'Quitado de Favoritos.', 'info');
        } else if (action === 'queue') {
          ensureStored(track);
          engine.addToQueue(track);
          showToast(`"${track.title}" añadida a la cola.`, 'success');
        } else if (action === 'playlist') {
          ensureStored(track);
          openAddToPlaylistModal(id);
        } else if (action === 'remove-from-pl') {
          const plId = actionBtn.getAttribute('data-pl');
          store.removeTrackFromPlaylist(plId, id);
          showToast('Quitada de la playlist.', 'info');
        } else if (action === 'delete-track') {
          await store.removeTrack(id);
          showToast('Pista eliminada de tu biblioteca.', 'info');
        }
        return;
      }

      const row = e.target.closest('[data-track-id]');
      if (!row) return;
      const idx = Number(row.getAttribute('data-track-index'));
      const clicked = tracks[idx];
      if (clicked) ensureStored(clicked);
      engine.setQueueAndPlay(tracks, idx);
    });

    table.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('button')) return;
      const row = e.target.closest('[data-track-id]');
      if (!row) return;
      e.preventDefault();
      const idx = Number(row.getAttribute('data-track-index'));
      const clicked = tracks[idx];
      if (clicked) ensureStored(clicked);
      engine.setQueueAndPlay(tracks, idx);
    });
  }

  async _loadHomeRepertoire() {
    this.homeTrendingBusy = !this.homeTrendingLoaded;
    this.homeGenreBusy = !this.homeGenreLoaded;
    this.homeTrendingLoaded = true;
    this.homeGenreLoaded = true;
    this.homeTrendingError = '';
    this.homeGenreError = '';
    if (this.route.name === 'home') this.render();

    const trendingPromise = getAudiusTrending('all', 12)
      .then((list) => {
        this.homeTrending = list;
      })
      .catch((err) => {
        this.homeTrendingError = err.message || 'No se pudieron cargar las tendencias.';
      })
      .finally(() => {
        this.homeTrendingBusy = false;
      });

    const genrePromise = getAudiusTrending(this.homeGenre, 10)
      .then((list) => {
        this.homeGenreTracks = list;
      })
      .catch((err) => {
        this.homeGenreError = err.message || 'No se pudo cargar este género.';
      })
      .finally(() => {
        this.homeGenreBusy = false;
      });

    await Promise.all([trendingPromise, genrePromise]);
    if (this.route.name === 'home') this.render();
  }

  async _loadHomeGenre(genreId) {
    this.homeGenre = genreId;
    this.homeGenreBusy = true;
    this.homeGenreLoaded = true;
    this.homeGenreError = '';
    if (this.route.name === 'home') this.render();

    try {
      this.homeGenreTracks = await getAudiusTrending(genreId, 10);
    } catch (err) {
      this.homeGenreTracks = [];
      this.homeGenreError = err.message || 'No se pudo cargar este género.';
    } finally {
      this.homeGenreBusy = false;
      if (this.route.name === 'home') this.render();
    }
  }

  _renderHome() {
    if (!this.homeTrendingLoaded && !this.homeTrendingBusy) {
      this._loadHomeRepertoire();
    }

    const state = store.getState();
    const studioTracks = state.tracks.filter((t) => t.source === 'studio');
    const filteredTracks =
      this.homeSourceFilter === 'all'
        ? state.tracks
        : state.tracks.filter((t) => t.source === this.homeSourceFilter);

    // Recent history tracks
    const trackMap = new Map(state.tracks.map((t) => [t.id, t]));
    const recentTracks = state.history
      .map((id) => trackMap.get(id))
      .filter(Boolean)
      .slice(0, 6);

    const heroCover = this.homeTrending[0]?.cover || '/covers/cover_amber_vinyl.png';
    const heroPlayTarget = this.homeTrending.length ? this.homeTrending : studioTracks;

    const trendingBody = this.homeTrendingBusy
      ? `<div class="card-grid-compact">${this._renderSkeletonCards(6)}</div>`
      : this.homeTrendingError
      ? `<div class="notice-banner"><div>${escapeHtml(this.homeTrendingError)}</div><button type="button" class="btn btn-sm btn-primary" id="btn-home-retry-trending">Reintentar</button></div>`
      : this.homeTrending.length
      ? `<div class="card-grid-compact">${this._renderAlbumCards(this.homeTrending, 'home-trending')}</div>`
      : `<div class="empty-state">No hay pistas de tendencias disponibles en este momento.</div>`;

    const homeGenreChips = HOME_GENRES.map(
      (g) =>
        `<button type="button" class="chip ${this.homeGenre === g.id ? 'is-active' : ''}" data-home-genre="${escapeHtml(g.id)}">${escapeHtml(g.label)}</button>`
    ).join('');

    const homeGenreBody = this.homeGenreBusy
      ? '<div class="empty-state" style="margin-bottom:26px;">Cargando repertorio del género...</div>'
      : this.homeGenreError
      ? `<div class="notice-banner"><div>${escapeHtml(this.homeGenreError)}</div><button type="button" class="btn btn-sm btn-primary" id="btn-home-retry-genre">Reintentar</button></div>`
      : `<div style="margin-bottom:28px;">${this._renderTrackTable(this.homeGenreTracks, {
          emptyMessage: 'No hay pistas disponibles para este género.',
          tableId: 'home-genre',
        })}</div>`;

    const sourceTabs = [
      { id: 'all', label: 'Todos' },
      { id: 'studio', label: 'Estudio' },
      { id: 'audius', label: 'Audius' },
      { id: 'radio', label: 'Radio' },
      { id: 'local', label: 'Local' },
      { id: 'youtube', label: 'YouTube' },
      { id: 'spotify', label: 'Spotify' },
    ]
      .map(
        (s) =>
          `<button type="button" class="chip ${this.homeSourceFilter === s.id ? 'is-active' : ''}" data-home-filter="${s.id}">${s.label}</button>`
      )
      .join('');

    this.container.innerHTML = `
      <section class="hero-banner" aria-label="Destacado de Sonora">
        <img class="hero-art" src="${escapeHtml(heroCover)}" alt="Repertorio Sonora" />
        <div class="hero-content">
          <span class="hero-kicker">Música Lista Para Escuchar · Cero Publicidad Propia</span>
          <h2 class="hero-title">Reproduce tendencias, géneros, radios y tus plataformas al instante</h2>
          <p class="hero-subtitle">
            Tu catálogo musical ya está cargado y listo: canciones completas sin anuncios de Audius, radios en vivo, sesiones de estudio, archivos locales y conexión directa con Spotify y YouTube.
          </p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" id="btn-hero-play">${icon('play')} ${this.homeTrending.length ? 'Reproducir Tendencias' : 'Reproducir Sesión'}</button>
            <button type="button" class="btn" id="btn-hero-spotify">Conectar Spotify</button>
            <button type="button" class="btn" id="btn-hero-youtube">Conectar YouTube</button>
            <button type="button" class="btn btn-ghost" id="btn-hero-upload">${icon('upload')} Subir Música</button>
          </div>
        </div>
      </section>

      ${
        recentTracks.length
          ? `<div class="section-header">
               <h2 class="section-title">Escuchado Recientemente</h2>
               <span class="section-meta">${recentTracks.length} pistas</span>
             </div>
             <div class="card-grid-compact">${this._renderAlbumCards(recentTracks, 'home-recent')}</div>`
          : ''
      }

      <div class="section-header">
        <h2 class="section-title">Tendencias Ahora — Listo para Escuchar</h2>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-home-more-free">Ver más en Descubrir Gratis →</button>
      </div>
      ${trendingBody}

      <div class="section-header">
        <h2 class="section-title">Repertorio por Género</h2>
        <div class="chip-row">${homeGenreChips}</div>
      </div>
      ${homeGenreBody}

      <div class="section-header">
        <h2 class="section-title">Radios Sin Anuncios — En Vivo</h2>
        <span class="section-meta">8 emisoras sin cortes comerciales</span>
      </div>
      <div class="card-grid-compact">${this._renderAlbumCards(CURATED_RADIO_STATIONS, 'home-radios')}</div>

      <div class="section-header">
        <h2 class="section-title">Sesiones de Estudio</h2>
        <span class="section-meta">6 instrumentales Web Audio ecualizables</span>
      </div>
      <div class="card-grid-compact">${this._renderAlbumCards(studioTracks, 'home-studio')}</div>

      <div class="section-header">
        <h2 class="section-title">Tu Biblioteca Unificada</h2>
        <div class="chip-row">${sourceTabs}</div>
      </div>
      <div style="margin-bottom:22px;">
        ${this._renderTrackTable(filteredTracks, {
          emptyMessage: 'No hay pistas con este filtro. Agrega música desde Descubrir Gratis, Buscar o Subir Música Local.',
          tableId: 'home-library',
        })}
      </div>

      <div class="notice-banner" role="note">
        <div>
          <strong>Sin Premium requerido:</strong> Audius, Radios Libres, Estudio y archivos locales suenan 100% gratis y sin anuncios. YouTube reproduce gratis (con anuncios propios en cuentas gratuitas) y Spotify funciona sin Premium en modo oficial embebido o con SDK completo en Spotify Premium.
        </div>
      </div>
    `;

    this.container.querySelector('#btn-hero-play')?.addEventListener('click', () => {
      engine.setQueueAndPlay(heroPlayTarget, 0);
    });
    this.container.querySelector('#btn-hero-spotify')?.addEventListener('click', async () => {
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
    });
    this.container.querySelector('#btn-hero-youtube')?.addEventListener('click', () => {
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
    });
    this.container.querySelector('#btn-hero-upload')?.addEventListener('click', () => {
      this.navigate('upload');
    });
    this.container.querySelector('#btn-home-more-free')?.addEventListener('click', () => {
      this.navigate('free');
    });

    this.container.querySelector('#btn-home-retry-trending')?.addEventListener('click', () => {
      this.homeTrendingLoaded = false;
      this._loadHomeRepertoire();
    });
    this.container.querySelector('#btn-home-retry-genre')?.addEventListener('click', () => {
      this._loadHomeGenre(this.homeGenre);
    });

    this.container.querySelectorAll('[data-home-genre]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.getAttribute('data-home-genre');
        this._loadHomeGenre(g);
      });
    });

    this.container.querySelectorAll('[data-home-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.homeSourceFilter = btn.getAttribute('data-home-filter');
        this.render();
      });
    });

    if (recentTracks.length) this._bindShelfCards('home-recent', recentTracks);
    if (this.homeTrending.length) this._bindShelfCards('home-trending', this.homeTrending);
    this._bindShelfCards('home-radios', CURATED_RADIO_STATIONS);
    this._bindShelfCards('home-studio', studioTracks);
    if (this.homeGenreTracks.length) this._bindTrackTableEvents(this.homeGenreTracks, 'home-genre');
    this._bindTrackTableEvents(filteredTracks, 'home-library');
  }

  _renderFree() {
    if (this.freeTab === 'audius' && !this.audiusLoaded && !this.audiusBusy) {
      this._loadAudiusTrending();
    }

    const freeSubTabs = `
      <div class="chip-row" style="margin-bottom:16px;">
        <button type="button" class="chip ${this.freeTab === 'audius' ? 'is-active' : ''}" id="tab-free-audius" data-free-tab="audius">
          Audius (Canciones · 0 Anuncios)
        </button>
        <button type="button" class="chip ${this.freeTab === 'radio' ? 'is-active' : ''}" id="tab-free-radio" data-free-tab="radio">
          ${icon('radio')} Radios Sin Anuncios (En Vivo)
        </button>
      </div>
    `;

    if (this.freeTab === 'audius') {
      const genresHtml = AUDIUS_GENRES.map(
        (g) =>
          `<button type="button" class="chip ${this.audiusGenre === g.id ? 'is-active' : ''}" data-audius-genre="${escapeHtml(g.id)}">${escapeHtml(g.label)}</button>`
      ).join('');

      const bodyHtml = this.audiusBusy
        ? '<div class="empty-state">Cargando catálogo gratuito de Audius...</div>'
        : this.audiusError
        ? `<div class="notice-banner"><div>${escapeHtml(this.audiusError)}</div><button type="button" class="btn btn-sm btn-primary" id="btn-audius-retry">Reintentar</button></div>`
        : this._renderTrackTable(this.audiusTracks, {
            emptyMessage: 'No se encontraron pistas en Audius para esta búsqueda.',
            tableId: 'free-audius',
          });

      this.container.innerHTML = `
        ${freeSubTabs}
        <section class="panel-box">
          <div class="section-header" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title">Audius — Catálogo Abierto Sin Publicidad</h2>
              <p class="section-meta" style="margin:4px 0 0;">Canciones completas de artistas independientes, sin suscripción y sin cortes comerciales.</p>
            </div>
          </div>
          <form id="audius-search-form" class="inline-form" style="margin-bottom:14px;">
            <div class="input-wrap" style="flex:1 1 240px;">
              <span class="input-icon">${icon('search')}</span>
              <input id="audius-search-input" class="text-input text-input-with-icon" type="search" value="${escapeHtml(this.audiusQuery)}" placeholder="Buscar canciones o artistas en Audius..." />
            </div>
            <button type="submit" class="btn btn-primary" id="btn-audius-search">Buscar</button>
          </form>
          <div class="chip-row" style="margin-bottom:16px;">${genresHtml}</div>
          ${bodyHtml}
        </section>
      `;

      this.container.querySelectorAll('[data-free-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.freeTab = btn.getAttribute('data-free-tab');
          this.render();
        });
      });

      this.container.querySelector('#audius-search-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        this.audiusQuery = this.container.querySelector('#audius-search-input')?.value || '';
        if (this.audiusQuery.trim()) {
          this._runAudiusSearch(this.audiusQuery);
        } else {
          this._loadAudiusTrending();
        }
      });

      this.container.querySelectorAll('[data-audius-genre]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audiusGenre = btn.getAttribute('data-audius-genre');
          this.audiusQuery = '';
          this._loadAudiusTrending();
        });
      });

      this.container.querySelector('#btn-audius-retry')?.addEventListener('click', () => {
        this._loadAudiusTrending();
      });

      if (!this.audiusBusy && this.audiusTracks.length) {
        this._bindTrackTableEvents(this.audiusTracks, 'free-audius');
      }
      return;
    }

    const tagsHtml = RADIO_TAGS.map(
      (t) =>
        `<button type="button" class="chip ${this.radioTag === t.id ? 'is-active' : ''}" data-radio-tag="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`
    ).join('');

    const radioBodyHtml = this.radioBusy
      ? '<div class="empty-state">Buscando emisoras en Radio Browser...</div>'
      : this.radioError
      ? `<div class="notice-banner"><div>${escapeHtml(this.radioError)}</div><button type="button" class="btn btn-sm btn-primary" id="btn-radio-curated">Ver emisoras curadas</button></div>`
      : this._renderTrackTable(this.radioStations, {
          emptyMessage: 'No se encontraron emisoras HTTPS compatibles.',
          tableId: 'free-radio',
        });

    this.container.innerHTML = `
      ${freeSubTabs}
      <section class="panel-box">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title">Radios Musicales Sin Comerciales</h2>
            <p class="section-meta" style="margin:4px 0 0;">Emisoras sostenidas por oyentes (SomaFM, Radio Paradise) y directorio abierto de Radio Browser.</p>
          </div>
        </div>
        <form id="radio-search-form" class="inline-form" style="margin-bottom:14px;">
          <div class="input-wrap" style="flex:1 1 240px;">
            <span class="input-icon">${icon('radio')}</span>
            <input id="radio-search-input" class="text-input text-input-with-icon" type="search" value="${escapeHtml(this.radioQuery)}" placeholder="Buscar emisoras por nombre o estilo (ej. jazz, synthwave)..." />
          </div>
          <button type="submit" class="btn btn-primary" id="btn-radio-search">Buscar Radio</button>
        </form>
        <div class="chip-row" style="margin-bottom:16px;">${tagsHtml}</div>
        ${radioBodyHtml}
      </section>
    `;

    this.container.querySelectorAll('[data-free-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.freeTab = btn.getAttribute('data-free-tab');
        this.render();
      });
    });

    this.container.querySelector('#radio-search-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.radioQuery = this.container.querySelector('#radio-search-input')?.value || '';
      if (this.radioQuery.trim()) {
        this._runRadioSearch(this.radioQuery);
      } else {
        this.radioTag = 'curated';
        this.radioStations = [...CURATED_RADIO_STATIONS];
        this.radioError = '';
        this.render();
      }
    });

    this.container.querySelectorAll('[data-radio-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.getAttribute('data-radio-tag');
        this.radioTag = tag;
        this.radioQuery = '';
        if (tag === 'curated') {
          this.radioStations = [...CURATED_RADIO_STATIONS];
          this.radioError = '';
          this.radioBusy = false;
          this.render();
        } else {
          this._loadRadioByTag(tag);
        }
      });
    });

    this.container.querySelector('#btn-radio-curated')?.addEventListener('click', () => {
      this.radioTag = 'curated';
      this.radioStations = [...CURATED_RADIO_STATIONS];
      this.radioError = '';
      this.render();
    });

    if (!this.radioBusy && this.radioStations.length) {
      this._bindTrackTableEvents(this.radioStations, 'free-radio');
    }
  }

  async _loadAudiusTrending() {
    this.audiusBusy = true;
    this.audiusLoaded = true;
    this.audiusError = '';
    if (this.route.name === 'free' && this.freeTab === 'audius') this.render();

    try {
      this.audiusTracks = await getAudiusTrending(this.audiusGenre, 15);
    } catch (err) {
      this.audiusTracks = [];
      this.audiusError = err.message || 'No se pudo cargar el catálogo de Audius.';
    } finally {
      this.audiusBusy = false;
      if (this.route.name === 'free' && this.freeTab === 'audius') this.render();
    }
  }

  async _runAudiusSearch(query) {
    this.audiusBusy = true;
    this.audiusLoaded = true;
    this.audiusError = '';
    this.render();

    try {
      this.audiusTracks = await searchAudiusTracks(query, 15);
    } catch (err) {
      this.audiusTracks = [];
      this.audiusError = err.message || 'Error buscando en Audius.';
    } finally {
      this.audiusBusy = false;
      if (this.route.name === 'free' && this.freeTab === 'audius') this.render();
    }
  }

  async _loadRadioByTag(tag) {
    this.radioBusy = true;
    this.radioError = '';
    this.render();

    try {
      const list = await getRadioStationsByTag(tag, 15);
      this.radioStations = list.length ? list : [...CURATED_RADIO_STATIONS];
      if (!list.length) {
        showToast('No hubo coincidencias exactas; mostrando emisoras curadas.', 'info');
      }
    } catch (err) {
      this.radioError = err.message || 'No se pudo consultar Radio Browser.';
    } finally {
      this.radioBusy = false;
      if (this.route.name === 'free' && this.freeTab === 'radio') this.render();
    }
  }

  async _runRadioSearch(query) {
    this.radioBusy = true;
    this.radioError = '';
    this.render();

    try {
      this.radioStations = await searchRadioStations(query, 15);
    } catch (err) {
      this.radioError = err.message || 'No se pudo buscar en Radio Browser.';
    } finally {
      this.radioBusy = false;
      if (this.route.name === 'free' && this.freeTab === 'radio') this.render();
    }
  }

  _renderSearch() {
    const spConnected = isSpotifyConnected();
    const ytReady = isYouTubeConnected() || Boolean(store.getState().credentials.youtubeApiKey);

    const tabsHtml = [
      { id: 'all', label: 'Todos' },
      { id: 'audius', label: 'Audius' },
      { id: 'radio', label: 'Radio' },
      { id: 'youtube', label: 'YouTube' },
      { id: 'spotify', label: 'Spotify' },
      { id: 'local', label: 'Local / Estudio' },
    ]
      .map(
        (tab) =>
          `<button type="button" class="chip ${this.searchSource === tab.id ? 'is-active' : ''}" data-search-tab="${tab.id}">${tab.label}</button>`
      )
      .join('');

    const resultsHtml = this.searchBusy
      ? '<div class="empty-state">Buscando en tus fuentes conectadas...</div>'
      : this.searchError
      ? `<div class="notice-banner"><div>${escapeHtml(this.searchError)}</div><button type="button" class="btn btn-sm btn-primary" id="btn-search-open-connect">Conectar Servicios</button></div>`
      : this.searchResults.length
      ? this._renderTrackTable(this.searchResults, {
          emptyMessage: 'Sin resultados.',
          tableId: 'search-results',
        })
      : `<div class="empty-state">Escribe un artista o canción arriba (Audius y Local funcionan al instante sin clave), o pega cualquier enlace de YouTube / Spotify arriba.</div>`;

    this.container.innerHTML = `
      <section class="panel-box" aria-labelledby="url-importer-heading">
        <h2 id="url-importer-heading" class="section-title" style="margin-bottom:6px;">Pegar enlace de YouTube, Spotify o Audio directo</h2>
        <p class="section-meta" style="margin:0 0 12px;">
          Funciona al instante <strong>sin Premium</strong> con enlaces de <code>youtube.com</code>, <code>youtu.be</code>, <code>open.spotify.com</code> (canción, álbum o playlist) o URLs <code>.mp3/.wav/.ogg</code>.
        </p>
        <form id="url-import-form" class="inline-form">
          <div class="input-wrap" style="flex:1 1 280px;">
            <span class="input-icon">${icon('link')}</span>
            <input id="url-import-input" class="text-input text-input-with-icon" type="url" placeholder="https://www.youtube.com/watch?v=... o https://open.spotify.com/track/..." />
          </div>
          <button type="submit" class="btn btn-primary" id="btn-import-url">Agregar y Reproducir</button>
        </form>
      </section>

      <section class="panel-box" aria-labelledby="unified-search-heading">
        <div class="section-header">
          <h2 id="unified-search-heading" class="section-title">Búsqueda Unificada</h2>
          <div class="chip-row">${tabsHtml}</div>
        </div>
        <form id="unified-search-form" class="inline-form" style="margin-bottom:14px;">
          <div class="input-wrap" style="flex:1 1 260px;">
            <span class="input-icon">${icon('search')}</span>
            <input id="search-query-input" class="text-input text-input-with-icon" type="search" value="${escapeHtml(this.searchQuery)}" placeholder="Buscar canciones, artistas, radios..." />
          </div>
          <button type="submit" class="btn btn-primary" id="btn-run-search">Buscar</button>
        </form>

        ${
          !spConnected || !ytReady
            ? `<div class="notice-banner" style="margin-bottom:14px;">
                <div>
                  Audius y Radios libres activos sin clave · ${spConnected ? 'Spotify conectado' : 'Spotify por enlace directo (Embed)'} · ${ytReady ? 'YouTube conectado' : 'YouTube por enlace directo'}.
                </div>
                <button type="button" class="btn btn-sm" id="btn-search-connect-banner">Configurar</button>
              </div>`
            : ''
        }

        ${resultsHtml}
      </section>
    `;

    this.container.querySelector('#url-import-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = this.container.querySelector('#url-import-input');
      const btn = this.container.querySelector('#btn-import-url');
      const raw = input?.value || '';
      if (!raw.trim()) return;
      if (btn) btn.disabled = true;
      try {
        const res = await importFromUrl(raw);
        showToast(res.message, 'success');
        if (input) input.value = '';
        if (res.tracks.length) {
          engine.setQueueAndPlay(res.tracks, 0);
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    this.container.querySelector('#unified-search-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.searchQuery = this.container.querySelector('#search-query-input')?.value || '';
      this._executeUnifiedSearch();
    });

    this.container.querySelectorAll('[data-search-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.searchSource = btn.getAttribute('data-search-tab');
        this.render();
        if (this.searchQuery.trim()) {
          this._executeUnifiedSearch();
        }
      });
    });

    this.container.querySelector('#btn-search-connect-banner')?.addEventListener('click', () => openConnectServicesModal());
    this.container.querySelector('#btn-search-open-connect')?.addEventListener('click', () => openConnectServicesModal());

    if (this.searchResults.length) {
      this._bindTrackTableEvents(this.searchResults, 'search-results');
    }
  }

  async _executeUnifiedSearch() {
    const q = this.searchQuery.trim();
    if (!q) {
      this.searchResults = [];
      this.searchError = '';
      this.render();
      return;
    }

    this.searchBusy = true;
    this.searchError = '';
    this.render();

    const qLower = q.toLowerCase();
    const state = store.getState();
    const collected = [];
    const errors = [];

    if (this.searchSource === 'all' || this.searchSource === 'local') {
      const localMatches = state.tracks.filter(
        (t) =>
          (t.source === 'local' || t.source === 'studio') &&
          (t.title.toLowerCase().includes(qLower) ||
            t.artist.toLowerCase().includes(qLower) ||
            (t.album || '').toLowerCase().includes(qLower))
      );
      collected.push(...localMatches);
    }

    if (this.searchSource === 'all' || this.searchSource === 'audius') {
      try {
        const aud = await searchAudiusTracks(q, 10);
        collected.push(...aud);
      } catch (err) {
        if (this.searchSource === 'audius') {
          errors.push(`Audius: ${err.message}`);
        }
      }
    }

    if (this.searchSource === 'radio') {
      try {
        const rad = await searchRadioStations(q, 12);
        collected.push(...rad);
      } catch (err) {
        errors.push(`Radio: ${err.message}`);
      }
    }

    if (this.searchSource === 'all' || this.searchSource === 'spotify') {
      if (isSpotifyConnected()) {
        try {
          const sp = await searchSpotifyTracks(q, 10);
          store.addTracks(sp);
          collected.push(...sp);
        } catch (err) {
          errors.push(`Spotify: ${err.message}`);
        }
      } else if (this.searchSource === 'spotify') {
        errors.push('Para buscar por texto en Spotify conecta tu cuenta, o pega arriba cualquier enlace de open.spotify.com sin cuenta.');
      }
    }

    if (this.searchSource === 'all' || this.searchSource === 'youtube') {
      const ytKey = state.credentials.youtubeApiKey;
      if (isYouTubeConnected() || ytKey) {
        try {
          const yt = await searchYouTube(q, ytKey, 10);
          store.addTracks(yt);
          collected.push(...yt);
        } catch (err) {
          errors.push(`YouTube: ${err.message}`);
        }
      } else if (this.searchSource === 'youtube') {
        errors.push('Conecta tu cuenta de YouTube (o agrega una API Key) para buscar por texto, o pega un enlace de YouTube arriba.');
      }
    }

    this.searchBusy = false;
    this.searchResults = collected;
    this.searchError = collected.length === 0 && errors.length ? errors.join(' · ') : '';
    this.render();
  }

  _renderLibrary() {
    const state = store.getState();
    const favSet = new Set(state.favorites);
    const q = this.libraryQuery.trim().toLowerCase();

    let tracks = state.tracks.filter((t) => {
      if (this.librarySourceFilter !== 'all' && t.source !== this.librarySourceFilter) return false;
      if (this.libraryFavOnly && !favSet.has(t.id)) return false;
      if (q) {
        const hay = `${t.title} ${t.artist} ${t.album || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (this.librarySort === 'title') {
      tracks = [...tracks].sort((a, b) => a.title.localeCompare(b.title));
    } else if (this.librarySort === 'artist') {
      tracks = [...tracks].sort((a, b) => a.artist.localeCompare(b.artist));
    }

    const filterButtons = [
      { id: 'all', label: 'Todos' },
      { id: 'local', label: 'Local' },
      { id: 'audius', label: 'Audius' },
      { id: 'radio', label: 'Radio' },
      { id: 'youtube', label: 'YouTube' },
      { id: 'spotify', label: 'Spotify' },
      { id: 'studio', label: 'Estudio' },
    ]
      .map(
        (f) =>
          `<button type="button" class="chip ${this.librarySourceFilter === f.id ? 'is-active' : ''}" data-lib-source="${f.id}">${f.label}</button>`
      )
      .join('');

    this.container.innerHTML = `
      <div class="section-header" style="margin-bottom:16px;">
        <div class="chip-row">
          ${filterButtons}
          <button type="button" class="chip ${this.libraryFavOnly ? 'is-active' : ''}" id="btn-lib-fav-only">
            ${icon(this.libraryFavOnly ? 'heartFilled' : 'heart')} Favoritos (${state.favorites.length})
          </button>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <input id="library-filter-input" class="text-input" style="width:200px;" type="search" value="${escapeHtml(this.libraryQuery)}" placeholder="Filtrar biblioteca..." />
          <select id="library-sort-select" class="select-input" style="width:150px;" aria-label="Ordenar biblioteca">
            <option value="recent" ${this.librarySort === 'recent' ? 'selected' : ''}>Orden original</option>
            <option value="title" ${this.librarySort === 'title' ? 'selected' : ''}>Título A–Z</option>
            <option value="artist" ${this.librarySort === 'artist' ? 'selected' : ''}>Artista A–Z</option>
          </select>
          <button type="button" class="btn btn-sm" id="btn-lib-go-upload">${icon('upload')} Subir Música</button>
        </div>
      </div>
      ${this._renderTrackTable(tracks, {
        emptyMessage: 'No hay pistas que coincidan con los filtros actuales.',
        allowDelete: true,
        tableId: 'library',
      })}
    `;

    this.container.querySelectorAll('[data-lib-source]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.librarySourceFilter = btn.getAttribute('data-lib-source');
        this.render();
      });
    });

    this.container.querySelector('#btn-lib-fav-only')?.addEventListener('click', () => {
      this.libraryFavOnly = !this.libraryFavOnly;
      this.render();
    });

    this.container.querySelector('#btn-lib-go-upload')?.addEventListener('click', () => {
      this.navigate('upload');
    });

    this.container.querySelector('#library-filter-input')?.addEventListener('input', (e) => {
      this.libraryQuery = e.target.value;
      const cursor = e.target.selectionStart;
      this.render();
      const restored = this.container.querySelector('#library-filter-input');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(cursor, cursor);
      }
    });

    this.container.querySelector('#library-sort-select')?.addEventListener('change', (e) => {
      this.librarySort = e.target.value;
      this.render();
    });

    this._bindTrackTableEvents(tracks, 'library');
  }

  async _renderUpload() {
    const localTracks = store.getState().tracks.filter((t) => t.source === 'local');
    let totalBytes = 0;
    try {
      const files = await listAudioFiles();
      totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    } catch {
      totalBytes = localTracks.reduce((sum, t) => sum + (t.fileSize || 0), 0);
    }
    const mb = (totalBytes / (1024 * 1024)).toFixed(1);

    this.container.innerHTML = `
      <div class="dropzone" id="local-dropzone" tabindex="0" role="button" aria-label="Seleccionar archivos de audio locales">
        <div class="dropzone-icon">${icon('upload')}</div>
        <div>
          <div style="font-size:16px;font-weight:700;">Arrastra tus archivos de música aquí</div>
          <div class="section-meta" style="margin-top:4px;">
            MP3, FLAC, WAV, OGG, M4A · Se guardan de forma privada en tu navegador (IndexedDB) y suenan 100% sin anuncios ni conexión
          </div>
        </div>
        <button type="button" class="btn btn-primary" id="btn-pick-local-files">Elegir archivos de audio</button>
        <input type="file" id="local-file-input" class="sr-only" multiple accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus" />
      </div>

      <div class="section-header">
        <h2 class="section-title">Archivos Locales Guardados (${localTracks.length})</h2>
        <span class="section-meta">${mb} MB almacenados en tu navegador</span>
      </div>

      ${this._renderTrackTable(localTracks, {
        emptyMessage: 'Aún no has cargado archivos locales. Sube cualquier MP3 o WAV para escucharlo con el ecualizador.',
        allowDelete: true,
        tableId: 'upload',
      })}
    `;

    const dropzone = this.container.querySelector('#local-dropzone');
    const fileInput = this.container.querySelector('#local-file-input');
    const pickBtn = this.container.querySelector('#btn-pick-local-files');

    const handleFiles = async (fileList) => {
      if (!fileList || !fileList.length) return;
      try {
        const added = await importLocalFiles(fileList);
        showToast(`Se cargaron ${added.length} archivo(s) local(es) sin publicidad.`, 'success');
        if (added.length) {
          engine.setQueueAndPlay(added, 0);
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    pickBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput?.click();
    });

    dropzone?.addEventListener('click', () => fileInput?.click());
    dropzone?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput?.click();
      }
    });

    fileInput?.addEventListener('change', (e) => {
      handleFiles(e.target.files);
      e.target.value = '';
    });

    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
    dropzone?.addEventListener('dragleave', () => {
      dropzone.classList.remove('is-dragover');
    });
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      handleFiles(e.dataTransfer?.files);
    });

    this._bindTrackTableEvents(localTracks, 'upload');
  }

  _renderPlaylist(playlistId) {
    const state = store.getState();
    const pl = state.playlists.find((p) => p.id === playlistId);
    if (!pl) {
      this.container.innerHTML = '<div class="empty-state">Playlist no encontrada.</div>';
      return;
    }

    const trackMap = new Map(state.tracks.map((t) => [t.id, t]));
    const tracks = pl.trackIds.map((id) => trackMap.get(id)).filter(Boolean);
    const totalDur = tracks.reduce((acc, t) => acc + (t.duration || 0), 0);
    const cover = tracks[0]?.cover || '/covers/cover_amber_vinyl.png';

    this.container.innerHTML = `
      <section class="hero-banner">
        <img class="hero-art" src="${escapeHtml(cover)}" alt="${escapeHtml(pl.name)}" />
        <div class="hero-content">
          <span class="hero-kicker">Playlist Unificada</span>
          <h2 class="hero-title">${escapeHtml(pl.name)}</h2>
          <p class="hero-subtitle">
            ${escapeHtml(pl.description || 'Mezcla personalizada sin publicidad')} · ${tracks.length} pistas · ${formatTime(totalDur)}
          </p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" id="btn-pl-play-all" ${tracks.length ? '' : 'disabled'}>${icon('play')} Reproducir todo</button>
            <button type="button" class="btn" id="btn-pl-add-tracks">${icon('plus')} Agregar canciones</button>
            <button type="button" class="btn btn-ghost" id="btn-pl-rename">Renombrar</button>
            <button type="button" class="btn btn-danger" id="btn-pl-delete">Eliminar</button>
          </div>
        </div>
      </section>

      ${this._renderTrackTable(tracks, {
        emptyMessage: 'Esta playlist está vacía. Usa "Agregar canciones" para sumar pistas de cualquier fuente.',
        playlistId: pl.id,
        tableId: 'playlist',
      })}
    `;

    this.container.querySelector('#btn-pl-play-all')?.addEventListener('click', () => {
      if (tracks.length) engine.setQueueAndPlay(tracks, 0);
    });
    this.container.querySelector('#btn-pl-add-tracks')?.addEventListener('click', () => {
      openPickTracksForPlaylistModal(pl.id);
    });
    this.container.querySelector('#btn-pl-rename')?.addEventListener('click', () => {
      openPlaylistModal(pl.id);
    });
    this.container.querySelector('#btn-pl-delete')?.addEventListener('click', () => {
      store.deletePlaylist(pl.id);
      showToast(`Playlist "${pl.name}" eliminada.`, 'info');
      this.navigate('home');
    });

    this._bindTrackTableEvents(tracks, 'playlist');
  }
}

export const views = new ViewsController();
