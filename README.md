# Sonora — Reproductor de Música Unificado Sin Publicidad

**Sonora** es una aplicación web de música en español diseñada sin anuncios propios, sin rastreadores y sin distracciones. Al abrir **Inicio**, carga automáticamente un repertorio completo listo para reproducir:

1. **Tendencias Ahora y Repertorio por Género (Audius · 0 anuncios):** canciones completas de artistas independientes en géneros como *Latino*, *Pop*, *Electrónica*, *Hip-Hop*, *Lo-Fi*, *Rock*, *Jazz* y *Ambient*, cargadas automáticamente al abrir la app.
2. **Radios Libres Sin Comerciales:** 8 emisoras curadas sostenidas por oyentes (SomaFM y Radio Paradise) y buscador en vivo mediante **Radio Browser**.
3. **Sesiones de Estudio integradas:** 6 pistas instrumentales sintetizadas en tiempo real con Web Audio API.
4. **Tu Biblioteca Local:** archivos `MP3`, `FLAC`, `WAV`, `OGG`, `M4A`, `AAC` guardados de forma privada en tu navegador (IndexedDB), 100% libres de anuncios y sin conexión.
5. **YouTube (Google OAuth 2.0 + IFrame Player API):** conecta tu cuenta de Google/YouTube para importar automáticamente tus videos marcados con Me gusta y tus playlists, o pega cualquier enlace directo.
6. **Spotify (OAuth 2.0 PKCE + Modo Free oficial + Web Playback SDK):** conecta tu cuenta de Spotify para importar automáticamente tus favoritos y playlists (con reproducción embebida oficial en cuentas Free y SDK completo en Spotify Premium).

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

## Conectar Spotify y YouTube (Configuración OAuth de 1 sola vez)

Por seguridad de las plataformas, una aplicación que corre en tu propia computadora necesita un `Client ID` propio para que Spotify y Google devuelvan tu sesión a Sonora automáticamente. Una vez guardado ese ID (o puesto en `sonora.config.json`), iniciar sesión y sincronizar tus playlists será en 1 clic:

### 1. Spotify (OAuth 2.0 PKCE)
1. Abre `http://127.0.0.1:5173` en tu navegador *(Spotify exige `127.0.0.1`, no `localhost`)*.
2. Crea una app en [Spotify Developer Dashboard](https://developer.spotify.com/dashboard/create), marca **Web API** y **Web Playback SDK**, y agrega en **Redirect URIs**:
   ```
   http://127.0.0.1:5173/callback
   ```
3. Entra a **Settings → User Management** en tu app de Spotify y agrega tu nombre junto con el correo exacto de tu cuenta de Spotify.
4. Copia tu **Client ID**, abre **Conectar** en Sonora, pégalo y pulsa **Conectar con Spotify →**.

> **Nota sobre Spotify 2026 (Error 403):** Desde febrero de 2026, Spotify exige que la cuenta dueña de la app en Modo Desarrollo tenga **Spotify Premium** para usar la Web API (búsqueda por texto e importación de favoritos/playlists). Si usas **Spotify Free**, no conectes OAuth: pega cualquier enlace de `open.spotify.com` (canción, álbum o playlist) en **Buscar y Agregar** para usar el reproductor oficial embebido sin error `403`.

### 2. YouTube (Google OAuth 2.0)
1. En [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials), habilita **YouTube Data API v3** y crea un **ID de cliente de OAuth** (*Aplicación web*).
2. Agrega en **URI de redireccionamiento autorizados**:
   ```
   http://127.0.0.1:5173/callback
   ```
   *(También puedes agregar `http://localhost:5173/callback` si prefieres abrir con `localhost`).*
3. Copia tu **Client ID** en **Conectar** y pulsa **Conectar con YouTube (Google) →**. Al volver, Sonora importará automáticamente tus videos con Me gusta y tus playlists de YouTube.

### Configuración opcional persistente (`sonora.config.json`)
Puedes crear un archivo `sonora.config.json` en la raíz (ignorado por Git) o definir variables de entorno `SPOTIFY_CLIENT_ID`, `YOUTUBE_CLIENT_ID` y `YOUTUBE_API_KEY`:
```json
{
  "spotifyClientId": "TU_SPOTIFY_CLIENT_ID",
  "youtubeClientId": "TU_GOOGLE_OAUTH_CLIENT_ID",
  "youtubeApiKey": "OPCIONAL_YOUTUBE_API_KEY"
}
```
