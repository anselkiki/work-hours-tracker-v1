# Creates a desktop + Start-menu shortcut that opens Work Hours Tracker in its own
# app window (no tabs, no address bar) with the custom icon. Works offline.
$ErrorActionPreference = 'Stop'
$here  = Split-Path -Parent $MyInvocation.MyCommand.Path
$index = Join-Path $here 'index.html'
$icon  = Join-Path $here 'icons\app.ico'

if (-not (Test-Path $index)) { throw "index.html not found next to this script ($here)." }

$pf86 = ${env:ProgramFiles(x86)}
$candidates = @(
  "$pf86\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$pf86\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$browser = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $browser) { throw "Microsoft Edge or Google Chrome was not found." }

$uri  = ([System.Uri]$index).AbsoluteUri
$wsh  = New-Object -ComObject WScript.Shell
$name = 'Work Hours.lnk'
$targets = @(
  (Join-Path ([Environment]::GetFolderPath('Desktop')) $name),
  (Join-Path ([Environment]::GetFolderPath('Programs')) $name)
)
foreach ($path in $targets) {
  $s = $wsh.CreateShortcut($path)
  $s.TargetPath       = $browser
  $s.Arguments        = "--app=$uri"
  $s.WorkingDirectory = $here
  $s.IconLocation     = "$icon,0"
  $s.Description      = 'Work Hours Tracker'
  $s.Save()
  Write-Host "Created: $path"
}
Write-Host ""
Write-Host "Done. Double-click 'Work Hours' on your desktop to open the app."
Write-Host "Keep this folder where it is (do not move or delete it)."
