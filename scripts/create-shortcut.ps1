param(
  [switch]$Desktop
)

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$StartBat = Join-Path $ProjectRoot "scripts\start.bat"
$IconPath = Join-Path $ProjectRoot "scripts\questlog.ico"

if (-not (Test-Path $IconPath)) {
  Write-Host "[INFO] Generando icono personalizado de QuestLog..."
  node (Join-Path $ProjectRoot "scripts\generate-icon.mjs")
}

$WshShell = New-Object -ComObject WScript.Shell

# 1. Start Menu Shortcut (Mandatory)
$StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$StartMenuShortcutPath = Join-Path $StartMenuDir "QuestLog.lnk"
$sc = $WshShell.CreateShortcut($StartMenuShortcutPath)
$sc.TargetPath = $StartBat
$sc.WorkingDirectory = $ProjectRoot
$sc.IconLocation = "$IconPath,0"
$sc.Description = "QuestLog - Productividad Academica y Proyectos RPG"
$sc.Save()
Write-Host "[OK] Acceso directo creado en el Menu Inicio: $StartMenuShortcutPath"

# 2. Optional Desktop Shortcut
if ($Desktop) {
  $DesktopDir = [Environment]::GetFolderPath("Desktop")
  $DesktopShortcutPath = Join-Path $DesktopDir "QuestLog.lnk"
  $dsc = $WshShell.CreateShortcut($DesktopShortcutPath)
  $dsc.TargetPath = $StartBat
  $dsc.WorkingDirectory = $ProjectRoot
  $dsc.IconLocation = "$IconPath,0"
  $dsc.Description = "QuestLog - Productividad Academica y Proyectos RPG"
  $dsc.Save()
  Write-Host "[OK] Acceso directo creado en el Escritorio: $DesktopShortcutPath"
}

Write-Host ""
Write-Host "Para anclar QuestLog a la barra de tareas de Windows:"
Write-Host "  1. Abre el Menu Inicio y busca 'QuestLog'."
Write-Host "  2. Haz clic derecho sobre 'QuestLog' -> 'Anclar a la barra de tareas'."
