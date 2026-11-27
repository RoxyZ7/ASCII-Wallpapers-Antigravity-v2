<#
.SYNOPSIS
  CLI installer for ASCII Wallpapers for Antigravity (Windows).

.EXAMPLE
  irm https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.ps1 | iex

.EXAMPLE
  $env:ASCII_WALLPAPERS_ACTION = "uninstall"; irm https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.ps1 | iex

.EXAMPLE
  .\install.ps1 -Action status
#>
param(
  [ValidateSet('install', 'uninstall', 'restore', 'status', 'verify')]
  [string]$Action = $(if ($env:ASCII_WALLPAPERS_ACTION) { $env:ASCII_WALLPAPERS_ACTION } else { 'install' }),

  [string]$Path = $(if ($env:ANTIGRAVITY_APP_PATH) { $env:ANTIGRAVITY_APP_PATH } else { '' }),

  [string]$Ref = $(if ($env:ASCII_WALLPAPERS_REF) { $env:ASCII_WALLPAPERS_REF } else { 'main' })
)

$ErrorActionPreference = 'Stop'

$RepoOwner = 'RoxyZ7'
$RepoName = 'ASCII-Wallpapers-Antigravity-v2'
$BaseUrl = "https://raw.githubusercontent.com/$RepoOwner/$RepoName/$Ref"
$Files = @(
  'manage-wallpapers.cjs',
  'ascii-wallpapers.js',
  'wallpaper-scenes.js',
  'wallpapers-main.js'
)

Write-Host ""
Write-Host "ASCII Wallpapers for Antigravity" -ForegroundColor White
Write-Host ""

# 1. Check Node.js 18+
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Host "Error: Node.js 18 or newer is required, but 'node' was not found." -ForegroundColor Red
  Write-Host "Install via winget: winget install OpenJS.NodeJS.LTS" -ForegroundColor Yellow
  Write-Host "Or download from:   https://nodejs.org" -ForegroundColor Yellow
  exit 1
}

$nodeMajor = [int](& node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 18) {
  $nodeVer = & node -v
  Write-Host "Error: Node.js 18+ is required (found $nodeVer). Please upgrade Node.js." -ForegroundColor Red
  exit 1
}

# 2. Warn if Antigravity is currently running
if ($Action -in @('install', 'uninstall', 'restore')) {
  $running = Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue
  if ($running) {
    Write-Host "! Antigravity appears to be running." -ForegroundColor Yellow
    Write-Host "! Close Antigravity completely (including the system tray icon) before modifying it." -ForegroundColor Yellow
  }
}

# 3. Reuse local repo files if run from a clone, otherwise download to a temp folder
$workDir = $null
$tempDir = $null

if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot 'manage-wallpapers.cjs')) -and (Test-Path (Join-Path $PSScriptRoot 'ascii-wallpapers.js'))) {
  $workDir = $PSScriptRoot
} else {
  $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("ascii-wallpapers-" + [System.Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
  $workDir = $tempDir

  Write-Host "==> Downloading ASCII Wallpapers ($Ref)..." -ForegroundColor Cyan
  foreach ($file in $Files) {
    $url = "$BaseUrl/$file"
    $dest = Join-Path $workDir $file
    Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
  }
}

try {
  Write-Host "==> Running '$Action'..." -ForegroundColor Cyan
  $scriptPath = Join-Path $workDir 'manage-wallpapers.cjs'
  $nodeArgs = @($scriptPath, $Action)
  if ($Path) {
    $nodeArgs += $Path
  }

  & node @nodeArgs
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) {
    exit $exitCode
  }

  Write-Host ""
  if ($Action -eq 'install') {
    Write-Host "Done! Reopen Antigravity and click Themes (or press Ctrl+Alt+W)." -ForegroundColor Green
  } elseif ($Action -in @('uninstall', 'restore')) {
    Write-Host "Done! Reopen Antigravity to use the original stock look." -ForegroundColor Green
  }
} finally {
  if ($tempDir -and (Test-Path $tempDir)) {
    Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}
