import { store } from '../storage/stateStore.js';
import { engine } from '../player/engine.js';
import { formatTime, icon, renderSourceBadge } from './icons.js';
import { rightPanel } from './rightPanel.js';

export function initPlayerBar() {
  const coverEl = document.getElementById('player-cover');
  const titleEl = document.getElementById('player-title');
  const artistEl = document.getElementById('player-artist');
  const badgeEl = document.getElementById('player-source-badge');
  const favBtn = document.getElementById('btn-player-favorite');
  const shuffleBtn = document.getElementById('btn-shuffle');
  const prevBtn = document.getElementById('btn-prev');
  const playBtn = document.getElementById('btn-play-pause');
  const nextBtn = document.getElementById('btn-next');
  const repeatBtn = document.getElementById('btn-repeat');
  const seekBar = document.getElementById('seek-bar');
  const timeCurrent = document.getElementById('time-current');
  const timeTotal = document.getElementById('time-total');
  const eqBtn = document.getElementById('btn-shortcut-eq');
  const panelBtn = document.getElementById('btn-toggle-right-panel');
  const muteBtn = document.getElementById('btn-mute');
  const volumeBar = document.getElementById('volume-bar');

  let isScrubbing = false;

  function renderMeta() {
    const track = engine.currentTrack || store.getState().tracks[0];
    if (!track) return;
    if (coverEl) {
      coverEl.src = track.cover || '/covers/cover_amber_vinyl.png';
      coverEl.alt = track.title;
    }
    if (titleEl) titleEl.textContent = track.title;
    if (artistEl) artistEl.textContent = track.artist;
    if (badgeEl) badgeEl.innerHTML = renderSourceBadge(track.source);

    const fav = store.isFavorite(track.id);
    if (favBtn) {
      favBtn.innerHTML = icon(fav ? 'heartFilled' : 'heart');
      favBtn.classList.toggle('is-active', fav);
      favBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
    }
  }

  function renderControls() {
    if (playBtn) {
      playBtn.innerHTML = icon(engine.isPlaying ? 'pause' : 'play');
      playBtn.setAttribute('aria-label', engine.isPlaying ? 'Pausar' : 'Reproducir');
    }
    shuffleBtn?.classList.toggle('is-active', engine.shuffle);
    if (repeatBtn) {
      repeatBtn.classList.toggle('is-active', engine.repeat !== 'off');
      repeatBtn.title =
        engine.repeat === 'one'
          ? 'Repetir pista actual'
          : engine.repeat === 'all'
          ? 'Repetir cola'
          : 'Repetir desactivado';
    }
    if (muteBtn) {
      muteBtn.innerHTML = icon(engine.muted || engine.volume === 0 ? 'mute' : 'volume');
    }
    if (volumeBar && document.activeElement !== volumeBar) {
      volumeBar.value = String(engine.muted ? 0 : Math.round(engine.volume * 100));
    }
  }

  function renderProgress() {
    const isLive = Boolean(engine.currentTrack?.isLive);
    const isEmbed = engine.activeSource === 'spotify' && engine.spotifyEmbedActive;
    const cur = engine.currentTime || 0;
    const dur = engine.duration || engine.currentTrack?.duration || 0;

    if (isLive) {
      if (timeCurrent) timeCurrent.textContent = formatTime(cur);
      if (timeTotal) timeTotal.textContent = 'EN VIVO';
      if (seekBar) {
        seekBar.disabled = true;
        seekBar.max = '100';
        seekBar.value = '100';
      }
      return;
    }

    if (seekBar) {
      seekBar.disabled = isEmbed;
    }
    if (timeCurrent) timeCurrent.textContent = formatTime(cur);
    if (timeTotal) timeTotal.textContent = isEmbed ? 'EMBED' : formatTime(dur);
    if (seekBar && !isScrubbing) {
      seekBar.max = String(Math.max(1, Math.round(dur)));
      seekBar.value = String(Math.min(Math.round(dur), Math.round(cur)));
    }
  }

  favBtn?.addEventListener('click', () => {
    const track = engine.currentTrack || store.getState().tracks[0];
    if (!track) return;
    store.toggleFavorite(track.id);
    renderMeta();
  });

  shuffleBtn?.addEventListener('click', () => engine.toggleShuffle());
  prevBtn?.addEventListener('click', () => engine.prev());
  playBtn?.addEventListener('click', () => engine.togglePlay());
  nextBtn?.addEventListener('click', () => engine.next());
  repeatBtn?.addEventListener('click', () => engine.cycleRepeat());

  seekBar?.addEventListener('pointerdown', () => {
    isScrubbing = true;
  });
  seekBar?.addEventListener('input', () => {
    if (timeCurrent) timeCurrent.textContent = formatTime(Number(seekBar.value));
  });
  seekBar?.addEventListener('change', () => {
    isScrubbing = false;
    engine.seek(Number(seekBar.value));
  });
  window.addEventListener('pointerup', () => {
    isScrubbing = false;
  });

  muteBtn?.addEventListener('click', () => engine.toggleMute());
  volumeBar?.addEventListener('input', () => {
    engine.setVolume(Number(volumeBar.value) / 100);
  });

  eqBtn?.addEventListener('click', () => {
    rightPanel.setOpen(true);
    rightPanel.setTab('eq');
  });

  panelBtn?.addEventListener('click', () => {
    rightPanel.toggleOpen();
  });

  engine.subscribe((_, eventType) => {
    if (eventType === 'progress') {
      renderProgress();
    } else {
      renderMeta();
      renderControls();
      renderProgress();
    }
  });

  store.subscribe((_, reason) => {
    if (reason === 'favorites' || reason === 'tracks') {
      renderMeta();
    }
  });

  renderMeta();
  renderControls();
  renderProgress();
}
