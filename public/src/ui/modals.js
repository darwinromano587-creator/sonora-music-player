import { store } from '../storage/stateStore.js';
import {
  getRedirectUri,
  startSpotifyLogin,
  logoutSpotify,
  isSpotifyConnected,
} from '../services/spotifyAuth.js';
import {
  getCurrentUserProfile,
  getUserPlaylists,
  getPlaylistTracks,
  getLikedTracks,
} from '../services/spotifyApi.js';
import { escapeHtml, icon, renderSourceBadge } from './icons.js';
import { showToast } from './toast.js';

function getModalNodes() {
  return {
    backdrop: document.getElementById('modal-backdrop'),
    content: document.getElementById('modal-card-content'),
  };
}

export function closeModal() {
  const { backdrop, content } = getModalNodes();
  if (!backdrop || !content) return;
  backdrop.hidden = true;
  content.innerHTML = '';
}

function openModalHtml(html, onBind) {
  const { backdrop, content } = getModalNodes();
  if (!backdrop || !content) return;
  content.innerHTML = html;
  backdrop.hidden = false;
  content.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
  onBind?.(content);
}

export function openConnectServicesModal(focusService = null) {
  const state = store.getState();
  const { spotifyClientId, spotifyProfile, youtubeApiKey } = state.credentials;
  const connected = isSpotifyConnected();
  const redirectUri = getRedirectUri();
  const hasClientId = Boolean((spotifyClientId || '').trim());

  const html = `
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Conectar Spotify y YouTube</h2>
        <p class="section-meta" style="margin:4px 0 0;">Inicia sesión directamente para sincronizar tus cuentas sin anuncios propios</p>
      </div>
      <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${icon('x')}</button>
    </div>

    <!-- Spotify Direct + PKCE Card -->
    <section class="service-card" id="modal-spotify-card" aria-labelledby="modal-spotify-title">
      <div class="service-card-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${renderSourceBadge('spotify')}
          <h3 id="modal-spotify-title" style="margin:0;font-size:15px;">Spotify</h3>
        </div>
        <span class="section-meta">${connected ? 'Sincronizado' : hasClientId ? 'Listo para iniciar sesión' : 'Inicio web directo disponible'}</span>
      </div>

      ${
        connected && spotifyProfile
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--bg-surface);border:1px solid var(--border-subtle);">
              <div>
                <div style="font-weight:600;">${escapeHtml(spotifyProfile.displayName)}</div>
                <div class="section-meta">${escapeHtml(spotifyProfile.email || spotifyProfile.id)} · Plan: ${escapeHtml(spotifyProfile.product || 'Estándar')}</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" id="btn-sp-import-playlists">Sincronizar Playlists</button>
                <button type="button" class="btn btn-sm" id="btn-sp-import-liked">Sincronizar Favoritos</button>
                <button type="button" class="btn btn-sm btn-danger" id="btn-sp-logout">Desconectar</button>
              </div>
            </div>`
          : ''
      }

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--bg-surface);border:1px solid var(--border-subtle);">
        <div style="flex:1 1 220px;">
          <div style="font-weight:600;font-size:13px;">1. Inicio rápido en Spotify Web (sin configurar nada)</div>
          <div class="section-meta">Inicia sesión en Spotify una vez en tu navegador para que los enlaces funcionen en modo oficial sin Premium.</div>
        </div>
        <a class="btn btn-sm btn-primary" id="btn-sp-web-login" href="https://open.spotify.com/" target="_blank" rel="noopener noreferrer">Iniciar sesión en Spotify Web →</a>
      </div>

      <div class="field-group" style="padding-top:4px;border-top:1px solid var(--border-subtle);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <label class="field-label" for="input-spotify-client-id">2. Sincronización automática de playlists y SDK (Client ID de 1 sola vez)</label>
          <a class="section-meta" href="https://developer.spotify.com/dashboard/create" target="_blank" rel="noopener noreferrer">Crear Client ID en Spotify →</a>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="input-spotify-client-id" class="text-input" style="flex:1 1 200px;" type="text" placeholder="Pega tu Spotify Client ID (ej. 4a9e8c...)" value="${escapeHtml(spotifyClientId)}" autocomplete="off" />
          <button type="button" class="btn btn-primary" id="btn-sp-connect">${connected ? 'Reconectar en Spotify →' : hasClientId ? 'Ir a iniciar sesión en Spotify →' : 'Guardar e ir a Spotify →'}</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:4px;">
          <span class="section-meta" style="white-space:nowrap;">Redirect URI:</span>
          <code class="code-pill" style="flex:1;" id="sp-redirect-uri">${escapeHtml(redirectUri)}</code>
          <button type="button" class="btn btn-sm" id="btn-copy-redirect">Copiar</button>
        </div>
        <span class="section-meta">Por política OAuth de Spotify, en apps locales se requiere registrar tu Client ID una vez (en local usa <code>http://127.0.0.1:5173/callback</code>). Al volver, Sonora importa tus playlists y favoritos automáticamente.</span>
      </div>
    </section>

    <!-- YouTube Direct + Optional API Card -->
    <section class="service-card" id="modal-youtube-card" aria-labelledby="modal-youtube-title">
      <div class="service-card-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${renderSourceBadge('youtube')}
          <h3 id="modal-youtube-title" style="margin:0;font-size:15px;">YouTube</h3>
        </div>
        <span class="section-meta">Funciona gratis sin Premium</span>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--bg-surface);border:1px solid var(--border-subtle);">
        <div style="flex:1 1 220px;">
          <div style="font-weight:600;font-size:13px;">Inicio de sesión directo en YouTube</div>
          <div class="section-meta">Inicia sesión con tu cuenta de Google/YouTube y el reproductor de Sonora la reconocerá automáticamente.</div>
        </div>
        <a class="btn btn-sm btn-primary" id="btn-yt-web-login" href="https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F" target="_blank" rel="noopener noreferrer">Iniciar sesión en YouTube →</a>
      </div>

      <div class="field-group">
        <label class="field-label" for="input-youtube-api-key">YouTube Data API v3 Key (opcional para buscar por texto dentro de Sonora)</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="input-youtube-api-key" class="text-input" style="flex:1 1 220px;" type="password" placeholder="AIzaSy..." value="${escapeHtml(youtubeApiKey)}" autocomplete="off" />
          <button type="button" class="btn btn-primary" id="btn-yt-save-key">Guardar Key</button>
          ${youtubeApiKey ? '<button type="button" class="btn btn-ghost" id="btn-yt-clear-key">Borrar</button>' : ''}
        </div>
      </div>
    </section>

    <!-- Free No-Ads Sources Card -->
    <section class="service-card" aria-labelledby="modal-free-title">
      <div class="service-card-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${renderSourceBadge('audius')}
          ${renderSourceBadge('radio')}
          <h3 id="modal-free-title" style="margin:0;font-size:15px;">Audius y Radios Libres</h3>
        </div>
        <span class="section-meta">Activos por defecto · 0 anuncios</span>
      </div>
      <p class="section-meta" style="margin:0;">
        Ya cargados automáticamente en <strong>Inicio</strong> y <strong>Descubrir Gratis</strong> sin iniciar sesión ni pagar suscripciones.
      </p>
    </section>
  `;

  openModalHtml(html, (root) => {
    if (focusService === 'youtube') {
      setTimeout(() => root.querySelector('#modal-youtube-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
    } else if (focusService === 'spotify') {
      setTimeout(() => root.querySelector('#modal-spotify-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
    }

    root.querySelector('#btn-copy-redirect')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(redirectUri);
        showToast('Redirect URI copiado al portapapeles.', 'success');
      } catch {
        showToast('Copia manualmente el Redirect URI mostrado.', 'info');
      }
    });

    root.querySelector('#btn-sp-connect')?.addEventListener('click', async () => {
      const clientId = root.querySelector('#input-spotify-client-id')?.value || '';
      try {
        await startSpotifyLogin(clientId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelector('#btn-sp-logout')?.addEventListener('click', () => {
      logoutSpotify();
      showToast('Cuenta de Spotify desconectada.', 'info');
      openConnectServicesModal('spotify');
    });

    root.querySelector('#btn-sp-import-liked')?.addEventListener('click', async () => {
      try {
        const tracks = await getLikedTracks(30);
        store.addTracks(tracks);
        showToast(`Se importaron ${tracks.length} canciones favoritas de Spotify.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelector('#btn-sp-import-playlists')?.addEventListener('click', async () => {
      try {
        await getCurrentUserProfile().catch(() => null);
        const pls = await getUserPlaylists(8);
        const existingNames = new Set(store.getState().playlists.map((p) => p.name));
        let importedCount = 0;
        for (const pl of pls.slice(0, 4)) {
          const tracks = await getPlaylistTracks(pl.id, 25);
          if (tracks.length) {
            store.addTracks(tracks);
            const targetName = `Spotify: ${pl.name}`;
            if (!existingNames.has(targetName)) {
              store.createPlaylist(targetName, pl.description, tracks.map((t) => t.id));
              existingNames.add(targetName);
            }
            importedCount += tracks.length;
          }
        }
        showToast(`Sincronizadas ${importedCount} canciones en playlists de Spotify.`, 'success');
        closeModal();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelector('#btn-yt-save-key')?.addEventListener('click', () => {
      const key = (root.querySelector('#input-youtube-api-key')?.value || '').trim();
      store.updateCredentials({ youtubeApiKey: key });
      showToast(key ? 'YouTube API Key guardada.' : 'YouTube API Key borrada.', 'success');
      openConnectServicesModal('youtube');
    });

    root.querySelector('#btn-yt-clear-key')?.addEventListener('click', () => {
      store.updateCredentials({ youtubeApiKey: '' });
      showToast('YouTube API Key eliminada.', 'info');
      openConnectServicesModal('youtube');
    });
  });
}

export function openPlaylistModal(playlistId = null, onCreated = null) {
  const existing = playlistId
    ? store.getState().playlists.find((p) => p.id === playlistId)
    : null;

  const html = `
    <div class="modal-header">
      <h2 class="modal-title">${existing ? 'Editar Playlist' : 'Nueva Playlist'}</h2>
      <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${icon('x')}</button>
    </div>
    <form id="playlist-form" style="display:flex;flex-direction:column;gap:14px;">
      <div class="field-group">
        <label class="field-label" for="pl-name-input">Nombre</label>
        <input id="pl-name-input" class="text-input" type="text" required maxlength="80" placeholder="Ej. Música para Programar" value="${escapeHtml(existing?.name || '')}" />
      </div>
      <div class="field-group">
        <label class="field-label" for="pl-desc-input">Descripción (opcional)</label>
        <input id="pl-desc-input" class="text-input" type="text" maxlength="160" placeholder="Mezcla de YouTube, Spotify y audio local" value="${escapeHtml(existing?.description || '')}" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn btn-ghost" data-close-modal>Cancelar</button>
        <button type="submit" class="btn btn-primary" id="btn-save-playlist">${existing ? 'Guardar cambios' : 'Crear playlist'}</button>
      </div>
    </form>
  `;

  openModalHtml(html, (root) => {
    root.querySelector('[data-close-modal]:nth-of-type(1)')?.addEventListener('click', closeModal);
    root.querySelectorAll('[data-close-modal]').forEach((btn) =>
      btn.addEventListener('click', closeModal)
    );
    const input = root.querySelector('#pl-name-input');
    setTimeout(() => input?.focus(), 20);

    root.querySelector('#playlist-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = root.querySelector('#pl-name-input')?.value || '';
      const desc = root.querySelector('#pl-desc-input')?.value || '';
      if (!name.trim()) return;
      if (existing) {
        store.renamePlaylist(existing.id, name, desc);
        showToast('Playlist actualizada.', 'success');
        closeModal();
      } else {
        const pl = store.createPlaylist(name, desc);
        showToast(`Playlist "${pl.name}" creada.`, 'success');
        closeModal();
        onCreated?.(pl);
      }
    });
  });
}

export function openAddToPlaylistModal(trackId) {
  const track = store.getTrackById(trackId);
  const playlists = store.getState().playlists;
  if (!track) return;

  const listHtml = playlists.length
    ? playlists
        .map((pl) => {
          const already = pl.trackIds.includes(trackId);
          return `
            <button type="button" class="nav-item" data-pick-pl="${escapeHtml(pl.id)}" style="border:1px solid var(--border-subtle);">
              ${icon('music')}
              <span class="nav-item-label">${escapeHtml(pl.name)}</span>
              <span class="nav-item-count">${already ? 'Agregada' : `${pl.trackIds.length} pistas`}</span>
            </button>
          `;
        })
        .join('')
    : '<p class="section-meta">Aún no tienes playlists. Crea una nueva abajo.</p>';

  const html = `
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Agregar a Playlist</h2>
        <p class="section-meta" style="margin:4px 0 0;">${escapeHtml(track.title)} · ${escapeHtml(track.artist)}</p>
      </div>
      <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${icon('x')}</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${listHtml}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:8px;border-top:1px solid var(--border-subtle);">
      <button type="button" class="btn btn-primary" id="btn-new-pl-with-track">${icon('plus')} Crear nueva playlist</button>
      <button type="button" class="btn btn-ghost" data-close-modal>Cerrar</button>
    </div>
  `;

  openModalHtml(html, (root) => {
    root.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    root.querySelectorAll('[data-pick-pl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const plId = btn.getAttribute('data-pick-pl');
        store.addTrackToPlaylist(plId, trackId);
        showToast('Canción agregada a la playlist.', 'success');
        closeModal();
      });
    });
    root.querySelector('#btn-new-pl-with-track')?.addEventListener('click', () => {
      openPlaylistModal(null, (pl) => {
        store.addTrackToPlaylist(pl.id, trackId);
      });
    });
  });
}

export function openPickTracksForPlaylistModal(playlistId) {
  const pl = store.getState().playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  const available = store.getState().tracks.filter((t) => !pl.trackIds.includes(t.id));

  const html = `
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Agregar canciones a "${escapeHtml(pl.name)}"</h2>
        <p class="section-meta" style="margin:4px 0 0;">Selecciona pistas de tu biblioteca unificada</p>
      </div>
      <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${icon('x')}</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;max-height:55vh;overflow-y:auto;">
      ${
        available.length
          ? available
              .map(
                (t) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid var(--border-subtle);border-radius:10px;">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                  <img src="${escapeHtml(t.cover)}" alt="" style="width:36px;height:36px;border-radius:6px;object-fit:cover;" />
                  <div style="min-width:0;">
                    <div class="track-name">${escapeHtml(t.title)}</div>
                    <div class="track-artist">${escapeHtml(t.artist)}</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  ${renderSourceBadge(t.source)}
                  <button type="button" class="btn btn-sm btn-primary" data-add-track="${escapeHtml(t.id)}">Agregar</button>
                </div>
              </div>`
              )
              .join('')
          : '<p class="section-meta">Todas las canciones de tu biblioteca ya están en esta playlist.</p>'
      }
    </div>
  `;

  openModalHtml(html, (root) => {
    root.querySelectorAll('[data-add-track]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const trackId = btn.getAttribute('data-add-track');
        store.addTrackToPlaylist(playlistId, trackId);
        btn.textContent = 'Agregada';
        btn.disabled = true;
      });
    });
  });
}
