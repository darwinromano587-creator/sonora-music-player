import { store, EQ_PRESETS } from '../storage/stateStore.js';
import { audioGraph, EQ_BANDS } from '../player/audioGraph.js';
import { engine } from '../player/engine.js';
import { escapeHtml, formatTime, icon, renderSourceBadge } from './icons.js';

class RightPanelController {
  constructor() {
    this.activeTab = 'stage'; // 'stage' | 'queue' | 'eq'
    this.isOpen = true;
    this.rafId = null;
    this.simPhase = 0;
  }

  init() {
    this.panelEl = document.getElementById('right-panel');
    this.tabsEl = document.getElementById('right-panel-tabs');
    this.stagePane = document.getElementById('right-pane-stage');
    this.queuePane = document.getElementById('right-pane-queue');
    this.eqPane = document.getElementById('right-pane-eq');
    this.ytDockWrap = document.getElementById('yt-dock-wrap');
    this.spotifyDockWrap = document.getElementById('spotify-dock-wrap');
    this.stageArtWrap = document.getElementById('stage-artwork-wrap');
    this.visualizerWrap = document.getElementById('stage-visualizer-wrap');
    this.canvas = document.getElementById('audio-visualizer');

    this.tabsEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-right-tab]');
      if (!btn) return;
      this.setTab(btn.getAttribute('data-right-tab'));
    });

    document.getElementById('btn-close-right-mobile')?.addEventListener('click', () => {
      this.setOpen(false);
    });

    engine.subscribe((_, eventType) => {
      if (eventType === 'trackChange' && engine.activeSource === 'youtube') {
        this.setOpen(true);
        this.setTab('stage');
      }
      if (eventType === 'embedMode' && engine.spotifyEmbedActive) {
        this.setOpen(true);
        this.setTab('stage');
      }
      if (['state', 'trackChange', 'queue', 'sleepTimer', 'embedMode'].includes(eventType)) {
        this.render();
      }
    });

    store.subscribe(() => {
      this.renderEqPane();
    });

    window.addEventListener('resize', () => this._resizeCanvas());

    this.setOpen(window.innerWidth > 1040);
    this.render();
    this._startVisualizerLoop();
  }

  setOpen(open) {
    this.isOpen = Boolean(open);
    const shell = document.getElementById('app-shell');
    if (shell) {
      shell.setAttribute('data-right-open', this.isOpen ? 'true' : 'false');
    }
    const toggleBtn = document.getElementById('btn-toggle-right-panel');
    toggleBtn?.classList.toggle('is-active', this.isOpen);
  }

  toggleOpen() {
    this.setOpen(!this.isOpen);
  }

  setTab(tab) {
    if (!['stage', 'queue', 'eq'].includes(tab)) return;
    this.activeTab = tab;
    this.renderTabsAndPanes();
  }

  render() {
    this.renderTabsAndPanes();
    this.renderStageMeta();
    this.renderQueuePane();
    this.renderEqPane();
  }

  renderTabsAndPanes() {
    const buttons = this.tabsEl?.querySelectorAll('[data-right-tab]') || [];
    buttons.forEach((btn) => {
      const active = btn.getAttribute('data-right-tab') === this.activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    const isYouTube = engine.activeSource === 'youtube' && Boolean(engine.currentTrack);
    const isSpotifyEmbed =
      engine.activeSource === 'spotify' &&
      Boolean(engine.currentTrack) &&
      engine.adapters.spotify.isEmbedActive();

    // Keep official YouTube IFrame & Spotify Embed visible when active
    this.ytDockWrap?.classList.toggle('is-collapsed', !isYouTube);
    this.spotifyDockWrap?.classList.toggle('is-collapsed', !isSpotifyEmbed);

    if (this.stagePane) this.stagePane.hidden = this.activeTab !== 'stage';
    if (this.queuePane) this.queuePane.hidden = this.activeTab !== 'queue';
    if (this.eqPane) this.eqPane.hidden = this.activeTab !== 'eq';

    const hideStaticStage = isYouTube || isSpotifyEmbed;
    if (this.stageArtWrap) this.stageArtWrap.hidden = hideStaticStage;
    if (this.visualizerWrap) this.visualizerWrap.hidden = hideStaticStage;
  }

  renderStageMeta() {
    const track = engine.currentTrack || store.getState().tracks[0];
    if (!track) return;
    const img = document.getElementById('stage-artwork-img');
    const title = document.getElementById('stage-track-title');
    const artist = document.getElementById('stage-track-artist');
    const badge = document.getElementById('stage-source-badge');

    if (img) {
      img.src = track.cover || '/covers/cover_amber_vinyl.png';
      img.alt = `Portada de ${track.title}`;
    }
    if (title) title.textContent = track.title;
    if (artist) artist.textContent = `${track.artist}${track.album ? ` · ${track.album}` : ''}`;
    if (badge) badge.innerHTML = renderSourceBadge(track.source);
  }

  renderQueuePane() {
    if (!this.queuePane) return;
    const queue = engine.queue || [];
    const currentIdx = engine.queueIndex;

    const itemsHtml = queue.length
      ? queue
          .map((track, idx) => {
            const isCurrent = idx === currentIdx && engine.currentTrack?.id === track.id;
            return `
              <div class="queue-item ${isCurrent ? 'is-current' : ''}">
                <img class="queue-item-thumb" src="${escapeHtml(track.cover)}" alt="" />
                <div class="queue-item-info" data-queue-play="${idx}">
                  <div class="queue-item-title">${escapeHtml(track.title)}</div>
                  <div class="queue-item-artist">${escapeHtml(track.artist)}</div>
                </div>
                ${renderSourceBadge(track.source)}
                <div style="display:flex;align-items:center;gap:2px;">
                  <button type="button" class="icon-btn" style="width:26px;height:26px;" data-queue-up="${idx}" aria-label="Subir" ${idx === 0 ? 'disabled' : ''}>${icon('up')}</button>
                  <button type="button" class="icon-btn" style="width:26px;height:26px;" data-queue-down="${idx}" aria-label="Bajar" ${idx === queue.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
                  <button type="button" class="icon-btn" style="width:26px;height:26px;" data-queue-del="${idx}" aria-label="Quitar de la cola">${icon('x')}</button>
                </div>
              </div>
            `;
          })
          .join('')
      : '<div class="empty-state">La cola está vacía.</div>';

    this.queuePane.innerHTML = `
      <div class="section-header" style="margin-bottom:10px;">
        <h3 class="section-title" style="font-size:14px;">Cola de reproducción</h3>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-clear-queue">Limpiar</button>
      </div>
      <div class="queue-list">${itemsHtml}</div>
    `;

    this.queuePane.querySelector('#btn-clear-queue')?.addEventListener('click', () => {
      engine.clearQueueExceptCurrent();
    });
    this.queuePane.querySelectorAll('[data-queue-play]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-queue-play'));
        const item = engine.queue[idx];
        if (item) engine.playTrack(item);
      });
    });
    this.queuePane.querySelectorAll('[data-queue-up]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-queue-up'));
        engine.moveQueueItem(idx, idx - 1);
      });
    });
    this.queuePane.querySelectorAll('[data-queue-down]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-queue-down'));
        engine.moveQueueItem(idx, idx + 1);
      });
    });
    this.queuePane.querySelectorAll('[data-queue-del]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-queue-del'));
        engine.removeFromQueue(idx);
      });
    });
  }

  renderEqPane() {
    if (!this.eqPane) return;
    const eq = store.getState().eq;
    const sleep = engine.sleepRemainingSec;

    const presetsHtml = Object.entries(EQ_PRESETS)
      .map(
        ([key, cfg]) => `
        <button type="button" class="btn btn-sm ${eq.preset === key ? 'btn-primary' : 'btn-ghost'}" data-eq-preset="${key}">
          ${escapeHtml(cfg.label)}
        </button>
      `
      )
      .join('');

    const fadersHtml = EQ_BANDS.map((band, idx) => {
      const gain = Number(eq.gains[idx] || 0);
      const sign = gain > 0 ? '+' : '';
      return `
        <div class="eq-band">
          <span class="eq-db" id="eq-db-${idx}">${sign}${gain.toFixed(1)}</span>
          <div class="eq-slider-slot">
            <input
              type="range"
              class="eq-range"
              min="-12"
              max="12"
              step="0.5"
              value="${gain}"
              data-eq-band="${idx}"
              aria-label="Banda ${band.label}"
            />
          </div>
          <span class="eq-freq">${band.label}</span>
        </div>
      `;
    }).join('');

    const sleepButtons = [0, 15, 30, 45, 60]
      .map((m) => `<button type="button" class="btn btn-sm btn-ghost" data-sleep-min="${m}">${m === 0 ? 'Off' : `${m}m`}</button>`)
      .join('');

    this.eqPane.innerHTML = `
      <div class="eq-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-weight:700;font-size:14px;">Ecualizador de 5 Bandas</div>
            <div class="section-meta">Activo en Estudio y Audio Local</div>
          </div>
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:12.5px;font-weight:600;">
            <input type="checkbox" id="eq-toggle-enabled" ${eq.enabled ? 'checked' : ''} />
            <span>${eq.enabled ? 'Activo' : 'Bypass'}</span>
          </label>
        </div>

        <div class="eq-preset-grid">${presetsHtml}</div>
        <div class="eq-faders">${fadersHtml}</div>
      </div>

      <div class="eq-card">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="font-weight:700;font-size:14px;">Temporizador de apagado</div>
          <span class="eq-db">${sleep > 0 ? formatTime(sleep) : 'Inactivo'}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${sleepButtons}
        </div>
      </div>
    `;

    this.eqPane.querySelector('#eq-toggle-enabled')?.addEventListener('change', (e) => {
      const enabled = e.target.checked;
      store.updateEq({ enabled });
      audioGraph.setEqEnabled(enabled);
    });

    this.eqPane.querySelectorAll('[data-eq-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-eq-preset');
        const preset = EQ_PRESETS[key];
        if (!preset) return;
        store.updateEq({ preset: key, gains: [...preset.gains], enabled: true });
        audioGraph.setEqEnabled(true);
        audioGraph.setEqBands(preset.gains);
      });
    });

    this.eqPane.querySelectorAll('[data-eq-band]').forEach((slider) => {
      slider.addEventListener('input', (e) => {
        const idx = Number(slider.getAttribute('data-eq-band'));
        const val = Number(e.target.value);
        const gains = [...store.getState().eq.gains];
        gains[idx] = val;
        const readout = this.eqPane.querySelector(`#eq-db-${idx}`);
        if (readout) readout.textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
        audioGraph.setEqBands(gains);
      });
      slider.addEventListener('change', (e) => {
        const idx = Number(slider.getAttribute('data-eq-band'));
        const gains = [...store.getState().eq.gains];
        gains[idx] = Number(e.target.value);
        store.updateEq({ preset: 'custom', gains });
      });
    });

    this.eqPane.querySelectorAll('[data-sleep-min]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.getAttribute('data-sleep-min'));
        engine.setSleepTimer(mins);
      });
    });
  }

  _resizeCanvas() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.canvas.width = Math.round(rect.width * dpr);
      this.canvas.height = Math.round(rect.height * dpr);
    }
  }

  _startVisualizerLoop() {
    const draw = () => {
      this.rafId = requestAnimationFrame(draw);
      if (!this.canvas || this.activeTab !== 'stage' || this.visualizerWrap?.hidden) {
        return;
      }

      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }

      const ctx = this.canvas.getContext('2d');
      if (!ctx) return;

      const styles = getComputedStyle(document.documentElement);
      const accentColor = styles.getPropertyValue('--accent').trim() || '#eb9834';
      const mutedColor = styles.getPropertyValue('--border-strong').trim() || 'rgba(255,255,255,0.14)';

      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      const barCount = 36;
      const gap = Math.max(2 * dpr, w * 0.008);
      const barW = (w - gap * (barCount - 1)) / barCount;

      const freqData = audioGraph.getFrequencyData();
      const hasLiveWebAudio =
        freqData &&
        engine.isPlaying &&
        (engine.activeSource === 'studio' || engine.activeSource === 'local');

      this.simPhase += engine.isPlaying ? 0.065 : 0.012;

      for (let i = 0; i < barCount; i += 1) {
        let level = 0.08;
        if (hasLiveWebAudio) {
          const binIdx = Math.min(freqData.length - 1, Math.floor((i / barCount) * (freqData.length * 0.65)));
          level = Math.max(0.08, freqData[binIdx] / 255);
        } else if (engine.isPlaying) {
          // Gentle ambient motion when external SDK (Spotify) is active
          const wave = Math.sin(this.simPhase + i * 0.42) * 0.5 + 0.5;
          const wave2 = Math.cos(this.simPhase * 1.4 - i * 0.25) * 0.5 + 0.5;
          level = 0.14 + wave * wave2 * 0.58;
        } else {
          level = 0.07 + (Math.sin(this.simPhase + i * 0.35) * 0.5 + 0.5) * 0.06;
        }

        const barH = Math.max(4 * dpr, level * (h - 6 * dpr));
        const x = i * (barW + gap);
        const y = h - barH;
        const r = Math.min(barW / 2, 3 * dpr);

        ctx.fillStyle = engine.isPlaying ? accentColor : mutedColor;
        ctx.globalAlpha = engine.isPlaying ? 0.55 + level * 0.45 : 0.75;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, [r, r, 0, 0]);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    this.rafId = requestAnimationFrame(draw);
  }
}

export const rightPanel = new RightPanelController();
