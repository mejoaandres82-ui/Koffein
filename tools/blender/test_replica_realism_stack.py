import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from replica_realism_stack import refine_published_object

# Build a synthetic control only to test non-destructive behaviour of the pipeline.
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.0))
source = bpy.context.object
source.name = "SOURCE_CONTROL_CUBE"
source.data.name = "SOURCE_CONTROL_MESH"
material = bpy.data.materials.new("SOURCE_CONTROL_MATERIAL")
material.use_nodes = True
material.diffuse_color = (0.4, 0.25, 0.1, 1.0)
source.data.materials.append(material)

source_mesh = source.data
source_vertices = len(source_mesh.vertices)
source_material = source.data.materials[0]
source_nodes = len(source_material.node_tree.nodes)
source_links = len(source_material.node_tree.links)
source_modifiers = len(source.modifiers)

profile = {
    "profile_id": "test_baked_crust",
    "macro_scale": 35.0,
    "macro_strength": 0.05,
    "macro_distance": 0.001,
    "micro_enabled": True,
    "micro_scale": 110.0,
    "micro_strength": 0.03,
    "micro_distance": 0.00025,
    "roughness_min": 0.94,
    "roughness_max": 1.06
}
refined = refine_published_object(source, "test_product", profile)

assert source.data is source_mesh, "Source mesh datablock was replaced"
assert len(source.data.vertices) == source_vertices, "Source geometry changed"
assert source.data.materials[0] is source_material, "Source material was replaced"
assert len(source_material.node_tree.nodes) == source_nodes, "Source material nodes changed"
assert len(source_material.node_tree.links) == source_links, "Source material links changed"
assert len(source.modifiers) == source_modifiers, "Source modifiers changed"
assert refined.data is not source.data, "Refinement must have its own mesh datablock"
assert refined.data.materials[0] is not source_material, "Refinement must have its own material datablock"
assert refined.get("source_immutable") is True
assert refined.get("realism_modifiers_not_applied") is True
assert any(node.type == "TEX_NOISE" for node in refined.data.materials[0].node_tree.nodes)
assert any(node.type == "TEX_VORONOI" for node in refined.data.materials[0].node_tree.nodes)
assert any(node.type == "BUMP" for node in refined.data.materials[0].node_tree.nodes)
assert len(refined.modifiers) >= 1
print("REPLICA_REALISM_STACK_TESTS_PASSED")
