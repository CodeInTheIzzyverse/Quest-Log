param(
  [int]$PollIntervalSeconds = 30,
  [switch]$TestOnce
)

$ErrorActionPreference = "SilentlyContinue"

# Single-instance mutex so no duplicate notification daemons ever run
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\QuestLogNotificationDaemon", [ref]$createdNew)
if (-not $createdNew) {
  Write-Output "QuestLog Notification Daemon ya esta en ejecucion."
  exit 0
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$IconPath = Join-Path $ProjectRoot "scripts\questlog.ico"
$ApiBase = "http://127.0.0.1:3001/api"
$AppUrl = "http://127.0.0.1:3000/"

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
if (Test-Path $IconPath) {
  $notifyIcon.Icon = New-Object System.Drawing.Icon($IconPath)
} else {
  $notifyIcon.Icon = [System.Drawing.SystemIcons]::Information
}
$notifyIcon.Text = "QuestLog - Servicio de Notificaciones Local"
$notifyIcon.Visible = $true

function Show-QuestLogNotification {
  param(
    [string]$Title,
    [string]$Message,
    [bool]$PlaySound = $true
  )
  $notifyIcon.BalloonTipTitle = $Title
  $notifyIcon.BalloonTipText = $(if ($Message) { $Message } else { "Recordatorio de QuestLog" })
  $notifyIcon.BalloonTipIcon = [System.Windows.Forms.ToolTipIcon]::Info
  $notifyIcon.ShowBalloonTip(7000)
  if ($PlaySound) {
    [System.Media.SystemSounds]::Asterisk.Play()
  }
}

function Poll-DueReminders {
  try {
    $settings = $null
    try {
      $settings = Invoke-RestMethod -Uri "$ApiBase/settings" -Method Get -TimeoutSec 3
    } catch {}

    $soundsEnabled = $true
    if ($settings -and ($settings.soundsEnabled -eq $false)) {
      $soundsEnabled = $false
    }

    $due = Invoke-RestMethod -Uri "$ApiBase/reminders/due" -Method Get -TimeoutSec 3
    if ($due) {
      foreach ($rem in $due) {
        Show-QuestLogNotification -Title ("QuestLog: " + $rem.title) -Message $rem.description -PlaySound $soundsEnabled
        # Mark as triggered on backend to prevent duplicate notifications
        $body = @{ lastTriggeredAt = (Get-Date).ToUniversalTime().ToString("o") } | ConvertTo-Json
        try {
          Invoke-RestMethod -Uri ("$ApiBase/reminders/" + $rem.id) -Method Patch -ContentType "application/json" -Body $body -TimeoutSec 3 | Out-Null
        } catch {}
      }
    }
  } catch {
    # Backend may be temporarily stopped; stay silent and retry on next tick
  }
}

if ($TestOnce) {
  Poll-DueReminders
  $notifyIcon.Visible = $false
  $notifyIcon.Dispose()
  $mutex.ReleaseMutex()
  $mutex.Dispose()
  Write-Output "DAEMON_TEST_OK"
  exit 0
}

# Context menu for System Tray
$menu = New-Object System.Windows.Forms.ContextMenuStrip

$openItem = $menu.Items.Add("Abrir QuestLog")
$openItem.Add_Click({ Start-Process $AppUrl })

$testItem = $menu.Items.Add("Probar notificacion")
$testItem.Add_Click({
  Show-QuestLogNotification -Title "QuestLog Activo" -Message "Las notificaciones nativas de Windows estan funcionando." -PlaySound $true
})

$menu.Items.Add("-") | Out-Null

$exitItem = $menu.Items.Add("Detener notificaciones")
$exitItem.Add_Click({
  $timer.Stop()
  $notifyIcon.Visible = $false
  $notifyIcon.Dispose()
  [System.Windows.Forms.Application]::Exit()
})

$notifyIcon.ContextMenuStrip = $menu
$notifyIcon.Add_DoubleClick({ Start-Process $AppUrl })

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = [Math]::Max(5, $PollIntervalSeconds) * 1000
$timer.Add_Tick({ Poll-DueReminders })
$timer.Start()

# Initial check shortly after launch
Poll-DueReminders

try {
  [System.Windows.Forms.Application]::Run()
} finally {
  $timer.Stop()
  $timer.Dispose()
  $notifyIcon.Visible = $false
  $notifyIcon.Dispose()
  try { $mutex.ReleaseMutex() } catch {}
  $mutex.Dispose()
}
