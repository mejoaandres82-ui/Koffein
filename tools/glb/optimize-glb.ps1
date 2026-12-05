[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$InputGlb,
  [Parameter(Mandatory=$true)][string]$OutputGlb,
  [ValidateSet("low","medium","high")][string]$Level = "medium"
)
$ErrorActionPreference = "Stop"
$inputPath = (Resolve-Path -LiteralPath $InputGlb).Path
$outputPath = [IO.Path]::GetFullPath($OutputGlb)
if ($inputPath -eq $outputPath) { throw "El archivo optimizado debe tener una ruta distinta al original." }
if ([IO.Path]::GetExtension($inputPath).ToLowerInvariant() -ne ".glb" -or [IO.Path]::GetExtension($outputPath).ToLowerInvariant() -ne ".glb") {
  throw "Entrada y salida deben ser archivos .glb."
}
$cli = Get-Command "gltf-transform" -ErrorAction SilentlyContinue
if (-not $cli) { throw "No encuentro gltf-transform. Instala @gltf-transform/cli y vuelve a abrir PowerShell." }
New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName($outputPath)) | Out-Null
$tempPath = "$outputPath.optimizing.glb"
try {
  & $cli.Source optimize $inputPath $tempPath --texture-compress webp
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $tempPath)) { throw "Falló la optimización general de glTF Transform." }
  & $cli.Source meshopt $tempPath $outputPath --level $Level
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $outputPath)) { throw "Falló la compresión Meshopt." }
}
finally {
  if (Test-Path -LiteralPath $tempPath) { Remove-Item -LiteralPath $tempPath -Force }
}
$before = (Get-Item -LiteralPath $inputPath).Length
$after = (Get-Item -LiteralPath $outputPath).Length
Write-Host ("Original: {0:N0} bytes" -f $before)
Write-Host ("Optimizado: {0:N0} bytes" -f $after)
if ($before -gt 0) { Write-Host ("Reducción: {0:P1}" -f (1 - ($after / $before))) }
Write-Host "Valida el archivo optimizado con tools/glb/validate-glb.ps1 antes de publicarlo."
