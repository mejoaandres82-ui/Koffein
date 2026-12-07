"""Reusable Blender geometry primitives for beverages.

All geometry dimensions are explicit inputs. The caller must supply a measured
interior vessel profile and confirmed fill height; this module invents neither.
PBR preset parameters are render look-development values, not lab measurements.
"""
from __future__ import annotations
import math
import random
from typing import Any, Dict, List, Sequence, Tuple
try:
    import bpy  # type: ignore
except ImportError:
    bpy = None
MM_TO_M = 0.001

def _require_blender() -> None:
    if bpy is None:
        raise RuntimeError("Run this module through Blender's Python runtime")

def validate_interior_profile(profile_mm: Sequence[Sequence[float]]) -> List[Tuple[float,float]]:
    if not isinstance(profile_mm,(list,tuple)) or len(profile_mm)<3:
        raise ValueError("interior_profile_mm must contain at least three [radius_mm, z_mm] points")
    result=[]; previous_z=-math.inf
    for index,point in enumerate(profile_mm):
        if not isinstance(point,(list,tuple)) or len(point)!=2:
            raise ValueError("Invalid vessel profile point {}".format(index))
        radius,z_value=float(point[0]),float(point[1])
        if not math.isfinite(radius) or not math.isfinite(z_value) or radius<=0 or z_value<0:
            raise ValueError("Vessel profile values must be finite; radius > 0 and z >= 0")
        if z_value<=previous_z:
            raise ValueError("Vessel profile z coordinates must increase strictly")
        previous_z=z_value; result.append((radius,z_value))
    return result

def radius_at_height(profile: Sequence[Tuple[float,float]], z_mm: float) -> float:
    if z_mm<profile[0][1] or z_mm>profile[-1][1]:
        raise ValueError("Requested height is outside the measured vessel profile")
    for index in range(1,len(profile)):
        r0,z0=profile[index-1]; r1,z1=profile[index]
        if z_mm<=z1:
            ratio=(z_mm-z0)/(z1-z0)
            return r0+(r1-r0)*ratio
    return profile[-1][0]

def _assign_material(obj: Any, material: Any) -> None:
    if material is not None: obj.data.materials.append(material)

def create_liquid_volume(name: str, interior_profile_mm: Sequence[Sequence[float]],
                         fill_height_mm: float, material: Any, radial_segments: int=96,
                         wall_clearance_mm: float=0.6, meniscus_depth_mm: float=0.55) -> Any:
    """Create a closed liquid mesh following the vessel's measured inner profile."""
    _require_blender()
    profile=validate_interior_profile(interior_profile_mm)
    fill=float(fill_height_mm); floor_z=profile[0][1]
    if not floor_z<fill<=profile[-1][1]:
        raise ValueError("fill_height_mm must lie above the interior floor and at/below the measured rim")
    if radial_segments<24: raise ValueError("radial_segments must be >= 24")
    if wall_clearance_mm<0 or meniscus_depth_mm<0: raise ValueError("Clearance and meniscus depth cannot be negative")
    sample_z=[floor_z]; sample_z.extend(z for _,z in profile if floor_z<z<fill); sample_z.append(fill)
    sample_z=sorted(set(sample_z))
    vertices=[]; faces=[]
    def add_ring(radius_mm,z_mm):
        start=len(vertices); radius_m=radius_mm*MM_TO_M; z_m=z_mm*MM_TO_M
        for segment in range(radial_segments):
            angle=math.tau*segment/radial_segments
            vertices.append((radius_m*math.cos(angle),radius_m*math.sin(angle),z_m))
        return start
    side_rings=[]
    for z_mm in sample_z:
        radius_mm=radius_at_height(profile,z_mm)-wall_clearance_mm
        if radius_mm<=0: raise ValueError("Wall clearance collapses the liquid radius at z={}".format(z_mm))
        side_rings.append(add_ring(radius_mm,z_mm))
    for lower,upper in zip(side_rings[:-1],side_rings[1:]):
        for segment in range(radial_segments):
            nxt=(segment+1)%radial_segments
            faces.append((lower+segment,lower+nxt,upper+nxt,upper+segment))
    bottom_center=len(vertices); vertices.append((0.0,0.0,floor_z*MM_TO_M))
    first_ring=side_rings[0]
    for segment in range(radial_segments):
        nxt=(segment+1)%radial_segments
        faces.append((bottom_center,first_ring+nxt,first_ring+segment))
    top_radius=radius_at_height(profile,fill)-wall_clearance_mm
    previous_ring=side_rings[-1]; top_steps=5
    for step in range(1,top_steps+1):
        ratio=1.0-step/(top_steps+1.0)
        next_ring=add_ring(top_radius*ratio,fill-meniscus_depth_mm*(1.0-ratio)**2)
        for segment in range(radial_segments):
            nxt=(segment+1)%radial_segments
            faces.append((previous_ring+segment,previous_ring+nxt,next_ring+nxt,next_ring+segment))
        previous_ring=next_ring
    center_top=len(vertices); vertices.append((0.0,0.0,(fill-meniscus_depth_mm)*MM_TO_M))
    for segment in range(radial_segments):
        nxt=(segment+1)%radial_segments
        faces.append((previous_ring+segment,previous_ring+nxt,center_top))
    mesh=bpy.data.meshes.new(name+" | closed liquid mesh")
    mesh.from_pydata(vertices,[],faces); mesh.validate(verbose=True); mesh.update()
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj)
    _assign_material(obj,material)
    obj["asset_role"]="beverage_liquid_volume"
    obj["vessel_profile_source"]="measured_input_required"
    obj["fill_height_mm"]=fill
    obj["wall_clearance_mm"]=float(wall_clearance_mm)
    return obj

def create_surface_layer(name: str, radius_mm: float, z_mm: float, thickness_mm: float,
                         material: Any, radial_segments: int=96, bevel_mm: float=0.12) -> Any:
    """Create a thin, independently materialled crema / milk-foam surface."""
    _require_blender()
    radius=float(radius_mm); thickness=float(thickness_mm)
    if radius<=0 or thickness<=0: raise ValueError("Surface radius and thickness must be positive configured inputs")
    bpy.ops.mesh.primitive_cylinder_add(vertices=max(24,int(radial_segments)),radius=radius*MM_TO_M,
        depth=thickness*MM_TO_M,location=(0.0,0.0,(float(z_mm)+thickness/2.0)*MM_TO_M))
    obj=bpy.context.object; obj.name=name; _assign_material(obj,material)
    if bevel_mm>0:
        modifier=obj.modifiers.new(name+" | softened meniscus edge","BEVEL")
        modifier.width=min(bevel_mm*MM_TO_M,thickness*MM_TO_M*0.45); modifier.segments=3
        obj.modifiers.new(name+" | weighted normals","WEIGHTED_NORMAL")
    obj["asset_role"]="beverage_surface_layer"
    return obj

def create_ice_cluster(name: str, interior_profile_mm: Sequence[Sequence[float]],
                       fill_height_mm: float, cube_dimensions_mm: Sequence[float],
                       count: int, material: Any, seed: int=1, wall_clearance_mm: float=1.0) -> List[Any]:
    """Place rounded ice meshes only where their radial footprint and height fit."""
    _require_blender()
    profile=validate_interior_profile(interior_profile_mm); fill=float(fill_height_mm)
    if len(cube_dimensions_mm)!=3 or any(float(value)<=0 for value in cube_dimensions_mm):
        raise ValueError("cube_dimensions_mm must contain three positive values")
    sx,sy,sz=[float(value)*MM_TO_M for value in cube_dimensions_mm]
    count=int(count)
    if count<0 or count>32: raise ValueError("Ice count must be between 0 and 32")
    rng=random.Random(int(seed)); created=[]
    z_min=profile[0][1]+float(cube_dimensions_mm[2])/2.0
    z_max=fill-float(cube_dimensions_mm[2])/2.0
    if z_max<z_min and count: raise ValueError("Ice cubes do not fit vertically inside the supplied liquid height")
    attempts=0
    while len(created)<count and attempts<count*80:
        attempts+=1
        z_center=rng.uniform(z_min,z_max) if z_max>z_min else z_min
        inner_radius=radius_at_height(profile,z_center)-wall_clearance_mm
        half_diagonal=math.sqrt(float(cube_dimensions_mm[0])**2+float(cube_dimensions_mm[1])**2)/2.0
        max_center_radius=inner_radius-half_diagonal
        if max_center_radius<=0: break
        polar=rng.uniform(0.0,math.tau); radial=max_center_radius*math.sqrt(rng.random())
        x=radial*math.cos(polar)*MM_TO_M; y=radial*math.sin(polar)*MM_TO_M
        bpy.ops.mesh.primitive_cube_add(size=1.0,location=(x,y,z_center*MM_TO_M))
        obj=bpy.context.object; obj.name="{} {:02d}".format(name,len(created)+1)
        obj.dimensions=(sx,sy,sz); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        bevel=obj.modifiers.new("Ice edge bevel","BEVEL")
        bevel.width=min(0.8*MM_TO_M,min(sx,sy,sz)*0.18); bevel.segments=3
        obj.modifiers.new("Ice weighted normals","WEIGHTED_NORMAL"); _assign_material(obj,material)
        obj["asset_role"]="beverage_ice_component"; created.append(obj)
    if len(created)!=count:
        raise ValueError("Could place only {} of {} requested ice components inside the measured vessel".format(len(created),count))
    return created

def _srgb_to_linear(value: float) -> float:
    return value/12.92 if value<=0.04045 else ((value+0.055)/1.055)**2.4

def create_pbr_material(name: str, preset: Dict[str,Any]) -> Any:
    """Create a Principled BSDF from an explicitly labelled lookdev preset."""
    _require_blender()
    hex_value=str(preset.get("base_color_srgb","#FFFFFF")).lstrip("#")
    if len(hex_value)!=6: raise ValueError("base_color_srgb must be a six-digit hex colour")
    rgb=[_srgb_to_linear(int(hex_value[index:index+2],16)/255.0) for index in (0,2,4)]
    material=bpy.data.materials.new(name=name); material.diffuse_color=(*rgb,1.0); material.use_nodes=True
    shader=material.node_tree.nodes.get("Principled BSDF")
    if shader is None: raise RuntimeError("Principled BSDF node is unavailable")
    assignments={"Base Color":(*rgb,1.0),"Metallic":float(preset.get("metallic",0.0)),
                 "Roughness":float(preset.get("roughness",0.35)),"IOR":float(preset.get("ior",1.38))}
    for socket_name,value in assignments.items():
        socket=shader.inputs.get(socket_name)
        if socket is not None: socket.default_value=value
    transmission=shader.inputs.get("Transmission Weight") or shader.inputs.get("Transmission")
    if transmission is not None: transmission.default_value=float(preset.get("transmission",0.0))
    coat=shader.inputs.get("Coat Weight") or shader.inputs.get("Clearcoat")
    if coat is not None: coat.default_value=float(preset.get("coat",0.0))
    material["parameter_source"]="uncalibrated_artistic_lookdev_preset"
    return material
