@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo [Sonora] Node.js no esta instalado en este equipo.
  echo Descarga e instala Node.js LTS desde https://nodejs.org y vuelve a abrir este archivo.
  echo.
  pause
  exit /b 1
)

echo.
echo Iniciando Sonora en http://127.0.0.1:5173 ...
echo Cierra esta ventana cuando quieras detener la aplicacion.
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:5173"
node server.mjs
pause
