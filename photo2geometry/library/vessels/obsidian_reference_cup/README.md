# OBSIDIAN Reference Cup — realism pass 3

A parametric hollow 3D vessel derived from the supplied reference photograph. The deliverable is a real mesh and PBR material set, not an image-generation mockup.

## Shape contract

- Handleless low cylindrical cup.
- Near-vertical wall with a subtle upper return.
- Softly rounded lower transition and foot.
- Refined rounded rim with a true interior wall and floor.
- Uniform deep neutral black ceramic.

The dimensions are design estimates inferred from a photograph, not measurements of a physical cup.

## Build

```bash
python -m pip install -r requirements.txt
python build_reference_cup_realism_v2.py --skip-render
blender -b --python build_blender_scene.py -- --input-dir . --output-dir build/studio --samples 128 --resolution 1800
```

The CI workflow uses Blender 5.2.4 and CPU Cycles. It runs a real build from source, saves an editable `.blend`, renders the imported GLB mesh and uploads the outputs as a workflow artifact.

## Outputs

- `obsidian_reference_cup.glb`: one hollow watertight vessel, metres, PBR textures and clearcoat extension.
- `obsidian_reference_cup_pair.glb`: two independently watertight vessel instances composed like the reference.
- `obsidian_reference_cup.obj`, `material.mtl`, `obsidian_reference_cup.stl`: interchange formats in millimetres.
- Base color, normal, ORM and 16-bit microheight maps.
- Editable Blender studio scene and Cycles render under `build/studio/`.

## Material

Non-metallic black glazed ceramic look-development profile. Metallic is exactly 0.0; roughness is encoded once in ORM green, with a glTF roughness factor of 1.0. Microtexture is subtle: coherent ceramic grain, faint throwing traces and sparse micron-scale glaze pinholes. It is not dirt, marble or visible damage.

## Validation boundaries

The single-cup mesh is one connected watertight component. The pair GLB contains two separate instances, each individually watertight. The maps are procedural approximations; the glaze is not laboratory-calibrated. Human review of the Cycles render remains required. This is not a manufacturing, ergonomics or food-contact certification.
