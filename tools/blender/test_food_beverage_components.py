#!/usr/bin/env python3
"""Blender-background smoke tests for measured-vessel beverage primitives."""
from pathlib import Path
import sys
HERE=Path(__file__).resolve().parent
if str(HERE) not in sys.path: sys.path.insert(0,str(HERE))
import bmesh
import bpy
import food_beverage_components as components

def run():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    # Synthetic TEST FIXTURE only. This is not a Koffein cup measurement.
    test_profile=[[18.0,3.0],[22.0,7.0],[26.0,16.0],[29.0,31.0],[30.0,42.0]]
    assert components.radius_at_height(components.validate_interior_profile(test_profile),20.0)>0
    espresso=components.create_pbr_material("TEST Espresso",{"base_color_srgb":"#2B120A","roughness":0.16,"ior":1.333})
    foam=components.create_pbr_material("TEST Foam",{"base_color_srgb":"#F3EBDD","roughness":0.48,"ior":1.38})
    ice=components.create_pbr_material("TEST Ice",{"base_color_srgb":"#C9E3EC","roughness":0.08,"ior":1.31,"transmission":0.78})
    liquid=components.create_liquid_volume("TEST Liquid",test_profile,32.0,espresso,radial_segments=48,wall_clearance_mm=0.7,meniscus_depth_mm=0.4)
    assert liquid.type=="MESH" and len(liquid.data.polygons)>0
    bm=bmesh.new(); bm.from_mesh(liquid.data)
    non_manifold=[edge for edge in bm.edges if not edge.is_manifold]
    bm.free()
    assert not non_manifold,"Liquid volume must be a closed manifold mesh"
    surface=components.create_surface_layer("TEST Crema",27.0,32.0,0.7,foam,radial_segments=48)
    ice_objects=components.create_ice_cluster("TEST Ice",test_profile,32.0,[5.0,5.0,5.0],2,ice,seed=42,wall_clearance_mm=1.0)
    assert surface.type=="MESH" and len(ice_objects)==2
    try: components.create_liquid_volume("TEST invalid",test_profile,99.0,espresso)
    except ValueError: pass
    else: raise AssertionError("Fill level outside vessel profile must be rejected")
    print("FOOD_BEVERAGE_COMPONENTS_TESTS_PASSED")
    print("Created closed liquid volume, crema/foam layer and {} test ice components.".format(len(ice_objects)))
if __name__=="__main__": run()
