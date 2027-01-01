param(
  [string]$InitialPath = ""
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()

$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$owner.Width = 1
$owner.Height = 1
$owner.Opacity = 0
$owner.ShowInTaskbar = $false

$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = "Selecciona la carpeta donde QuestLog guardara tus datos"
$dialog.ShowNewFolderButton = $true
$dialog.UseDescriptionForTitle = $true
$dialog.AutoUpgradeEnabled = $true

if ($InitialPath -and (Test-Path -LiteralPath $InitialPath -PathType Container)) {
  $dialog.SelectedPath = $InitialPath
}

try {
  $owner.Show()
  $owner.Activate()
  $owner.BringToFront()
  $result = $dialog.ShowDialog($owner)
  if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $dialog.SelectedPath) {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    Write-Output ("SELECTED:" + $dialog.SelectedPath)
  } else {
    Write-Output "CANCELLED"
  }
} finally {
  $dialog.Dispose()
  $owner.Close()
  $owner.Dispose()
}
