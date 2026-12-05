[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$InputGlb,
  [string]$ReportPath
)
$ErrorActionPreference = "Stop"
$inputPath = (Resolve-Path -LiteralPath $InputGlb).Path
if ([IO.Path]::GetExtension($inputPath).ToLowerInvariant() -notin @(".glb", ".gltf")) {
  throw "El archivo debe ser .glb o .gltf"
}
$node = Get-Command "node" -ErrorAction SilentlyContinue
if (-not $node) { throw "Node.js no está disponible en PATH." }
if (-not (Test-Path "node_modules/gltf-validator")) {
  throw "Falta gltf-validator. Desde la raíz del proyecto ejecuta: npm install"
}
$args = @("tools/glb/validate-glb.mjs", $inputPath)
if ($ReportPath) { $args += [IO.Path]::GetFullPath($ReportPath) }
& $node.Source @args
if ($LASTEXITCODE -ne 0) {
  throw "El GLB no superó la validación Khronos. No publiques este activo."
}
