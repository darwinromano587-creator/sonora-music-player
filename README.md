# Sonora — Reproductor de Música Unificado Sin Publicidad

**Sonora** es una aplicación web de música en español diseñada sin anuncios propios, sin rastreadores y sin distracciones. Al abrir **Inicio**, carga automáticamente un repertorio completo listo para reproducir:

1. **Tendencias Ahora y Repertorio por Género (Audius · 0 anuncios):** canciones completas de artistas independientes en géneros como *Latino*, *Pop*, *Electrónica*, *Hip-Hop*, *Lo-Fi*, *Rock*, *Jazz* y *Ambient*, cargadas automáticamente al abrir la app.
2. **Radios Libres Sin Comerciales:** 8 emisoras curadas sostenidas por oyentes (SomaFM y Radio Paradise) y buscador en vivo mediante **Radio Browser**.
3. **Sesiones de Estudio integradas:** 6 pistas instrumentales sintetizadas en tiempo real con Web Audio API.
4. **Tu Biblioteca Local:** archivos `MP3`, `FLAC`, `WAV`, `OGG`, `M4A`, `AAC` guardados de forma privada en tu navegador (IndexedDB), 100% libres de anuncios y sin conexión.
5. **YouTube (sin necesidad de Premium):** inicio de sesión directo y reproducción oficial mediante **YouTube IFrame Player API**.
6. **Spotify (Modo Free oficial + Sincronización automática PKCE):** inicio directo en **Spotify Web** para enlaces embebidos sin Premium, y sincronización automática de favoritos y playlists al conectar con OAuth 2.0 PKCE.

---

## Instalar e Iniciar en tu PC

Requiere **Node.js 20 o superior** (disponible en [nodejs.org](https://nodejs.org)). No necesita instalar paquetes externos (`npm install` no hace falta).

### Opción rápida con doble clic (sin usar comandos)
- **Windows:** haz doble clic en `Iniciar-Sonora.bat`.
- **macOS:** haz doble clic en `Iniciar-Sonora.command`.
- **Linux:** ejecuta `./iniciar-sonora.sh`.

El lanzador inicia el servidor local y abre automáticamente `http://127.0.0.1:5173` en tu navegador.

### Opción desde terminal
```bash
npm run dev
```
Luego abre `http://127.0.0.1:5173`.

### Instalar como aplicación de escritorio (ventana propia)
Con Sonora abierta en Chrome o Edge:
- Pulsa el botón **Instalar en tu PC** (en la barra lateral izquierda cuando esté disponible) o usa el icono **Instalar** en la barra de direcciones del navegador.

---

## Conectar Spotify y YouTube en 1 Clic

- **Inicio directo de sesión:** desde el modal **Conectar** puedes abrir directamente las páginas oficiales de inicio de sesión de **Spotify Web** y **YouTube** en 1 clic.
- **Sincronización automática de playlists de Spotify (PKCE):**
  1. Crea una app en [Spotify Developer Dashboard](https://developer.spotify.com/dashboard/create) y agrega `http://127.0.0.1:5173/callback` en **Redirect URIs**.
  2. Guarda tu **Client ID** una vez dentro de **Conectar** (o en un archivo opcional `sonora.config.json` / variables de entorno `SPOTIFY_CLIENT_ID` y `YOUTUBE_API_KEY`).
  3. A partir de ese momento, pulsar **Spotify** o **Conectar Spotify** te lleva directamente a la pantalla de acceso de Spotify y, al volver, importa tus playlists y favoritos automáticamente.

Ejemplo opcional de `sonora.config.json` (ignorado por Git):
```json
{
  "spotifyClientId": "TU_SPOTIFY_CLIENT_ID",
  "youtubeApiKey": "TU_YOUTUBE_API_KEY"
}
```
