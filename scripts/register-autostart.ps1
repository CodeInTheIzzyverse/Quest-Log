$ErrorActionPreference = "Stop"

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$DaemonScript = Join-Path $ProjectRoot "scripts\notification-daemon.ps1"
$IconPath = Join-Path $ProjectRoot "scripts\questlog.ico"
$StartupDir = [Environment]::GetFolderPath("Startup")
$ShortcutPath = Join-Path $StartupDir "QuestLog-Notifications.lnk"

$WshShell = New-Object -ComObject WScript.Shell
$sc = $WshShell.CreateShortcut($ShortcutPath)
$sc.TargetPath = "powershell.exe"
$sc.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$DaemonScript`""
$sc.WorkingDirectory = $ProjectRoot
if (Test-Path $IconPath) {
  $sc.IconLocation = "$IconPath,0"
}
$sc.Description = "QuestLog - Servicio local de notificaciones nativas de Windows"
$sc.Save()

Write-Host "[OK] Auto-inicio registrado en: $ShortcutPath"
Write-Host "El servicio de notificaciones se iniciara automaticamente con Windows (sin requerir Chrome abierto)."
