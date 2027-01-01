$StartupDir = [Environment]::GetFolderPath("Startup")
$ShortcutPath = Join-Path $StartupDir "QuestLog-Notifications.lnk"

if (Test-Path $ShortcutPath) {
  Remove-Item -Path $ShortcutPath -Force
  Write-Host "[OK] Auto-inicio eliminado: $ShortcutPath"
} else {
  Write-Host "[INFO] No habia un acceso directo de auto-inicio registrado."
}
