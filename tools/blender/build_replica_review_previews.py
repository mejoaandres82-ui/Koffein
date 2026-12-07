#!/usr/bin/env python3
"""Build Blender-only visual review scenes from immutable published source assets.

Outputs are review aids, never Koffein product models or storefront exports.
Each source is kept in a hidden, untouched collection; refinement happens only
on copied mesh/material datablocks in KOFFEIN__REFINEMENT.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
import traceback
from pathlib import Path
from typing import Any, Dict, List, Sequence, Tuple

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from replica_realism_stack import refine_published_object

DEFAULT_MANIFEST = ROOT / "catalog/food-beverage-pipeline-manifest.v1.json"
DEFAULT_OUTPUT = ROOT / "assets/3d-library/review-previews"

PROFILE_BY_SLUG: Dict[str, Dict[str, Any]] = {
    "sesame-bagel": {"profile_id": "baked_crust", "macro_scale": 28.0, "macro_strength": 0.045, "macro_distance": 0.0008, "micro_scale": 145.0, "micro_strength": 0.025, "micro_distance": 0.00022},
    "butter-croissant": {"profile_id": "pastry_lamination", "macro_scale": 38.0, "macro_strength": 0.035, "macro_distance": 0.00055, "micro_scale": 175.0, "micro_strength": 0.022, "micro_distance": 0.00018},
    "blueberry-muffin": {"profile_id": "baked_crust", "macro_scale": 31.0, "macro_strength": 0.04, "macro_distance": 0.0007, "micro_scale": 135.0, "micro_strength": 0.025, "micro_distance": 0.00022},
    "chocolate-brownie": {"profile_id": "brownie_crackle", "macro_scale": 42.0, "macro_strength": 0.05, "macro_distance": 0.0005, "micro_scale": 160.0, "micro_strength": 0.028, "micro_distance": 0.00018},
    "cheesecake-slice": {"profile_id": "cheesecake_cut_face", "macro_scale": 24.0, "macro_strength": 0.026, "macro_distance": 0.0004, "micro_scale": 130.0, "micro_strength": 0.018, "micro_distance": 0.00015},
    "yellow-lemon": {"profile_id": "fruit_peel", "macro_scale": 35.0, "macro_strength": 0.035, "macro_distance": 0.00045, "micro_scale": 190.0, "micro_strength": 0.025, "micro_distance": 0.00016},
    "ice-cube": {"profile_id": "ice", "macro_scale": 28.0, "macro_strength": 0.008, "macro_distance": 0.00012, "micro_scale": 110.0, "micro_strength": 0.006, "micro_distance": 0.00008},
    "ice-cream-sundae": {"profile_id": "frozen_dessert", "macro_scale": 26.0, "macro_strength": 0.016, "macro_distance": 0.0002, "micro_scale": 120.0, "micro_strength": 0.014, "micro_distance": 0.00012},
    "apple-pie": {"profile_id": "pastry_lamination", "macro_scale": 34.0, "macro_strength": 0.03, "macro_distance": 0.00045, "micro_scale": 150.0, "micro_strength": 0.02, "micro_distance": 0.00015},
    "fruit-tart": {"profile_id": "cheesecake_cut_face", "macro_scale": 26.0, "macro_strength": 0.022, "macro_distance": 0.0003, "micro_scale": 125.0, "micro_strength": 0.016, "micro_distance": 0.00012},
    "chocolate-chip-cookie": {"profile_id": "baked_crust", "macro_scale": 30.0, "macro_strength": 0.032, "macro_distance": 0.0005, "micro_scale": 145.0, "micro_strength": 0.02, "micro_distance": 0.00016},
    "club-sandwich": {"profile_id": "neutral_surface", "macro_scale": 28.0, "macro_strength": 0.008, "macro_distance": 0.00015, "micro_scale": 120.0, "micro_strength": 0.006, "micro_distance": 0.0001},
}

def safe_slug(value: str) -> str:
    slug = re.sub(r"[^a-z0-9-]+", "-", str(value).lower()).strip("-")
    if not slug:
        raise ValueError("Candidate has no safe output slug")
    return slug

def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()

def load_args(argv: Sequence[str]) -> argparse.Namespace:
    args = list(argv)
    if "--" in args:
        args = args[args.index("--") + 1:]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", default=str(DEFAULT_MANIFEST))
    parser.add_argument("--output-root", default=str(DEFAULT_OUTPUT))
    parser.add_argument("--max-assets", type=int, default=0, help="Optional deterministic preview limit for smoke testing")
    return parser.parse_args(args)

def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection != bpy.context.scene.collection:
            bpy.data.collections.remove(collection)

def ensure_collection(name: str):
    collection = bpy.data.collections.get(name)
    if collection is None:
        collection = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(collection)
    return collection

def move_to_collection(obj: Any, collection: Any) -> None:
    for current in list(obj.users_collection):
        current.objects.unlink(obj)
    collection.objects.link(obj)

def import_published_source(source_path: Path, source_type: str, source_collection: Any) -> List[Any]:
    if source_type == "mint_glb":
        bpy.ops.import_scene.gltf(filepath=str(source_path))
        imported = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    elif source_type == "polyhaven_blend":
        with bpy.data.libraries.load(str(source_path), link=False) as (data_from, data_to):
            data_to.objects = [name for name in data_from.objects if name]
        imported = [obj for obj in data_to.objects if obj is not None and obj.type == "MESH"]
        for obj in imported:
            for current in list(obj.users_collection):
                current.objects.unlink(obj)
    else:
        raise ValueError("Unsupported published source type: " + source_type)
    unique = []
    seen = set()
    for obj in imported:
        pointer = obj.as_pointer()
        if pointer in seen:
            continue
        seen.add(pointer)
        move_to_collection(obj, source_collection)
        unique.append(obj)
    if not unique:
        raise RuntimeError("Published source contains no mesh objects: " + str(source_path))
    return unique

def source_signature(obj: Any) -> Tuple[Any, ...]:
    material_signatures = []
    for slot in obj.material_slots:
        material = slot.material
        if material is None:
            material_signatures.append(None)
        elif material.use_nodes and material.node_tree:
            material_signatures.append((
                material.name,
                len(material.node_tree.nodes),
                len(material.node_tree.links),
                tuple(sorted((node.name, node.type) for node in material.node_tree.nodes))
            ))
        else:
            material_signatures.append((material.name, 0, 0, ()))
    return (
        obj.data.as_pointer(),
        len(obj.data.vertices),
        len(obj.data.polygons),
        len(obj.modifiers),
        tuple(material_signatures)
    )

def bounds_for(objects: Sequence[Any]) -> Tuple[Vector, Vector, float]:
    corners = [obj.matrix_world @ Vector(corner) for obj in objects for corner in obj.bound_box]
    if not corners:
        raise RuntimeError("No object bounds could be measured")
    minimum = Vector((min(p.x for p in corners), min(p.y for p in corners), min(p.z for p in corners)))
    maximum = Vector((max(p.x for p in corners), max(p.y for p in corners), max(p.z for p in corners)))
    center = (minimum + maximum) * 0.5
    scale = max(maximum.x - minimum.x, maximum.y - minimum.y, maximum.z - minimum.z)
    if not math.isfinite(scale) or scale <= 1e-7:
        raise RuntimeError("Published source has zero or invalid dimensions")
    return minimum, maximum, scale

def make_principled_material(name: str, color: Tuple[float, float, float, float], roughness: float):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    principled = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    principled.inputs["Base Color"].default_value = color
    principled.inputs["Roughness"].default_value = roughness
    return material

def look_at(obj: Any, target: Vector) -> None:
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()

def build_review_stage(center: Vector, minimum: Vector, scale: float) -> None:
    scene = bpy.context.scene
    floor_material = make_principled_material("KOFFEIN_REVIEW_STAGE_MAT", (0.018, 0.023, 0.035, 1.0), 0.74)
    bpy.ops.mesh.primitive_plane_add(size=scale * 5.5, location=(center.x, center.y, minimum.z - scale * 0.012))
    floor = bpy.context.object
    floor.name = "REVIEW_STAGE_ONLY"
    floor.data.materials.append(floor_material)
    floor["not_part_of_published_asset"] = True

    camera_data = bpy.data.cameras.new("KOFFEIN_REVIEW_CAMERA")
    camera = bpy.data.objects.new("KOFFEIN_REVIEW_CAMERA", camera_data)
    scene.collection.objects.link(camera)
    camera.location = center + Vector((scale * 1.65, -scale * 2.1, scale * 1.35))
    camera_data.lens = 58
    look_at(camera, center)
    scene.camera = camera

    energy = max(90.0, min(1800.0, scale * scale * 850.0))
    light_specs = [
        ("KEY", Vector((1.8, -1.3, 2.1)), energy, scale * 1.7),
        ("FILL", Vector((-1.9, -0.5, 0.9)), energy * 0.38, scale * 1.5),
        ("RIM", Vector((0.2, 1.8, 1.6)), energy * 0.7, scale * 1.25)
    ]
    for name, offset, power, size in light_specs:
        data = bpy.data.lights.new("KOFFEIN_REVIEW_" + name, type="AREA")
        data.energy = power
        data.shape = "DISK"
        data.size = size
        lamp = bpy.data.objects.new("KOFFEIN_REVIEW_" + name, data)
        scene.collection.objects.link(lamp)
        lamp.location = center + offset * scale
        look_at(lamp, center)

    world = bpy.data.worlds.new("KOFFEIN_REVIEW_WORLD") if scene.world is None else scene.world
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.12, 0.13, 0.16, 1.0)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.28

    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except Exception:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 800
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"

def process_candidate(candidate: Dict[str, Any], output_root: Path) -> Dict[str, Any]:
    source_path = (ROOT / candidate["source_path"]).resolve()
    if ROOT not in source_path.parents or not source_path.is_file():
        raise FileNotFoundError("Source path is missing or outside repository: " + str(source_path))
    source_hash = sha256_file(source_path)
    if source_hash != candidate.get("source_sha256"):
        raise RuntimeError("Source SHA-256 changed before Blender import: " + candidate["source_id"])

    clear_scene()
    slug = safe_slug(candidate["slug"])
    source_collection = ensure_collection("KOFFEIN__PUBLISHED_SOURCE__" + slug.upper())
    source_objects = import_published_source(source_path, candidate["source_type"], source_collection)
    snapshots = {obj.name: source_signature(obj) for obj in source_objects}

    profile = dict(PROFILE_BY_SLUG.get(slug, {
        "profile_id": "neutral_surface",
        "macro_scale": 30.0,
        "macro_strength": 0.006,
        "macro_distance": 0.00012,
        "micro_enabled": True,
        "micro_scale": 125.0,
        "micro_strength": 0.004,
        "micro_distance": 0.00008,
        "roughness_min": 0.985,
        "roughness_max": 1.015
    }))
    profile.setdefault("micro_enabled", True)
    profile.setdefault("roughness_min", 0.94)
    profile.setdefault("roughness_max", 1.06)

    refined_objects = []
    material_detail_skips = []
    for index, source_obj in enumerate(source_objects):
        product_tag = "review_" + slug.replace("-", "_") + "_" + str(index + 1)
        refined = refine_published_object(source_obj, product_tag, profile, bevel_ratio=0.0008)
        refined["candidate_asset_id"] = candidate["candidate_id"]
        refined["candidate_source_id"] = candidate["source_id"]
        refined["product_identity_confirmed"] = False
        refined["storefront_approved"] = False
        refined["preview_only"] = True
        refined_objects.append(refined)

    for source_obj in source_objects:
        if source_signature(source_obj) != snapshots[source_obj.name]:
            raise RuntimeError("Published source object was mutated during refinement: " + source_obj.name)

    minimum, maximum, scale = bounds_for(refined_objects)
    source_collection.hide_render = True
    source_collection.hide_viewport = True
    build_review_stage((minimum + maximum) * 0.5, minimum, scale)

    output_dir = output_root / slug
    output_dir.mkdir(parents=True, exist_ok=True)
    image_path = output_dir / (slug + "__review.png")
    blend_path = output_dir / (slug + "__review.blend")
    scene = bpy.context.scene
    scene.render.filepath = str(image_path)
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    return {
        "source_id": candidate["source_id"],
        "candidate_id": candidate["candidate_id"],
        "slug": slug,
        "source_type": candidate["source_type"],
        "source_path": candidate["source_path"],
        "source_sha256": source_hash,
        "candidate_role": candidate.get("role"),
        "mapping_semantics": candidate.get("mapping_semantics"),
        "realism_profile_id": profile["profile_id"],
        "refined_mesh_object_count": len(refined_objects),
        "source_mesh_object_count": len(source_objects),
        "blend_path": str(blend_path.relative_to(ROOT)).replace("\\", "/"),
        "image_path": str(image_path.relative_to(ROOT)).replace("\\", "/"),
        "blend_bytes": blend_path.stat().st_size,
        "image_bytes": image_path.stat().st_size,
        "status": "review_preview_built_pending_human_visual_review",
        "source_immutable_verified": True,
        "storefront_approved": False,
        "product_identity_confirmed": False,
        "material_detail_skips": material_detail_skips,
        "review_note": "The preview applies reversible Blender detail to copied meshes. It is a published-source inspection, not an exact Koffein menu model."
    }

def main() -> None:
    args = load_args(sys.argv)
    manifest_path = Path(args.manifest).resolve()
    if not manifest_path.is_absolute() or not manifest_path.is_file():
        raise FileNotFoundError("Pipeline manifest not found: " + str(manifest_path))
    pipeline = json.loads(manifest_path.read_text(encoding="utf-8"))
    candidates = list(pipeline.get("review_preview_jobs") or [])
    candidates = [item for item in candidates if item.get("preview_purpose") == "published_source_visual_review_not_Koffein_product_identity"]
    candidates = candidates[:args.max_assets] if args.max_assets > 0 else candidates
    output_root = Path(args.output_root).resolve()
    if ROOT not in output_root.parents and output_root != ROOT:
        raise ValueError("Review preview output directory must stay inside the repository")

    previews: List[Dict[str, Any]] = []
    failures: List[Dict[str, str]] = []
    for candidate in candidates:
        try:
            preview = process_candidate(candidate, output_root)
            previews.append(preview)
            print("REVIEW_PREVIEW_BUILT " + candidate["source_id"])
        except Exception as error:
            failures.append({
                "source_id": candidate.get("source_id", "unknown"),
                "error": str(error),
                "traceback": traceback.format_exc()
            })
            print("REVIEW_PREVIEW_FAILED " + candidate.get("source_id", "unknown") + ": " + str(error), file=sys.stderr)

    index = {
        "schema_version": "1.0.0",
        "generated_by": "tools/blender/build_replica_review_previews.py",
        "purpose": "Visual review of acquired published source candidates; not approved Koffein product assets.",
        "preview_count": len(previews),
        "failure_count": len(failures),
        "previews": previews,
        "failures": failures,
        "storefront_approved": False
    }
    output_root.mkdir(parents=True, exist_ok=True)
    index_path = output_root / "review-preview-index.v1.json"
    index_path.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    gallery_path = ROOT / "docs/ASSET_REVIEW_GALLERY.md"
    gallery_lines = [
        "# Koffein — galería de revisión de modelos publicados",
        "",
        "> Estas vistas inspeccionan fuentes publicadas y copias refinadas en Blender. No representan productos Koffein confirmados y no están aprobadas para el menú.",
        "",
        "## Modelos adquiridos y procesados",
        ""
    ]
    if previews:
        for preview in previews:
            gallery_lines.extend([
                "### " + preview["slug"],
                "",
                "![" + preview["slug"] + "](../" + preview["image_path"] + ")",
                "",
                "- Fuente: " + preview["source_id"],
                "- Rol de referencia: " + str(preview.get("candidate_role") or "not_defined"),
                "- Perfil aplicado a la copia: " + preview["realism_profile_id"],
                "- Proyecto Blender: [" + preview["slug"] + ".blend](../" + preview["blend_path"] + ")",
                "- Estado: " + preview["status"],
                "- Aprobación para storefront: **NO**",
                ""
            ])
    else:
        gallery_lines.append("No hay fuentes descargadas y verificadas disponibles para generar vistas en este run.")
        gallery_lines.append("")
    if failures:
        gallery_lines.extend(["## Fuentes que requieren diagnóstico", ""])
        for failure in failures:
            gallery_lines.append("- " + failure["source_id"] + ": " + failure["error"])
        gallery_lines.append("")
    gallery_path.parent.mkdir(parents=True, exist_ok=True)
    gallery_path.write_text("\\n".join(gallery_lines) + "\\n", encoding="utf-8")

    print(json.dumps({
        "preview_count": len(previews),
        "failure_count": len(failures),
        "index_path": str(index_path.relative_to(ROOT)).replace("\\", "/")
    }, indent=2))
    if failures:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
