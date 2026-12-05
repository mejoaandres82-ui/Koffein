# GLB quality gate

The final GLB path is not publishable until it passes Khronos validation and is inspected after optimization.

## Install local CLI tools

Open PowerShell and run:

```powershell
npm install --global @gltf-transform/cli gltf-validator
```

Close and reopen PowerShell, then check:

```powershell
gltf-transform --help
gltf_validator --help
```

## Optimize without overwriting the source

```powershell
powershell -ExecutionPolicy Bypass -File tools/glb/optimize-glb.ps1 -InputGlb assets/products/espresso_doble/exports/espresso_doble.glb -OutputGlb assets/products/espresso_doble/exports/espresso_doble.optimized.glb
```

The script keeps the source GLB and writes a separate optimized file. Review the optimized materials, textures, mesh names and animation before using it.

## Validate

```powershell
powershell -ExecutionPolicy Bypass -File tools/glb/validate-glb.ps1 -InputGlb assets/products/espresso_doble/exports/espresso_doble.optimized.glb
```

The validator writes a JSON report beside the asset by default. A non-zero exit code blocks publication.

## Important

- The scripts do not generate a model or render; they run only after Blender exports a GLB.
- Keep a copy of the unoptimized source.
- WebP texture conversion may change browser compatibility or material appearance; compare in the Three.js viewer.
- Do not optimize before the model has passed product-identity review.
