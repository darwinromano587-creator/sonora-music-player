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
import {
  getYouTubeRedirectUri,
  startYouTubeLogin,
  logoutYouTube,
  isYouTubeConnected,
} from '../services/youtubeAuth.js';
import {
  getYouTubeChannelProfile,
  getYouTubeLikedVideos,
  getYouTubeUserPlaylists,
  importYouTubePlaylist,
} from '../services/youtubeApi.js';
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
  const {
    spotifyClientId,
    spotifyProfile,
    youtubeClientId,
    youtubeProfile,
    youtubeApiKey,
  } = state.credentials;
  const spConnected = isSpotifyConnected();
  const ytConnected = isYouTubeConnected();
  const spRedirectUri = getRedirectUri();
  const ytRedirectUri = getYouTubeRedirectUri();
  const isLocalhost = window.location.hostname === 'localhost';
  const hasSpClientId = Boolean((spotifyClientId || '').trim());
  const hasYtClientId = Boolean((youtubeClientId || '').trim());

  const html = `
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Conectar Spotify y YouTube</h2>
        <p class="section-meta" style="margin:4px 0 0;">Autorización OAuth 2.0 oficial dentro de Sonora</p>
      </div>
      <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${icon('x')}</button>
    </div>

    <div class="notice-banner" style="margin-bottom:0;">
      <div>
        <strong>Por qué se pide un Client ID una sola vez:</strong> Por seguridad de Google y Spotify, una app que corre en tu propia PC necesita un <code>Client ID</code> registrado para poder enviarte al login oficial y traer de vuelta tus playlists y favoritos automáticamente. Una vez guardado, conectar será automático en 1 clic.
      </div>
    </div>

    <!-- Spotify OAuth 2.0 PKCE Card -->
    <section class="service-card" id="modal-spotify-card" aria-labelledby="modal-spotify-title">
      <div class="service-card-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${renderSourceBadge('spotify')}
          <h3 id="modal-spotify-title" style="margin:0;font-size:15px;">Spotify (OAuth 2.0 PKCE)</h3>
        </div>
        <span class="section-meta">${spConnected ? 'Conectado' : hasSpClientId ? 'Listo para conectar' : 'Requiere Client ID (1 vez)'}</span>
      </div>

      ${
        isLocalhost
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--accent-soft);border:1px solid var(--accent);">
              <span style="font-size:12.5px;">Spotify no acepta <code>localhost</code> como Redirect URI. Cambia a <code>127.0.0.1</code> para conectar.</span>
              <button type="button" class="btn btn-sm btn-primary" id="btn-switch-127">Cambiar a 127.0.0.1</button>
            </div>`
          : ''
      }

      ${
        spConnected
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--bg-surface);border:1px solid var(--border-subtle);">
              <div>
                <div style="font-weight:600;">${escapeHtml(spotifyProfile?.displayName || 'Cuenta de Spotify conectada')}</div>
                <div class="section-meta">${
                  spotifyProfile
                    ? `${escapeHtml(spotifyProfile.email || spotifyProfile.id)}${spotifyProfile.product ? ` · Plan: ${escapeHtml(spotifyProfile.product)}` : ' · Sesión OAuth activa'}`
                    : 'Sesión OAuth guardada (si la API devuelve 403, revisa Premium y User Management abajo o desconecta y usa enlaces directos).'
                }</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" id="btn-sp-import-playlists">Sincronizar Playlists</button>
                <button type="button" class="btn btn-sm" id="btn-sp-import-liked">Sincronizar Favoritos</button>
                <button type="button" class="btn btn-sm btn-danger" id="btn-sp-logout">Desconectar</button>
              </div>
            </div>`
          : ''
      }

      <div class="field-group">
        <label class="field-label" for="input-spotify-client-id">Spotify Client ID</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="input-spotify-client-id" class="text-input" style="flex:1 1 200px;" type="text" placeholder="Ej. 4a9e8c..." value="${escapeHtml(spotifyClientId)}" autocomplete="off" />
          <button type="button" class="btn btn-primary" id="btn-sp-connect">${spConnected ? 'Reconectar con Spotify →' : 'Conectar con Spotify →'}</button>
        </div>
      </div>

      <div class="field-group">
        <span class="field-label">Redirect URI para tu app en Spotify</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <code class="code-pill" style="flex:1;" id="sp-redirect-uri">${escapeHtml(spRedirectUri)}</code>
          <button type="button" class="btn btn-sm" id="btn-copy-sp-redirect">Copiar</button>
        </div>
      </div>

      <ol class="steps-list">
        <li>Abre <a href="https://developer.spotify.com/dashboard/create" target="_blank" rel="noopener noreferrer">Spotify Developer Dashboard</a> y crea una app (marca <strong>Web API</strong> y <strong>Web Playback SDK</strong>).</li>
        <li>Pega en <strong>Redirect URIs</strong>: <code>http://127.0.0.1:5173/callback</code>.</li>
        <li>En <strong>Settings → User Management</strong>, agrega tu nombre y el correo exacto de tu cuenta de Spotify.</li>
        <li>Copia tu <strong>Client ID</strong> arriba y pulsa <strong>Conectar con Spotify →</strong>.</li>
      </ol>
      <p class="section-meta" style="margin:0;">
        <strong>Nota (regla de Spotify 2026):</strong> Las búsquedas e importación vía Web API en Modo Desarrollo requieren que la cuenta dueña de la app tenga <strong>Spotify Premium</strong>. Si usas <strong>Spotify Free</strong>, no necesitas conectar OAuth: pega cualquier enlace de <code>open.spotify.com</code> en <strong>Buscar y Agregar</strong> para reproducirlo en el reproductor oficial embebido sin error <code>403</code>.
      </p>
    </section>

    <!-- YouTube / Google OAuth 2.0 Card -->
    <section class="service-card" id="modal-youtube-card" aria-labelledby="modal-youtube-title">
      <div class="service-card-head">
        <div style="display:flex;align-items:center;gap:8px;">
          ${renderSourceBadge('youtube')}
          <h3 id="modal-youtube-title" style="margin:0;font-size:15px;">YouTube (Google OAuth 2.0)</h3>
        </div>
        <span class="section-meta">${ytConnected ? 'Conectado' : hasYtClientId ? 'Listo para conectar' : 'Requiere Client ID (1 vez)'}</span>
      </div>

      ${
        ytConnected
          ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--bg-surface);border:1px solid var(--border-subtle);">
              <div>
                <div style="font-weight:600;">${escapeHtml(youtubeProfile?.title || 'Cuenta de YouTube conectada')}</div>
                <div class="section-meta">Sesión de YouTube Data API activa</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" id="btn-yt-import-all">Sincronizar Playlists y Me gusta</button>
                <button type="button" class="btn btn-sm btn-danger" id="btn-yt-logout">Desconectar</button>
              </div>
            </div>`
          : ''
      }

      <div class="field-group">
        <label class="field-label" for="input-youtube-client-id">Google OAuth Client ID (Tipo: Aplicación web)</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="input-youtube-client-id" class="text-input" style="flex:1 1 200px;" type="text" placeholder="Ej. 123456-abc....apps.googleusercontent.com" value="${escapeHtml(youtubeClientId)}" autocomplete="off" />
          <button type="button" class="btn btn-primary" id="btn-yt-connect">${ytConnected ? 'Reconectar con YouTube →' : 'Conectar con YouTube (Google) →'}</button>
        </div>
      </div>

      <div class="field-group">
        <span class="field-label">Redirect URI autorizado en Google Cloud</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <code class="code-pill" style="flex:1;" id="yt-redirect-uri">${escapeHtml(ytRedirectUri)}</code>
          <button type="button" class="btn btn-sm" id="btn-copy-yt-redirect">Copiar</button>
        </div>
      </div>

      <ol class="steps-list">
        <li>Abre <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Google Cloud Credentials</a>, habilita <strong>YouTube Data API v3</strong> y crea un <strong>ID de cliente de OAuth</strong> (Aplicación web).</li>
        <li>En <strong>URI de redireccionamiento autorizados</strong> agrega el URI de arriba (<code>${escapeHtml(ytRedirectUri)}</code>).</li>
        <li>Copia tu <strong>Client ID</strong> arriba y pulsa <strong>Conectar con YouTube (Google) →</strong>.</li>
      </ol>

      <details style="margin-top:4px;">
        <summary class="field-label" style="cursor:pointer;">Opcional: usar solo API Key para buscar en YouTube sin iniciar sesión</summary>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <input id="input-youtube-api-key" class="text-input" style="flex:1 1 220px;" type="password" placeholder="AIzaSy..." value="${escapeHtml(youtubeApiKey)}" autocomplete="off" />
          <button type="button" class="btn btn-sm btn-primary" id="btn-yt-save-key">Guardar Key</button>
          ${youtubeApiKey ? '<button type="button" class="btn btn-sm btn-ghost" id="btn-yt-clear-key">Borrar</button>' : ''}
        </div>
      </details>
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
        Ya cargados automáticamente en <strong>Inicio</strong> y <strong>Descubrir Gratis</strong> sin iniciar sesión ni configurar claves.
      </p>
    </section>
  `;

  openModalHtml(html, (root) => {
    if (focusService === 'youtube') {
      setTimeout(() => root.querySelector('#modal-youtube-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
    } else if (focusService === 'spotify') {
      setTimeout(() => root.querySelector('#modal-spotify-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
    }

    root.querySelector('#btn-switch-127')?.addEventListener('click', () => {
      const nextUrl = new URL(window.location.href);
      nextUrl.hostname = '127.0.0.1';
      window.location.assign(nextUrl.toString());
    });

    root.querySelector('#btn-copy-sp-redirect')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(spRedirectUri);
        showToast('Redirect URI de Spotify copiado.', 'success');
      } catch {
        showToast('Copia manualmente el Redirect URI mostrado.', 'info');
      }
    });

    root.querySelector('#btn-copy-yt-redirect')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(ytRedirectUri);
        showToast('Redirect URI de YouTube copiado.', 'success');
      } catch {
        showToast('Copia manualmente el Redirect URI mostrado.', 'info');
      }
    });

    root.querySelector('#btn-sp-connect')?.addEventListener('click', async () => {
      const input = root.querySelector('#input-spotify-client-id');
      const clientId = (input?.value || '').trim();
      if (!clientId) {
        input?.focus();
        showToast('Pega tu Spotify Client ID una sola vez para redirigirte a iniciar sesión.', 'error');
        return;
      }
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

    root.querySelector('#btn-yt-connect')?.addEventListener('click', () => {
      const input = root.querySelector('#input-youtube-client-id');
      const clientId = (input?.value || '').trim();
      if (!clientId) {
        input?.focus();
        showToast('Pega tu Google OAuth Client ID una sola vez para conectar tu cuenta de YouTube.', 'error');
        return;
      }
      try {
        startYouTubeLogin(clientId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelector('#btn-yt-logout')?.addEventListener('click', () => {
      logoutYouTube();
      showToast('Cuenta de YouTube desconectada.', 'info');
      openConnectServicesModal('youtube');
    });

    root.querySelector('#btn-yt-import-all')?.addEventListener('click', async () => {
      try {
        await getYouTubeChannelProfile().catch(() => null);
        let total = 0;
        const liked = await getYouTubeLikedVideos(25).catch(() => []);
        if (liked.length) {
          store.addTracks(liked);
          total += liked.length;
        }
        const pls = await getYouTubeUserPlaylists(5).catch(() => []);
        const existingNames = new Set(store.getState().playlists.map((p) => p.name));
        for (const pl of pls.slice(0, 3)) {
          const tracks = await importYouTubePlaylist(pl.id, '', 25).catch(() => []);
          if (tracks.length) {
            store.addTracks(tracks);
            const targetName = `YouTube: ${pl.name}`;
            if (!existingNames.has(targetName)) {
              store.createPlaylist(targetName, pl.description, tracks.map((t) => t.id));
              existingNames.add(targetName);
            }
            total += tracks.length;
          }
        }
        showToast(`Sincronizadas ${total} pistas desde tu cuenta de YouTube.`, 'success');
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
