const RADIO_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

const FALLBACK_COVERS = [
  '/covers/cover_amber_vinyl.png',
  '/covers/cover_midnight_keys.png',
  '/covers/cover_coastal_tape.png',
  '/covers/cover_botanical_dub.png',
  '/covers/cover_nordic_ambient.png',
  '/covers/cover_analog_pulse.png',
];

async function fetchRadioMirror(path) {
  let lastError = null;
  for (const base of RADIO_MIRRORS) {
    try {
      const resp = await fetch(`${base}${path}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5500),
      });
      if (!resp.ok) {
        lastError = new Error(`Radio Browser respondió ${resp.status}`);
        continue;
      }
      const data = await resp.json();
      if (Array.isArray(data)) return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('No se pudo conectar con Radio Browser.');
}

export function normalizeRadioStation(st, idx = 0) {
  const streamUrl = st?.url_resolved || st?.url || '';
  if (!streamUrl.startsWith('https://')) return null;

  const tags = (st.tags || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ');
  const metaParts = [st.country, tags].filter(Boolean);

  return {
    id: `radio-${st.stationuuid || idx}`,
    title: (st.name || 'Emisora en vivo').trim(),
    artist: metaParts.join(' · ') || 'Radio en vivo',
    album: 'Radio Browser',
    genre: tags || 'Radio',
    duration: 0,
    isLive: true,
    source: 'radio',
    streamUrl,
    cover:
      st.favicon && st.favicon.startsWith('https://')
        ? st.favicon
        : FALLBACK_COVERS[idx % FALLBACK_COVERS.length],
  };
}

export async function searchRadioStations(query, limit = 15) {
  const q = (query || '').trim();
  if (!q) return [];
  const params = new URLSearchParams({
    name: q,
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    is_https: 'true',
    limit: String(limit),
  });
  const rows = await fetchRadioMirror(`/json/stations/search?${params.toString()}`);
  return rows.map((st, idx) => normalizeRadioStation(st, idx)).filter(Boolean);
}

export async function getRadioStationsByTag(tag, limit = 15) {
  const cleanTag = (tag || '').trim();
  if (!cleanTag) return [];
  const params = new URLSearchParams({
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    is_https: 'true',
    limit: String(limit),
  });
  const rows = await fetchRadioMirror(
    `/json/stations/bytag/${encodeURIComponent(cleanTag)}?${params.toString()}`
  );
  return rows.map((st, idx) => normalizeRadioStation(st, idx)).filter(Boolean);
}
