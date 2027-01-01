@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul

set "PROJECT_ROOT=%~dp0.."
for %%I in ("%PROJECT_ROOT%") do set "PROJECT_ROOT=%%~fI"
cd /d "%PROJECT_ROOT%"

echo ========================================================
echo   QuestLog - Iniciando aplicacion local-first
echo ========================================================

:: 1. Verify Node.js
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js no esta instalado o no esta en el PATH.
  echo Instala Node.js v20+ desde https://nodejs.org/
  pause
  exit /b 1
)

:: 2. Verify pnpm
where pnpm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] pnpm no esta instalado o no esta en el PATH.
  echo Ejecuta: npm install -g pnpm
  pause
  exit /b 1
)

:: 3. Check project dependencies
if not exist "%PROJECT_ROOT%\node_modules" (
  echo [INFO] Instalando dependencias del workspace...
  call pnpm install
  if errorlevel 1 (
    echo [ERROR] Fallo la instalacion de dependencias.
    pause
    exit /b 1
  )
)

:: 4. Check application configuration & detect first-run setup
set "CONFIG_FILE=%LOCALAPPDATA%\QuestLog\questlog.config.json"
if exist "%CONFIG_FILE%" (
  echo [INFO] Configuracion detectada en: %CONFIG_FILE%
) else (
  echo [INFO] Primera ejecucion detectada. Al abrir el navegador veras el asistente para elegir tu directorio de datos.
)

:: 5. Check if QuestLog is already running (avoid duplicate browser tabs / duplicate servers)
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3001/api/health' -TimeoutSec 2; $f = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/' -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $f.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel% equ 0 (
  echo [INFO] QuestLog ya se encuentra en ejecucion en http://127.0.0.1:3000/
  echo [INFO] No se abrira una pestana duplicada. Usa http://127.0.0.1:3000/ en tu navegador.
  exit /b 0
)

:: Build shared & backend if dist missing
if not exist "%PROJECT_ROOT%\shared\dist\index.js" (
  echo [INFO] Compilando @questlog/shared...
  call pnpm build:shared
)
if not exist "%PROJECT_ROOT%\apps\backend\dist\main.js" (
  echo [INFO] Compilando @questlog/backend...
  call pnpm build:backend
)

if not exist "%PROJECT_ROOT%\.questlog-runtime" mkdir "%PROJECT_ROOT%\.questlog-runtime"

:: 6 & 7. Start NestJS (127.0.0.1:3001), Next.js (127.0.0.1:3000), and Windows Notification Tray Daemon
echo [INFO] Iniciando backend NestJS en 127.0.0.1:3001...
echo [INFO] Iniciando frontend Next.js en 127.0.0.1:3000...
echo [INFO] Iniciando servicio de notificaciones nativas de Windows...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = '%PROJECT_ROOT%';" ^
  "$rt = Join-Path $root '.questlog-runtime';" ^
  "$be = Start-Process -FilePath 'node' -ArgumentList 'apps/backend/dist/main.js' -WorkingDirectory $root -WindowStyle Minimized -PassThru -RedirectStandardOutput (Join-Path $rt 'backend.out.log') -RedirectStandardError (Join-Path $rt 'backend.err.log');" ^
  "$feCmd = if (Test-Path (Join-Path $root 'apps/frontend/.next/BUILD_ID')) { 'start:frontend' } else { 'dev:frontend' };" ^
  "$fe = Start-Process -FilePath 'cmd.exe' -ArgumentList ('/c pnpm ' + $feCmd) -WorkingDirectory $root -WindowStyle Minimized -PassThru -RedirectStandardOutput (Join-Path $rt 'frontend.out.log') -RedirectStandardError (Join-Path $rt 'frontend.err.log');" ^
  "$daemonScript = Join-Path $root 'scripts\notification-daemon.ps1';" ^
  "$dm = Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', $daemonScript) -WorkingDirectory $root -WindowStyle Hidden -PassThru;" ^
  "$pidsObj = @{ backendPid = $be.Id; frontendPid = $fe.Id; daemonPid = $dm.Id; startedAt = (Get-Date).ToString('o') };" ^
  "$pidsObj | ConvertTo-Json | Set-Content -Path (Join-Path $rt 'pids.json') -Encoding UTF8;"

:: 8. Wait until both services respond
echo [INFO] Esperando a que ambos servicios respondan...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ok = $false;" ^
  "for ($i = 0; $i -lt 45; $i++) {" ^
  "  try {" ^
  "    $b = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3001/api/health' -TimeoutSec 2;" ^
  "    $f = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/' -TimeoutSec 2;" ^
  "    if ($b.StatusCode -eq 200 -and $f.StatusCode -eq 200) { $ok = $true; break }" ^
  "  } catch {}" ^
  "  Start-Sleep -Seconds 1;" ^
  "}" ^
  "if (-not $ok) { exit 1 }"

if errorlevel 1 (
  echo [ERROR] Los servicios tardaron demasiado en responder.
  echo Revisa los registros en .questlog-runtime\backend.err.log y .questlog-runtime\frontend.err.log
  pause
  exit /b 1
)

:: 9. Open browser at http://127.0.0.1:3000/
echo [OK] QuestLog esta listo en http://127.0.0.1:3000/
start "" "http://127.0.0.1:3000/"
exit /b 0
