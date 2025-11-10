param(
    [switch]$Install,
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"

function Write-Info([string]$message) {
    Write-Host $message -ForegroundColor Cyan
}

function Write-Warn([string]$message) {
    Write-Host $message -ForegroundColor Yellow
}

function Write-Ok([string]$message) {
    Write-Host $message -ForegroundColor Green
}

function Write-Err([string]$message) {
    Write-Host $message -ForegroundColor Red
}

function Resolve-ProjectRoot {
    if ($PSCommandPath) {
        return Split-Path -Path $PSCommandPath -Parent
    }
    if ($MyInvocation.MyCommand.Path) {
        return Split-Path -Path $MyInvocation.MyCommand.Path -Parent
    }
    return Get-Location
}

$projectRoot = Resolve-ProjectRoot
Set-Location $projectRoot

Write-Info "======================================"
Write-Info "    Project bootstrap (PowerShell)    "
Write-Info "======================================"
Write-Host

try {
    $nodeVersion = (node --version).Trim()
    $npmVersion = (npm --version).Trim()
    Write-Ok "Node.js version: $nodeVersion"
    Write-Ok "npm version:    $npmVersion"
} catch {
    Write-Err "Node.js or npm not detected. Please install from https://nodejs.org/."
    exit 1
}

Write-Host
Write-Info "Checking dependencies..."

function Ensure-Dependencies([string]$folder) {
    $projectDir = Join-Path $projectRoot $folder
    $packageJson = Join-Path $projectDir "package.json"
    if (-not (Test-Path $packageJson)) {
        Write-Warn "$folder package.json missing. Skipping."
        return $true
    }

    if ($SkipInstall) {
        Write-Warn "Skip install for $folder."
        return $true
    }

    $modulesDir = Join-Path $projectDir "node_modules"
    if (-not $Install -and (Test-Path $modulesDir)) {
        Write-Ok "$folder dependencies already installed."
        return $true
    }

    Write-Info "Installing dependencies for $folder..."
    Push-Location $projectDir
    $success = $true
    try {
        npm install
        Write-Ok "$folder dependencies installed."
    } catch {
        Write-Err "$folder npm install failed."
        $success = $false
    } finally {
        Pop-Location
    }

    return $success
}

if (-not (Ensure-Dependencies "backend")) { exit 1 }
if (-not (Ensure-Dependencies "frontend")) { exit 1 }

Write-Host
Write-Info "Checking environment files..."

function Ensure-Env([string]$folder) {
    $envFile = Join-Path $projectRoot "$folder\.env"
    if (Test-Path $envFile) {
        Write-Ok "$folder .env already exists."
        return $true
    }

    $template = Join-Path $projectRoot "$folder\.env.example"
    if (-not (Test-Path $template)) {
        Write-Warn "$folder .env missing and no .env.example found."
        return $true
    }

    try {
        Copy-Item -Path $template -Destination $envFile -Force
        Write-Ok "$folder .env created from template. Please review."
        return $true
    } catch {
        Write-Err "$folder .env copy failed."
        return $false
    }
}

if (-not (Ensure-Env "backend")) { exit 1 }

Write-Host
Write-Info "Launching services..."
Write-Host "Backend:  http://localhost:8080"
Write-Host "Frontend: http://localhost:3000"
Write-Host

$backendCmd = "/k chcp 65001 >nul & cd /d `"$projectRoot\backend`" & npm run dev"
$frontendCmd = "/k chcp 65001 >nul & cd /d `"$projectRoot\frontend`" & npm run dev"

Write-Ok "Starting backend window..."
Start-Process -FilePath "cmd.exe" -ArgumentList $backendCmd -WindowStyle Normal

Start-Sleep -Seconds 2

Write-Ok "Starting frontend window..."
Start-Process -FilePath "cmd.exe" -ArgumentList $frontendCmd -WindowStyle Normal

Write-Host
Write-Ok "All services launched. Close this window or press Enter to exit."
[void][System.Console]::ReadLine()

