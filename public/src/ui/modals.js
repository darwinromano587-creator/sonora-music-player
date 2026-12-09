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

export function openConnectServicesModal() {
  const state = store.getState();
  const { spotifyClientId, spotifyProfile, youtubeApiKey } = state.credentials;
  const connected = isSpotifyConnected();
  const redirectUri = getRedirectUri();

  const html = `
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Conectar Servicios Oficiales</h2>
        <p class="section-meta" style="margin:4px 0 0;">Sin anuncios propios de Sonora · Integración oficial con tus cuentas</p>
      </div>
      <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${icon('x')}</button>
    </div>

    <!-- Spotify PKCE Card -->
    <section class="service-card" aria-labelledby="modal-spotify-title">
      <div class="service-card-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${renderSourceBadge('spotify')}
          <h3 id="modal-spotify-title" style="margin:0;font-size:15px;">Spotify (OAuth 2.0 PKCE + Web Playback SDK)</h3>
        </div>
        <span class="section-meta">${connected ? 'Conectado' : 'No conectado'}</span>
      </div>

      ${
        connected && spotifyProfile
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--bg-surface);border:1px solid var(--border-subtle);">
              <div>
                <div style="font-weight:600;">${escapeHtml(spotifyProfile.displayName)}</div>
                <div class="section-meta">${escapeHtml(spotifyProfile.email || spotifyProfile.id)} · Plan: ${escapeHtml(spotifyProfile.product || 'Estándar')}</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" id="btn-sp-import-playlists">Importar Playlists</button>
                <button type="button" class="btn btn-sm" id="btn-sp-import-liked">Importar Favoritos</button>
                <button type="button" class="btn btn-sm btn-danger" id="btn-sp-logout">Desconectar</button>
              </div>
            </div>`
          : ''
      }

      <div class="field-group">
        <label class="field-label" for="input-spotify-client-id">Spotify Client ID</label>
        <input id="input-spotify-client-id" class="text-input" type="text" placeholder="Ej. 4a9e8c..." value="${escapeHtml(spotifyClientId)}" autocomplete="off" />
      </div>

      <div class="field-group">
        <span class="field-label">Redirect URI para registrar en Spotify Developer Dashboard</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <code class="code-pill" style="flex:1;" id="sp-redirect-uri">${escapeHtml(redirectUri)}</code>
          <button type="button" class="btn btn-sm" id="btn-copy-redirect">Copiar</button>
        </div>
        <span class="section-meta">Nota: En local, Spotify requiere <code>http://127.0.0.1:5173/callback</code> (no uses <code>localhost</code> como host en la consola de Spotify).</span>
      </div>

      <ol class="steps-list">
        <li>Abre <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">Spotify Developer Dashboard</a> y crea una app.</li>
        <li>Agrega el Redirect URI de arriba y activa <strong>Web Playback SDK</strong>.</li>
        <li>Copia tu <strong>Client ID</strong>, pégalo arriba y pulsa Conectar.</li>
      </ol>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <span class="section-meta"><strong>Sin Premium:</strong> puedes pegar enlaces de Spotify y escucharlos gratis en el reproductor oficial embebido. Conectar tu cuenta (PKCE) permite importar tus playlists y activar reproducción SDK completa con <strong>Spotify Premium</strong>.</span>
        <button type="button" class="btn btn-primary" id="btn-sp-connect">${connected ? 'Reconectar Spotify' : 'Conectar con Spotify'}</button>
      </div>
    </section>

    <!-- YouTube Official API Card -->
    <section class="service-card" aria-labelledby="modal-youtube-title">
      <div class="service-card-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${renderSourceBadge('youtube')}
          <h3 id="modal-youtube-title" style="margin:0;font-size:15px;">YouTube (IFrame Player API + Data API v3)</h3>
        </div>
        <span class="section-meta">Funciona gratis sin Premium</span>
      </div>

      <div class="field-group">
        <label class="field-label" for="input-youtube-api-key">YouTube Data API v3 Key (opcional para buscar por texto o importar playlists)</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="input-youtube-api-key" class="text-input" style="flex:1 1 220px;" type="password" placeholder="AIzaSy..." value="${escapeHtml(youtubeApiKey)}" autocomplete="off" />
          <button type="button" class="btn btn-primary" id="btn-yt-save-key">Guardar Key</button>
          ${youtubeApiKey ? '<button type="button" class="btn btn-ghost" id="btn-yt-clear-key">Borrar</button>' : ''}
        </div>
      </div>

      <ol class="steps-list">
        <li>Puedes pegar enlaces de <code>youtube.com</code> o <code>youtu.be</code> inmediatamente sin API Key ni Premium.</li>
        <li>Para buscar canciones por texto dentro de Sonora, crea un proyecto en <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer">Google Cloud Console</a>.</li>
        <li>Habilita <strong>YouTube Data API v3</strong> y pega aquí tu API Key.</li>
      </ol>

      <p class="section-meta" style="margin:0;">
        Aviso: YouTube reproduce canciones y videos completos sin cuenta de pago (en cuentas gratuitas YouTube puede mostrar sus propios anuncios; con <strong>YouTube Premium</strong> en tu navegador desaparecen).
      </p>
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
        Disponibles en <strong>Descubrir Gratis</strong> sin crear cuenta ni pagar suscripciones: canciones completas en Audius y emisoras independientes sin cortes comerciales en Radio Browser / SomaFM / Radio Paradise.
      </p>
    </section>
  `;

  openModalHtml(html, (root) => {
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
      openConnectServicesModal();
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
        let importedCount = 0;
        for (const pl of pls.slice(0, 4)) {
          const tracks = await getPlaylistTracks(pl.id, 25);
          if (tracks.length) {
            store.addTracks(tracks);
            store.createPlaylist(`Spotify: ${pl.name}`, pl.description, tracks.map((t) => t.id));
            importedCount += tracks.length;
          }
        }
        showToast(`Importadas ${importedCount} canciones en playlists de Spotify.`, 'success');
        closeModal();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelector('#btn-yt-save-key')?.addEventListener('click', () => {
      const key = (root.querySelector('#input-youtube-api-key')?.value || '').trim();
      store.updateCredentials({ youtubeApiKey: key });
      showToast(key ? 'YouTube API Key guardada.' : 'YouTube API Key borrada.', 'success');
      openConnectServicesModal();
    });

    root.querySelector('#btn-yt-clear-key')?.addEventListener('click', () => {
      store.updateCredentials({ youtubeApiKey: '' });
      showToast('YouTube API Key eliminada.', 'info');
      openConnectServicesModal();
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
