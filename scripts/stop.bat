@echo off
setlocal
chcp 65001 >nul

set "PROJECT_ROOT=%~dp0.."
for %%I in ("%PROJECT_ROOT%") do set "PROJECT_ROOT=%%~fI"
set "PIDS_FILE=%PROJECT_ROOT%\.questlog-runtime\pids.json"

echo ========================================================
echo   QuestLog - Deteniendo servicios propios de QuestLog
echo ========================================================

if not exist "%PIDS_FILE%" (
  echo [INFO] No se encontro archivo de procesos activos de QuestLog ^(.questlog-runtime\pids.json^).
  echo [INFO] No se cerrara ningun proceso de Node.js ajeno a QuestLog.
  exit /b 0
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$file = '%PIDS_FILE%';" ^
  "$data = Get-Content -Raw -Path $file | ConvertFrom-Json;" ^
  "foreach ($procId in @($data.backendPid, $data.frontendPid, $data.daemonPid)) {" ^
  "  if ($procId) {" ^
  "    Write-Host ('[INFO] Deteniendo arbol de proceso QuestLog PID ' + $procId + '...');" ^
  "    & taskkill /PID $procId /T /F 2>$null | Out-Null;" ^
  "  }" ^
  "}" ^
  "Remove-Item -Path $file -Force -ErrorAction SilentlyContinue;"

echo [OK] Servicios de QuestLog detenidos correctamente.
exit /b 0
