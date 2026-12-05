[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$InputGlb,
  [string]$ReportPath
)
$ErrorActionPreference = "Stop"
$inputPath = (Resolve-Path -LiteralPath $InputGlb).Path
if ([IO.Path]::GetExtension($inputPath).ToLowerInvariant() -ne ".glb" -and [IO.Path]::GetExtension($inputPath).ToLowerInvariant() -ne ".gltf") {
  throw "El archivo debe ser .glb o .gltf"
}
$validator = Get-Command "gltf_validator" -ErrorAction SilentlyContinue
if (-not $validator) {
  throw "No encuentro gltf_validator. Instala el paquete oficial/CLI de Khronos glTF-Validator y vuelve a abrir PowerShell."
}
if (-not $ReportPath) {
  $ReportPath = "$inputPath.report.json"
}
$reportFull = [IO.Path]::GetFullPath($ReportPath)
& $validator.Source -o $reportFull $inputPath
$exitCode = $LASTEXITCODE
if (-not (Test-Path -LiteralPath $reportFull)) {
  throw "El validador no produjo el informe esperado: $reportFull"
}
Write-Host "Informe: $reportFull"
if ($exitCode -ne 0) {
  throw "El GLB no superó la validación Khronos (código $exitCode). No publiques este activo."
}
Write-Host "GLB validado sin errores."
