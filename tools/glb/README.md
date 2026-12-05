# GLB quality gate

The final GLB is not publishable until it passes Khronos validation and is inspected after optimization.

## Install the local project tools

From the repository root in PowerShell:

```powershell
npm install
```

This installs glTF Transform CLI and the official Khronos glTF Validator Node package locally. It does not use a paid cloud service. The first install needs internet access; subsequent optimization and validation run locally.

## Optimize without overwriting the source

```powershell
powershell -ExecutionPolicy Bypass -File tools/glb/optimize-glb.ps1 -InputGlb assets/products/espresso_doble/exports/espresso_doble.glb -OutputGlb assets/products/espresso_doble/exports/espresso_doble.optimized.glb
```

The script first runs glTF Transform optimization and then Meshopt compression. It keeps the source GLB and writes a separate optimized file.

## Validate

```powershell
npm run glb:validate -- assets/products/espresso_doble/exports/espresso_doble.optimized.glb
```

Or use the PowerShell wrapper:

```powershell
powershell -ExecutionPolicy Bypass -File tools/glb/validate-glb.ps1 -InputGlb assets/products/espresso_doble/exports/espresso_doble.optimized.glb
```

The validator writes a JSON report beside the asset by default. Any validation error returns a non-zero exit code and blocks publication.

## Important

- These scripts do not generate a model or render; they run only after Blender exports a GLB.
- Keep a copy of the unoptimized source.
- WebP texture conversion and Meshopt must be checked in the actual Three.js viewer.
- Do not optimize before the model has passed product-identity review.
