param([switch]$InstallPythonRequirements)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$vendor = Join-Path $repoRoot "tools\vendor"
$triposr = Join-Path $vendor "TripoSR"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw "Git is required. Install Git for Windows, then reopen PowerShell."
}
New-Item -ItemType Directory -Force -Path $vendor | Out-Null

if (-not (Test-Path (Join-Path $triposr "run.py"))) {
  git clone --depth 1 https://github.com/VAST-AI-Research/TripoSR.git $triposr
} else {
  Write-Host "TripoSR already exists at $triposr"
}

if ($InstallPythonRequirements) {
  if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    throw "Python is not installed. This optional step requires Python 3.10 or 3.11."
  }
  Write-Host "Install a PyTorch build matching your GPU/CUDA first."
  Write-Host "Then run: python -m pip install -r $triposr\requirements.txt"
} else {
  Write-Host "TripoSR source installed. Model weights and Python/CUDA dependencies are NOT downloaded."
  Write-Host "See tools/3d/README.md before running image-to-3D reconstruction."
}
