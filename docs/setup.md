# Guía de Instalación y Configuración en Windows — QuestLog

## 1. Requisitos del Sistema

- Windows 10 u 11 (64 bits)
- Node.js v20+ (`node -v`)
- pnpm v9+ (`pnpm -v`)
- PowerShell 5.1+ (incluido en Windows)

## 2. Instalación Automática

Abre una terminal en `E:\PersonalAccount\Work\Izzyverse\Projects\QuestLog` y ejecuta:

```bat
scripts\install.bat
```

Este script ejecuta:
1. `pnpm install` para instalar todas las dependencias del monorepo (incluyendo las fuentes locales `@fontsource/tomorrow`, `@fontsource/silkscreen`, `@fontsource/manrope` y `@fontsource/mr-dafoe`).
2. `pnpm build` para compilar `@questlog/shared`, `@questlog/backend` y `@questlog/frontend`.
3. `node scripts/generate-icon.mjs` para generar el icono personalizado `scripts/questlog.ico` y el favicon.
4. `scripts/create-shortcut.ps1` para registrar **QuestLog** en el Menú Inicio de Windows.

## 3. Ejecución y Detención

- **Iniciar:** Haz doble clic en `scripts\start.bat` o busca **QuestLog** en el Menú Inicio. La aplicación abrirá automáticamente `http://127.0.0.1:3000/`.
- **Detener:** Ejecuta `scripts\stop.bat`. Solo se detienen los procesos de QuestLog registrados en `.questlog-runtime\pids.json`.

## 4. Configuración del Primer Inicio

La primera vez que abras `http://127.0.0.1:3000/`, aparecerá el **Asistente de Configuración Inicial**:
1. Haz clic en **Explorar** para abrir el selector nativo de carpetas de Windows, o escribe manualmente una ruta (por ejemplo `E:\PersonalAccount\QuestLog\Data`).
2. Pulsa **Validar** para comprobar permisos de escritura y espacio en disco.
3. Pulsa **Confirmar e inicializar QuestLog**.

QuestLog guardará únicamente la ruta seleccionada en `%LOCALAPPDATA%\QuestLog\questlog.config.json` y creará toda la estructura de archivos JSON en la carpeta elegida.

## 5. Ejecución de Pruebas Automatizadas

```powershell
pnpm test
```

Las pruebas usan un directorio temporal aislado y la variable `QUESTLOG_CONFIG_PATH` para no alterar tu configuración real en `%LOCALAPPDATA%`.
