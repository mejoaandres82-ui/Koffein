[CmdletBinding()]
param(
    [switch]$InstallDependencies,
    [switch]$LaunchFloCafe
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$floRoot = Join-Path $repoRoot "upstream/flocafe"
$expectedSha = "5efbb9e8ce332e896fed9fc355f938ed1e8aaf62"
$requiredNode = [version]"22.12.0"

function Get-NodeVersion {
    $raw = (& node --version 2>$null)
    if (-not $raw) { throw "Node.js 22.12.0 or newer is required." }
    $value = $raw.Trim().TrimStart("v")
    try { return [version]$value }
    catch { throw "Could not parse Node.js version: $raw" }
}

function Assert-PortsFree {
    $ports = @(3001, 3002, 3003)
    if (-not (Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue)) {
        throw "Get-NetTCPConnection is unavailable. Verify ports 3001, 3002 and 3003 are free, then rerun."
    }
    $busy = @()
    foreach ($port in $ports) {
        $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
        foreach ($listener in $listeners) {
            $busy += "port $port (PID $($listener.OwningProcess))"
        }
    }
    if ($busy.Count -gt 0) {
        throw "FloCafe dev startup runs a clean command for ports 3001/3002/3003. Stop other services yourself before continuing: $($busy -join ', '). No process was terminated."
    }
}

if (-not (Test-Path (Join-Path $repoRoot ".git"))) {
    throw "Run this script from a Koffein-OS Git clone."
}
if (-not (Test-Path (Join-Path $floRoot "package.json"))) {
    throw "FloCafe submodule is missing. Run: git submodule update --init --recursive"
}

$nodeVersion = Get-NodeVersion
if ($nodeVersion -lt $requiredNode) {
    throw "Node.js $requiredNode or newer is required. Found $nodeVersion."
}

$actualSha = (& git -C $floRoot rev-parse HEAD).Trim()
if ($actualSha -ne $expectedSha) {
    throw "FloCafe submodule SHA mismatch. Expected $expectedSha, found $actualSha. Do not continue."
}

$package = Get-Content (Join-Path $floRoot "package.json") -Raw | ConvertFrom-Json
if ($package.version -ne "3.16.0" -or $package.license -ne "MIT") {
    throw "FloCafe package version/license mismatch. Expected 3.16.0 MIT."
}

Push-Location $repoRoot
try {
    Write-Host "Generating labelled Koffein DEMO menu bundle..." -ForegroundColor Cyan
    $menuScript = Join-Path $repoRoot "integrations/flocafe/tools/build-menu-import.mjs"
    & node $menuScript
    if ($LASTEXITCODE -ne 0) { throw "Koffein menu bundle generation failed." }

    if ($InstallDependencies) {
        Push-Location $floRoot
        try {
            Write-Host "Installing FloCafe root dependencies..." -ForegroundColor Cyan
            & npm ci
            if ($LASTEXITCODE -ne 0) { throw "FloCafe npm ci failed." }

            Write-Host "Installing FloCafe frontend dependencies..." -ForegroundColor Cyan
            & npm --prefix frontend ci
            if ($LASTEXITCODE -ne 0) { throw "FloCafe frontend npm ci failed." }
        }
        finally {
            Pop-Location
        }
    }

    if ($LaunchFloCafe) {
        if (-not (Test-Path (Join-Path $floRoot "node_modules"))) {
            throw "Dependencies are not installed. Run with -InstallDependencies first."
        }
        Assert-PortsFree
        Write-Host "Launching FloCafe. Use a fresh disposable local preparation store; do not enter real data or credentials." -ForegroundColor Yellow
        Write-Host "After seeding synthetic catalog data, enter Settings > Demo mode > Start > Copy of this store." -ForegroundColor Yellow
        Push-Location $floRoot
        try {
            & npm run dev
            if ($LASTEXITCODE -ne 0) { throw "FloCafe dev app exited with code $LASTEXITCODE." }
        }
        finally {
            Pop-Location
        }
    }
    else {
        Write-Host "Menu bundle ready: .generated/flocafe-koffein-demo" -ForegroundColor Green
        Write-Host "To install dependencies: ./scripts/setup-koffein-os-demo.ps1 -InstallDependencies"
        Write-Host "To launch after install: ./scripts/setup-koffein-os-demo.ps1 -LaunchFloCafe"
    }
}
finally {
    Pop-Location
}
