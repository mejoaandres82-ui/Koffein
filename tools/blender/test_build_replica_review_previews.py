#!/usr/bin/env python3
"""Integration smoke test for the source-import -> duplicate -> Blender review output path."""
import hashlib
import shutil
import sys
import tempfile
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_replica_review_previews as review


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


temp_root = Path(tempfile.mkdtemp(prefix="koffein-review-preview-test-", dir=str(ROOT)))
source_path = temp_root / "test-source.glb"
output_root = temp_root / "review-previews"

try:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.05)
    source = bpy.context.object
    source.name = "TEST_PUBLISHED_SOURCE"
    material = bpy.data.materials.new("TEST_PUBLISHED_MATERIAL")
    material.use_nodes = True
    principled = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    principled.inputs["Base Color"].default_value = (0.22, 0.08, 0.025, 1.0)
    principled.inputs["Roughness"].default_value = 0.56
    source.data.materials.append(material)
    bpy.ops.object.select_all(action="DESELECT")
    source.select_set(True)
    bpy.context.view_layer.objects.active = source
    bpy.ops.export_scene.gltf(filepath=str(source_path), export_format="GLB", use_selection=True)

    relative_source = str(source_path.relative_to(ROOT)).replace("\\", "/")
    original_hash = digest(source_path)
    result = review.process_candidate({
        "source_id": "mint/test-review-source",
        "source_type": "mint_glb",
        "candidate_id": "test-review-source",
        "slug": "test-review-source",
        "name": "Test published source",
        "role": "test_fixture_only",
        "mapping_semantics": "synthetic_test_fixture_not_a_menu_product",
        "source_path": relative_source,
        "source_sha256": original_hash,
        "preview_purpose": "published_source_visual_review_not_Koffein_product_identity",
    }, output_root)

    assert result["source_immutable_verified"] is True
    assert result["storefront_approved"] is False
    assert result["product_identity_confirmed"] is False
    assert (ROOT / result["blend_path"]).is_file()
    assert (ROOT / result["image_path"]).is_file()
    assert digest(source_path) == original_hash
    print("REPLICA_REVIEW_PREVIEW_INTEGRATION_TEST_PASSED")
finally:
    shutil.rmtree(temp_root, ignore_errors=True)
