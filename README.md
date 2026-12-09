# Sonora — Reproductor de Música Unificado Sin Publicidad

**Sonora** es una aplicación web de música en español diseñada sin anuncios propios, sin rastreadores y sin distracciones. Permite escuchar en una sola mesa de sonido:

1. **Sesiones de Estudio integradas** (6 pistas instrumentales sintetizadas en tiempo real con Web Audio API, listas para escuchar desde el primer segundo).
2. **Tu Biblioteca Local** (`MP3`, `FLAC`, `WAV`, `OGG`, `M4A`, `AAC`) almacenada de forma privada en tu navegador con IndexedDB.
3. **YouTube** mediante la **API oficial YouTube IFrame Player** y búsqueda opcional con **YouTube Data API v3**.
4. **Spotify** mediante autenticación oficial **OAuth 2.0 PKCE**, **Spotify Web API** y **Spotify Web Playback SDK**.

---

## Características Principales

- **Cero publicidad propia:** La interfaz de Sonora no contiene banners, popups comerciales ni telemetría.
- **Instalable como aplicación (PWA):** Incluye manifiesto, Service Worker y botón **Instalar en tu PC** para abrirla en ventana independiente en Windows, macOS, Linux o móvil.
- **Ecualizador de 5 bandas y Visualizador en vivo:** Procesamiento real mediante Web Audio API (`60Hz`, `230Hz`, `910Hz`, `3.6kHz`, `14kHz`) con 6 presets (`Plano`, `Graves`, `Vocal`, `Acústico`, `Electrónica`, `Nocturno`) y analizador de espectro en `<canvas>`.
- **Playlists unificadas:** Crea listas que mezclan canciones de Spotify, videos musicales de YouTube y archivos locales en la misma cola de reproducción.
- **Temporizador de apagado (Sleep Timer):** Pausa automática tras 15, 30, 45 o 60 minutos.
- **Atajos de teclado:** `Espacio` (reproducir/pausar), `←`/`→` (retroceder/avanzar 5s), `Shift+N`/`Shift+P` (siguiente/anterior), `M` (silenciar), `Q` (abrir/cerrar panel lateral).
- **Tema Oscuro (Studio Obsidian) y Tema Claro (Daylight Alabaster).**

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
- Así tendrás el icono de Sonora en tu escritorio o menú de aplicaciones para abrirlo como app independiente. *(Nota: mantén abierto el lanzador o `npm run dev` en segundo plano para servir la app local).*

---

## Conectar tus Cuentas Oficiales

### 1. Spotify (OAuth 2.0 PKCE + Web Playback SDK)
1. Ingresa al [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) y crea una aplicación.
2. En **Redirect URIs**, añade exactamente:
   ```
   http://127.0.0.1:5173/callback
   ```
   *(Nota: Spotify requiere `127.0.0.1` en lugar de `localhost` para desarrollo local HTTP, o el dominio HTTPS donde despliegues Sonora).*
3. Activa la casilla **Web Playback SDK** en los permisos de la app.
4. Copia tu **Client ID**, abre **Conectar** dentro de Sonora, pégalo y pulsa **Conectar con Spotify**.

### 2. YouTube (Enlaces Directos y Data API v3)
- **Enlaces directos:** No necesitas clave. Pega cualquier enlace de `youtube.com/watch?v=...` o `youtu.be/...` en **Buscar y Agregar**.
- **Búsqueda por texto e importación de playlists:**
  1. Crea un proyecto en [Google Cloud Console](https://console.cloud.google.com/).
  2. Habilita **YouTube Data API v3**.
  3. Genera una **API Key** y guárdala en **Conectar** dentro de Sonora.

---

## Aviso sobre Reproducción Sin Anuncios en Plataformas Oficiales

Sonora respeta íntegramente los términos de servicio de Spotify y YouTube y no utiliza bloqueadores, proxies ni extractores no oficiales:

- **Archivos locales y Sesiones de Estudio:** Reproducción **100% libre de anuncios** sin suscripción.
- **Spotify:** La reproducción completa de pistas desde el navegador mediante el SDK oficial requiere una cuenta **Spotify Premium**.
- **YouTube:** Sonora reproduce mediante el reproductor oficial embebido de YouTube; para evitar anuncios de la plataforma de YouTube, es necesario tener sesión iniciada con **YouTube Premium** en el navegador.
