@echo off
setlocal
chcp 65001 >nul

set "PROJECT_ROOT=%~dp0.."
for %%I in ("%PROJECT_ROOT%") do set "PROJECT_ROOT=%%~fI"
cd /d "%PROJECT_ROOT%"

echo ========================================================
echo   QuestLog - Instalador local para Windows
echo ========================================================

call pnpm install
if errorlevel 1 exit /b 1

call pnpm build
if errorlevel 1 exit /b 1

node scripts\generate-icon.mjs
if errorlevel 1 exit /b 1

powershell -NoProfile -ExecutionPolicy Bypass -File scripts\create-shortcut.ps1
if errorlevel 1 exit /b 1

echo [OK] Instalacion completada. Ejecuta scripts\start.bat o abre QuestLog desde el Menu Inicio.
exit /b 0
