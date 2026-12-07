"""
PHOTO2GEOMETRY — Obsidian ARC procedural ceramic cup.
Reads its entire design contract from mug_spec.v1.json.

Run:
  blender -b --python photo2geometry/models/dark_marble_mug/build_mug.py -- \
    --output-dir build/obsidian_arc

Outputs:
  obsidian_arc.blend
  obsidian_arc.glb (baked Base Color + tangent Normal textures)
  obsidian_arc_preview.png
  views/*.png
  build_report.json
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

SPEC_PATH = Path(__file__).with_name("mug_spec.v1.json")


def hex_to_linear(hex_value: str) -> tuple[float, float, float, float]:
    value = hex_value.lstrip("#")
    rgb = [int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    linear = [
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        for c in rgb
    ]
    return (linear[0], linear[1], linear[2], 1.0)


def load_spec() -> dict:
    with SPEC_PATH.open("r", encoding="utf-8") as stream:
        spec = json.load(stream)
    required = ("geometry", "material", "microtexture", "lighting", "camera", "render")
    missing = [key for key in required if key not in spec]
    if missing:
        raise ValueError("Design spec missing sections: " + ", ".join(missing))
    if spec.get("units", {}).get("length") != "m":
        raise ValueError("Blender build expects SI metres; spec units.length must be 'm'.")
    if len(spec["geometry"]["body_profile_mm"]) < 8:
        raise ValueError("Body profile needs at least eight radial control rings.")
    if len(spec["geometry"]["handle"]["bezier_segments_mm"]) < 3:
        raise ValueError("Handle needs at least three cubic Bezier segments.")
    return spec


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.curves, bpy.data.meshes,
                       bpy.data.cameras, bpy.data.lights, bpy.data.images):
        # Remove only unused datablocks; preserve Blender defaults where referenced.
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def make_body(spec: dict) -> bpy.types.Object:
    geo = spec["geometry"]
    n = int(geo["radial_segments"])
    exponent = float(geo["superellipse_exponent"])
    profile = geo["body_profile_mm"]
    verts: list[tuple[float, float, float]] = []

    for rx_mm, ry_mm, z_mm in profile:
        rx, ry, z = rx_mm / 1000.0, ry_mm / 1000.0, z_mm / 1000.0
        for index in range(n):
            angle = 2.0 * math.pi * index / n
            ca, sa = math.cos(angle), math.sin(angle)
            x = rx * math.copysign(abs(ca) ** (2.0 / exponent), ca)
            y = ry * math.copysign(abs(sa) ** (2.0 / exponent), sa)
            verts.append((x, y, z))

    faces: list[tuple[int, ...]] = []
    for ring in range(len(profile) - 1):
        for index in range(n):
            next_index = (index + 1) % n
            faces.append((
                ring * n + index,
                ring * n + next_index,
                (ring + 1) * n + next_index,
                (ring + 1) * n + index,
            ))
    # Closed lower exterior and interior floor; the open mouth is created by
    # the continuous outer-rim-inner-wall profile itself.
    faces.append(tuple(range(n)))
    last_ring = (len(profile) - 1) * n
    faces.append(tuple(last_ring + index for index in range(n)))

    mesh = bpy.data.meshes.new("OBSIDIAN_ARC | hollow soft-square shell")
    mesh.from_pydata(verts, [], faces)
    mesh.update()

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    body = bpy.data.objects.new("OBSIDIAN ARC | ceramic vessel", mesh)
    bpy.context.collection.objects.link(body)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    body["design_role"] = "Low-profile Japanese-inspired soft-square hollow ceramic cup"
    body["profile_source"] = "mug_spec.v1.json / geometry.body_profile_mm"
    body["superellipse_exponent"] = exponent
    body["nominal_wall_thickness_mm"] = float(geo["wall_thickness_nominal_mm"])
    body["nominal_base_thickness_mm"] = float(geo["base_thickness_nominal_mm"])
    return body


def sample_cubic(p0, p1, p2, p3, count: int) -> list[tuple[float, float]]:
    points = []
    for i in range(count + 1):
        t = i / count
        u = 1.0 - t
        x = (u**3 * p0[0] + 3*u*u*t*p1[0] +
             3*u*t*t*p2[0] + t**3*p3[0])
        z = (u**3 * p0[1] + 3*u*u*t*p1[1] +
             3*u*t*t*p2[1] + t**3*p3[1])
        points.append((x, z))
    return points


def make_handle(spec: dict) -> bpy.types.Object:
    handle_spec = spec["geometry"]["handle"]
    samples = int(handle_spec["samples_per_bezier_segment"])
    coordinates: list[tuple[float, float, float]] = []
    for segment_index, segment in enumerate(handle_spec["bezier_segments_mm"]):
        sampled = sample_cubic(*segment, samples)
        if segment_index:
            sampled = sampled[1:]
        coordinates.extend((x / 1000.0, 0.0, z / 1000.0) for x, z in sampled)

    curve = bpy.data.curves.new("OBSIDIAN_ARC | rounded architectural D handle", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 24
    curve.bevel_depth = float(handle_spec["tube_diameter_mm"]) / 2000.0
    curve.bevel_resolution = int(handle_spec["bevel_resolution"])
    spline = curve.splines.new("POLY")
    spline.points.add(len(coordinates) - 1)
    for point, co in zip(spline.points, coordinates):
        point.co = (*co, 1.0)

    handle = bpy.data.objects.new("OBSIDIAN ARC | D-loop handle", curve)
    bpy.context.collection.objects.link(handle)
    handle["design_role"] = "Rounded squared-D loop; swept ceramic section with embedded anchors"
    handle["tube_diameter_mm"] = float(handle_spec["tube_diameter_mm"])
    return handle


def create_ceramic_material(spec: dict) -> bpy.types.Material:
    material_spec = spec["material"]
    micro = spec["microtexture"]
    material = bpy.data.materials.new("MAT | Obsidian graphite glazed ceramic")
    material.use_nodes = True
    material.diffuse_color = hex_to_linear(material_spec["base_color_hex"])
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()

    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (900, 100)
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.location = (640, 100)
    shader.inputs["Metallic"].default_value = 0.0
    shader.inputs["Roughness"].default_value = float(material_spec["roughness"])
    shader.inputs["IOR"].default_value = float(material_spec["ior"])
    shader.inputs["Coat Weight"].default_value = float(material_spec["coat_weight"])
    shader.inputs["Coat Roughness"].default_value = float(material_spec["coat_roughness"])
    if shader.inputs.get("Coat IOR"):
        shader.inputs["Coat IOR"].default_value = float(material_spec["coat_ior"])
    shader.inputs["Transmission Weight"].default_value = 0.0
    if shader.inputs.get("Subsurface Weight"):
        shader.inputs["Subsurface Weight"].default_value = 0.0

    geometry = nodes.new("ShaderNodeNewGeometry")
    geometry.location = (-1050, -450)

    broad_noise = nodes.new("ShaderNodeTexNoise")
    broad_noise.location = (-820, 360)
    broad_noise.inputs["Scale"].default_value = float(material_spec["broad_noise_scale"])
    broad_noise.inputs["Detail"].default_value = 3.0
    broad_noise.inputs["Roughness"].default_value = 0.62
    broad_noise.inputs["Distortion"].default_value = 0.28
    links.new(geometry.outputs["Position"], broad_noise.inputs["Vector"])

    broad_ramp = nodes.new("ShaderNodeValToRGB")
    broad_ramp.location = (-560, 360)
    broad_ramp.color_ramp.elements[0].position = 0.18
    broad_ramp.color_ramp.elements[0].color = hex_to_linear(material_spec["base_color_shadow_hex"])
    broad_ramp.color_ramp.elements[1].position = 0.82
    broad_ramp.color_ramp.elements[1].color = hex_to_linear(material_spec["base_color_highlight_hex"])
    links.new(broad_noise.outputs["Fac"], broad_ramp.inputs["Fac"])

    fleck_noise = nodes.new("ShaderNodeTexNoise")
    fleck_noise.location = (-820, 100)
    fleck_noise.inputs["Scale"].default_value = float(material_spec["fleck_noise_scale"])
    fleck_noise.inputs["Detail"].default_value = 2.0
    fleck_noise.inputs["Roughness"].default_value = 0.58
    links.new(geometry.outputs["Position"], fleck_noise.inputs["Vector"])

    fleck_ramp = nodes.new("ShaderNodeValToRGB")
    fleck_ramp.location = (-560, 100)
    fleck_ramp.color_ramp.elements[0].position = 0.24
    fleck_ramp.color_ramp.elements[0].color = hex_to_linear(material_spec["base_color_shadow_hex"])
    fleck_ramp.color_ramp.elements[1].position = 0.78
    fleck_ramp.color_ramp.elements[1].color = hex_to_linear(material_spec["fleck_color_hex"])
    links.new(fleck_noise.outputs["Fac"], fleck_ramp.inputs["Fac"])

    mineral_mix = nodes.new("ShaderNodeMixRGB")
    mineral_mix.location = (-260, 280)
    mineral_mix.blend_type = "MIX"
    mineral_mix.inputs["Fac"].default_value = float(material_spec["fleck_mix"])
    links.new(broad_ramp.outputs["Color"], mineral_mix.inputs[1])
    links.new(fleck_ramp.outputs["Color"], mineral_mix.inputs[2])
    links.new(mineral_mix.outputs["Color"], shader.inputs["Base Color"])

    # A physically scaled procedural microrelief: approximately 80 µm
    # surface features and a 16 µm bump distance. Keep it subtle.
    coordinate_scale = nodes.new("ShaderNodeVectorMath")
    coordinate_scale.operation = "SCALE"
    coordinate_scale.location = (-800, -440)
    coordinate_scale.inputs["Scale"].default_value = float(micro["noise_scale_per_meter"])
    links.new(geometry.outputs["Position"], coordinate_scale.inputs["Vector"])

    micro_noise = nodes.new("ShaderNodeTexNoise")
    micro_noise.location = (-560, -440)
    micro_noise.inputs["Scale"].default_value = 1.0
    micro_noise.inputs["Detail"].default_value = float(micro["detail"])
    micro_noise.inputs["Roughness"].default_value = float(micro["roughness"])
    links.new(coordinate_scale.outputs["Vector"], micro_noise.inputs["Vector"])

    roughness_map = nodes.new("ShaderNodeMapRange")
    roughness_map.location = (-260, -60)
    roughness_map.clamp = True
    roughness_map.inputs["From Min"].default_value = 0.0
    roughness_map.inputs["From Max"].default_value = 1.0
    roughness_map.inputs["To Min"].default_value = max(0.0, float(material_spec["roughness"]) - float(micro["roughness_variation"]))
    roughness_map.inputs["To Max"].default_value = min(1.0, float(material_spec["roughness"]) + float(micro["roughness_variation"]))
    links.new(micro_noise.outputs["Fac"], roughness_map.inputs["Value"])
    links.new(roughness_map.outputs["Result"], shader.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.location = (360, -200)
    bump.inputs["Strength"].default_value = float(micro["bump_strength"])
    bump.inputs["Distance"].default_value = float(micro["bump_distance_m"])
    links.new(micro_noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])

    links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    material["finish_class"] = "opaque dielectric glazed ceramic"
    material["metallic"] = 0.0
    material["ior"] = float(material_spec["ior"])
    material["roughness_target"] = float(material_spec["roughness"])
    material["coat_weight"] = float(material_spec["coat_weight"])
    material["source_type"] = "procedural_art_direction_not_physical_scan"
    material["microtexture_feature_scale_um"] = float(micro["physical_feature_scale_um"])
    material["microtexture_bump_distance_um"] = float(micro["bump_distance_m"]) * 1e6
    material["texture_policy"] = "dark low-contrast graphite flecks; no broad marble veins or white webbing"
    return material


def fuse_handle(body: bpy.types.Object, handle: bpy.types.Object,
                voxel_size_mm: float) -> bpy.types.Object:
    """Join and voxel-remesh the two ceramic components into one watertight body.

    The exact Boolean approach left non-manifold edges at the curved handle roots
    in the first 3D build. PHOTO2GEOMETRY's existing mug archetype uses this
    Blender-native voxel union for continuous ceramic transitions.
    """
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    handle.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = "OBSIDIAN ARC | fused ceramic body and D-handle"

    remesh = body.modifiers.new("UNION | watertight voxel ceramic fusion", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = float(voxel_size_mm) / 1000.0
    remesh.use_smooth_shade = True
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier=remesh.name)

    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    non_manifold = sum(1 for edge in bm.edges if not edge.is_manifold)
    boundary = sum(1 for edge in bm.edges if edge.is_boundary)
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()

    for polygon in body.data.polygons:
        polygon.use_smooth = True
    if non_manifold or boundary:
        raise RuntimeError(
            f"Voxel-fused ceramic shell failed manifold QA: "
            f"{non_manifold} non-manifold edges, {boundary} boundary edges "
            f"(voxel_size_mm={voxel_size_mm})."
        )
    body["handle_union_method"] = "Blender Voxel Remesh"
    body["handle_union_voxel_size_mm"] = float(voxel_size_mm)
    body["manifold_edges_qa"] = "passed"
    body["non_manifold_edges"] = 0
    body["boundary_edges"] = 0
    return body

def create_studio(spec: dict, output_dir: Path) -> dict[str, bpy.types.Object]:
    lighting = spec["lighting"]
    floor_mat = bpy.data.materials.new("MAT | deep graphite studio cyclorama")
    floor_mat.diffuse_color = hex_to_linear(lighting["floor_color_hex"])
    floor_mat.use_nodes = True
    floor_shader = floor_mat.node_tree.nodes.get("Principled BSDF")
    floor_shader.inputs["Base Color"].default_value = hex_to_linear(lighting["floor_color_hex"])
    floor_shader.inputs["Roughness"].default_value = float(lighting["floor_roughness"])
    bpy.ops.mesh.primitive_plane_add(size=0.5, location=(0, 0, 0.0005))
    floor = bpy.context.object
    floor.name = "STUDIO | matte graphite ground"
    floor.data.materials.append(floor_mat)

    world = bpy.data.worlds.new("WORLD | near-black charcoal") if not bpy.data.worlds else bpy.data.worlds[0]
    bpy.context.scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = hex_to_linear(lighting["world_color_hex"])
    background.inputs["Strength"].default_value = float(lighting["world_strength"])

    def area(name: str, location: tuple[float, float, float], power: float,
             size_x: float, size_y: float, color: tuple[float, float, float],
             target_point=(0.0, 0.0, 0.034)) -> None:
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.name = name
        light.data.energy = power
        light.data.shape = "RECTANGLE"
        light.data.size = size_x
        light.data.size_y = size_y
        light.data.color = color
        light.rotation_euler = (
            Vector(target_point) - light.location
        ).to_track_quat("-Z", "Y").to_euler()

    for item in lighting["softboxes"]:
        area(
            item["name"], tuple(item["location_m"]), float(item["power_w"]),
            float(item["size_x_m"]), float(item["size_y_m"]),
            tuple(item["color_rgb"])
        )

    camera_spec = spec["camera"]
    views: dict[str, bpy.types.Object] = {}
    for view in camera_spec["views"]:
        bpy.ops.object.camera_add(location=tuple(view["location_m"]))
        camera = bpy.context.object
        camera.name = "CAMERA | " + view["id"]
        target = Vector(view["target_m"])
        camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
        camera.data.type = "ORTHO"
        camera.data.ortho_scale = float(view["ortho_scale_m"])
        camera.data.lens = float(camera_spec["lens_mm"])
        views[view["id"]] = camera
    return views


def unwrap_for_web(body: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    if body.data.uv_layers:
        body.data.uv_layers.remove(body.data.uv_layers[0])
    body.data.uv_layers.new(name="UV_ObsidianARC")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(island_margin=0.018)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake_web_textures(body: bpy.types.Object, material: bpy.types.Material,
                      output_dir: Path, spec: dict) -> dict[str, str]:
    """Bake the procedural studio material to UV maps so GLB viewers retain it."""
    texture_dir = output_dir / "textures"
    texture_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    resolution = int(spec["render"]["bake_texture_resolution"])
    scene.render.bake.margin = 16
    scene.render.bake.use_clear = True
    scene.render.bake.use_pass_color = True
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False

    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")

    def new_target(name: str, colorspace: str) -> tuple[bpy.types.Image, bpy.types.Node]:
        image = bpy.data.images.new(name, width=resolution, height=resolution, alpha=False, float_buffer=False)
        image.colorspace_settings.name = colorspace
        image_node = nodes.new("ShaderNodeTexImage")
        image_node.name = "BAKE TARGET | " + name
        image_node.label = "Baked web texture | " + name
        image_node.image = image
        for node in nodes:
            node.select = False
        image_node.select = True
        nodes.active = image_node
        return image, image_node

    # Cameras and lights are also present in the studio scene. Bake only the product mesh.
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    maps: dict[str, str] = {}

    # Bake Base Color with direct/indirect illumination disabled.
    base_image, base_target = new_target("ObsidianARC_BaseColor", "sRGB")
    scene.render.bake.use_pass_color = True
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    bpy.ops.object.bake(type="DIFFUSE")
    base_path = texture_dir / "obsidian_arc_basecolor.png"
    base_image.filepath_raw = str(base_path)
    base_image.file_format = "PNG"
    base_image.save()
    base_image.pack()
    maps["base_color"] = str(base_path.relative_to(output_dir))

    # Bake tangent-space normal from the procedural ceramic microrelief.
    normal_image, normal_target = new_target("ObsidianARC_Normal", "Non-Color")
    try:
        scene.render.bake.normal_space = "TANGENT"
    except Exception:
        pass
    bpy.ops.object.bake(type="NORMAL")
    normal_path = texture_dir / "obsidian_arc_normal.png"
    normal_image.filepath_raw = str(normal_path)
    normal_image.file_format = "PNG"
    normal_image.save()
    normal_image.pack()
    maps["normal"] = str(normal_path.relative_to(output_dir))

    # Keep the editable procedural source nodes, but make baked UV maps the
    # connected material inputs. This is the glTF-compatible delivery surface.
    baked_base = nodes.new("ShaderNodeTexImage")
    baked_base.name = "P2G_BAKED_BASECOLOR"
    baked_base.label = "GLB-ready Base Color (sRGB)"
    baked_base.image = base_image
    baked_base.location = (320, 420)
    links.new(baked_base.outputs["Color"], principled.inputs["Base Color"])

    normal_tex = nodes.new("ShaderNodeTexImage")
    normal_tex.name = "P2G_BAKED_NORMAL"
    normal_tex.label = "GLB-ready tangent Normal (Non-Color)"
    normal_tex.image = normal_image
    normal_tex.location = (80, -500)
    normal_map = nodes.new("ShaderNodeNormalMap")
    normal_map.name = "P2G_BAKED_NORMAL_MAP"
    normal_map.location = (360, -420)
    links.new(normal_tex.outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], principled.inputs["Normal"])

    material["web_delivery"] = "UV unwrapped; Base Color and tangent Normal baked and packed for GLB"
    material["web_texture_resolution"] = resolution
    material["baked_basecolor"] = maps["base_color"]
    material["baked_normal"] = maps["normal"]
    return maps


def configure_render(spec: dict) -> None:
    render = spec["render"]
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = int(render["samples"])
    scene.cycles.use_denoising = True
    scene.render.resolution_x = int(render["resolution_px"][0])
    scene.render.resolution_y = int(render["resolution_px"][1])
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = float(render["exposure"])
    scene.view_settings.gamma = 1.0
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.render.image_settings.color_depth = "8"


def render_views(spec: dict, views: dict[str, bpy.types.Object], output_dir: Path) -> list[str]:
    scene = bpy.context.scene
    paths = []
    base_resolution = int(spec["render"]["resolution_px"][0])
    for view in spec["camera"]["views"]:
        view_id = view["id"]
        scene.camera = views[view_id]
        resolution = int(view.get("resolution_px", base_resolution))
        scene.render.resolution_x = resolution
        scene.render.resolution_y = resolution
        scene.render.filepath = str(
            output_dir / ("obsidian_arc_preview.png" if view_id == "hero" else f"views/{view_id}.png")
        )
        Path(scene.render.filepath).parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.render.render(write_still=True)
        paths.append(scene.render.filepath)
    return paths


def inspect_geometry(body: bpy.types.Object) -> dict:
    coordinates = [body.matrix_world @ vertex.co for vertex in body.data.vertices]
    min_corner = [min(v[i] for v in coordinates) for i in range(3)]
    max_corner = [max(v[i] for v in coordinates) for i in range(3)]
    bm = bmesh.new()
    bm.from_mesh(body.data)
    non_manifold = sum(1 for edge in bm.edges if not edge.is_manifold)
    boundary = sum(1 for edge in bm.edges if edge.is_boundary)
    bm.free()
    return {
        "vertex_count": len(body.data.vertices),
        "face_count": len(body.data.polygons),
        "bounds_m": {
            "min": [round(value, 6) for value in min_corner],
            "max": [round(value, 6) for value in max_corner],
            "size": [round(max_corner[i] - min_corner[i], 6) for i in range(3)],
        },
        "non_manifold_edges": non_manifold,
        "boundary_edges": boundary,
        "manifold": non_manifold == 0 and boundary == 0,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", default="build/obsidian_arc")
    args, _ = parser.parse_known_args(
        sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    )
    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    spec = load_spec()
    clear_scene()

    body = make_body(spec)
    handle = make_handle(spec)
    material = create_ceramic_material(spec)
    body.data.materials.append(material)
    handle.data.materials.append(material)
    body = fuse_handle(body, handle, float(spec['geometry']['union_voxel_size_mm']))

    geometry_report = inspect_geometry(body)
    if not geometry_report["manifold"]:
        raise RuntimeError("Geometry QA failed before UV generation: " + json.dumps(geometry_report))

    unwrap_for_web(body)
    views = create_studio(spec, output_dir)
    configure_render(spec)
    texture_maps = bake_web_textures(body, material, output_dir, spec)

    # Save editable procedural scene with packed, web-ready textures.
    blend_path = output_dir / "obsidian_arc.blend"
    bpy.context.scene.camera = views["hero"]
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    # GLB contains only the product; its material uses baked UV Base Color
    # and Normal maps, while studio lights/cameras remain in the .blend.
    glb_path = output_dir / "obsidian_arc.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )

    render_paths = render_views(spec, views, output_dir)
    bpy.context.scene.camera = views["hero"]
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    report = {
        "asset_id": spec["asset_id"],
        "design_name": spec["name"],
        "build_status": "success",
        "blender_version": bpy.app.version_string,
        "source_spec": SPEC_PATH.name,
        "geometry": geometry_report,
        "material": {
            "class": "opaque_dielectric_glazed_ceramic",
            "metallic": 0.0,
            "roughness": spec["material"]["roughness"],
            "ior": spec["material"]["ior"],
            "coat_weight": spec["material"]["coat_weight"],
            "microtexture_feature_scale_um": spec["microtexture"]["physical_feature_scale_um"],
            "texture_maps": texture_maps,
        },
        "render": {
            "engine": "CYCLES",
            "samples": spec["render"]["samples"],
            "resolution_px": spec["render"]["resolution_px"],
            "view_transform": "AgX",
            "views": render_paths,
        },
        "validation": {
            "geometry_build": "passed",
            "closed_manifold_mesh": geometry_report["manifold"],
            "uv_unwrap": "created",
            "glb_basecolor_and_normal_baked": True,
            "render_created": True,
            "visual_review": "pending_human_inspection",
            "physical_measurement": "art_direction_only_not_a_measured_specimen",
            "food_contact_or_manufacturing_safety": "not_evaluated",
        },
        "files": {},
    }
    required = [blend_path, glb_path, output_dir / "obsidian_arc_preview.png"] + [
        Path(path) for path in render_paths
    ] + [Path(output_dir / path) for path in texture_maps.values()]
    for path in required:
        if not path.is_file() or path.stat().st_size == 0:
            raise RuntimeError("Missing or empty build output: " + str(path))
        report["files"][str(path.relative_to(output_dir))] = path.stat().st_size

    report_path = output_dir / "build_report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("PHOTO2GEOMETRY_OBSIDIAN_ARC_OUTPUT", str(output_dir))
    for path in required + [report_path]:
        print("PHOTO2GEOMETRY_OBSIDIAN_ARC_FILE", path, path.stat().st_size)


if __name__ == "__main__":
    main()
