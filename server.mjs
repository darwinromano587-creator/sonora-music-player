import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
};

const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

const SPOTIFY_ALLOWED_HOSTS = new Set([
  'open.spotify.com',
]);

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function validateServiceUrl(rawUrl, allowedHosts) {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 1024) {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!allowedHosts.has(hostname)) {
    return null;
  }
  return parsed.toString();
}

async function handleOEmbedProxy(reqUrl, res, service) {
  const targetRaw = reqUrl.searchParams.get('url');
  const allowedHosts = service === 'youtube' ? YOUTUBE_ALLOWED_HOSTS : SPOTIFY_ALLOWED_HOSTS;
  const validatedUrl = validateServiceUrl(targetRaw, allowedHosts);

  if (!validatedUrl) {
    sendJson(res, 400, {
      error: `URL inválida o no permitida para ${service === 'youtube' ? 'YouTube' : 'Spotify'}.`,
    });
    return;
  }

  const endpoint =
    service === 'youtube'
      ? `https://www.youtube.com/oembed?url=${encodeURIComponent(validatedUrl)}&format=json`
      : `https://open.spotify.com/oembed?url=${encodeURIComponent(validatedUrl)}`;

  try {
    const response = await fetch(endpoint, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SonoraMusicPlayer/1.0',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      sendJson(res, 502, {
        error: `No se pudieron obtener metadatos oficiales (${response.status}).`,
      });
      return;
    }

    const data = await response.json();
    sendJson(res, 200, data);
  } catch (err) {
    sendJson(res, 502, {
      error: 'Error de red al consultar metadatos oficiales.',
      detail: err instanceof Error ? err.message : 'Unknown error',
    });
  }
}

async function serveStatic(reqPath, res) {
  const decodedPath = decodeURIComponent(reqPath);
  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  let resolvedPath = path.resolve(PUBLIC_DIR, relativePath);

  // Strict path traversal guard
  if (resolvedPath !== PUBLIC_DIR && !resolvedPath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let stat;
  try {
    stat = await fs.stat(resolvedPath);
    if (stat.isDirectory()) {
      resolvedPath = path.join(resolvedPath, 'index.html');
      stat = await fs.stat(resolvedPath);
    }
  } catch {
    stat = null;
  }

  // SPA fallback for /callback or client routes without file extensions
  if (!stat) {
    const ext = path.extname(resolvedPath);
    if (decodedPath === '/callback' || !ext) {
      resolvedPath = path.join(PUBLIC_DIR, 'index.html');
      try {
        stat = await fs.stat(resolvedPath);
      } catch {
        stat = null;
      }
    }
  }

  if (!stat || !stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(resolvedPath).toLowerCase();
  const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl =
    ['.html', '.css', '.js', '.mjs', '.webmanifest'].includes(ext) ? 'no-store' : 'public, max-age=3600';

  const content = await fs.readFile(resolvedPath);
  res.writeHead(200, {
    'Content-Type': mimeType,
    'Content-Length': content.length,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || `localhost:${PORT}`;
    const reqUrl = new URL(req.url || '/', `http://${host}`);
    const pathname = reqUrl.pathname;

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }

    if (pathname === '/api/health') {
      sendJson(res, 200, { ok: true, app: 'Sonora', ads: false });
      return;
    }

    if (pathname === '/api/config') {
      let fileConfig = {};
      try {
        const raw = await fs.readFile(path.join(__dirname, 'sonora.config.json'), 'utf8');
        fileConfig = JSON.parse(raw) || {};
      } catch {
        // Optional config file does not exist
      }
      sendJson(res, 200, {
        spotifyClientId: String(process.env.SPOTIFY_CLIENT_ID || fileConfig.spotifyClientId || '').trim(),
        youtubeClientId: String(process.env.YOUTUBE_CLIENT_ID || fileConfig.youtubeClientId || '').trim(),
        youtubeApiKey: String(process.env.YOUTUBE_API_KEY || fileConfig.youtubeApiKey || '').trim(),
      });
      return;
    }

    if (pathname === '/api/oembed/youtube') {
      await handleOEmbedProxy(reqUrl, res, 'youtube');
      return;
    }

    if (pathname === '/api/oembed/spotify') {
      await handleOEmbedProxy(reqUrl, res, 'spotify');
      return;
    }

    await serveStatic(pathname, res);
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Internal Server Error' });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Sonora server listening at http://${HOST}:${PORT}`);
});
