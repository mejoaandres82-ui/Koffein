#!/usr/bin/env python3
"""Generate a unique Blender GLB and studio poster for every Koffein product ID."""
import argparse
import hashlib
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def get_args():
    raw = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalog", required=True)
    parser.add_argument("--models", default="public/models")
    parser.add_argument("--posters", default="public/assets/products")
    return parser.parse_args(raw)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def mat(name, color, rough=0.36, metallic=0.0, transmission=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, alpha)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, alpha)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metallic
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = transmission
        elif "Transmission" in bsdf.inputs:
            bsdf.inputs["Transmission"].default_value = transmission
        bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        try:
            m.surface_render_method = "DITHERED"
        except Exception:
            pass
    return m


def put(obj, material):
    if material:
        obj.data.materials.append(material)
    return obj


def smooth(obj):
    if obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def bevel(obj, width=0.025):
    if obj.type == "MESH":
        mod = obj.modifiers.new("Soft studio edges", "BEVEL")
        mod.width = width
        mod.segments = 3
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def cube(name, loc, scale, material, radius=0.035):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    put(obj, material)
    bevel(obj, radius)
    return obj


def cylinder(name, loc, radius, depth, material, width=0.02):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=depth, location=loc)
    obj = bpy.context.object
    obj.name = name
    put(obj, material)
    bevel(obj, width)
    smooth(obj)
    return obj


def sphere(name, loc, scale, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    put(obj, material)
    smooth(obj)
    return obj


def torus(name, loc, major, minor, material, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=56, minor_segments=12, major_radius=major, minor_radius=minor, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    put(obj, material)
    smooth(obj)
    return obj


def lathe(name, profile, material, segments=64):
    verts, faces = [], []
    for radius, z in profile:
        for i in range(segments):
            angle = math.tau * i / segments
            verts.append((radius * math.cos(angle), radius * math.sin(angle), z))
    for ring in range(len(profile) - 1):
        for i in range(segments):
            a = ring * segments + i
            b = ring * segments + (i + 1) % segments
            c = (ring + 1) * segments + (i + 1) % segments
            d = (ring + 1) * segments + i
            faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    smooth(obj)
    return obj


def line(name, points, material, width=0.009):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = width
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, coords in zip(spline.points, points):
        point.co = (*coords, 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    put(obj, material)
    return obj


def palette(product):
    name = product.get("name", "").lower()
    if any(k in name for k in ("matcha", "usucha", "koicha")):
        return (0.19,0.32,0.10), (0.58,0.68,0.28), (0.04,0.04,0.035)
    if any(k in name for k in ("mango", "maracuy", "pumpkin")):
        return (0.78,0.29,0.045), (0.97,0.57,0.12), (0.035,0.03,0.025)
    if any(k in name for k in ("fresa", "mora", "good feeling")):
        return (0.48,0.075,0.14), (0.83,0.24,0.31), (0.035,0.03,0.025)
    if any(k in name for k in ("cacao", "chocolate", "mocha", "brownie")):
        return (0.18,0.055,0.025), (0.47,0.20,0.075), (0.035,0.03,0.025)
    if any(k in name for k in ("té", "jazmín", "lavanda", "abril", "chai", "cardamomo")):
        return (0.43,0.18,0.05), (0.76,0.43,0.16), (0.045,0.035,0.025)
    return (0.25,0.085,0.028), (0.77,0.43,0.15), (0.035,0.03,0.025)


def make_drink(product, rng, liquid_color, accent, ceramic):
    name = product.get("name", "").lower()
    category = product.get("category", "").lower()
    tall = any(k in name for k in ("latte", "frapp", "smoothie", "cold brew", "soda", "mineral"))
    cold = any(k in name for k in ("cold", "frapp", "smoothie", "soda", "mineral"))
    glass = cold or "té" in category or "tisanas" in category or "agua" in name
    height = 1.00 if tall else 0.72
    radius = 0.30 if tall else 0.38
    top = 0.22 + height
    glass_mat = mat("Crystal glass", (0.62,0.43,0.28), 0.08, 0, 0.68, 0.28)
    vessel_mat = glass_mat if glass else ceramic
    objects = []
    profile = [
        (radius*0.70,0.18),(radius*0.90,0.22),(radius,top-0.035),
        (radius*0.98,top),(radius*0.86,top-0.025),(radius*0.78,0.31),(radius*0.60,0.26)
    ]
    objects.append(lathe("Vessel | " + product["id"], profile, vessel_mat))
    liquid_mat = mat("Beverage", liquid_color, 0.18)
    liquid_z = top - 0.13
    objects.append(cylinder("Liquid surface", (0,0,liquid_z), radius*0.80, 0.024, liquid_mat, 0.006))
    if not glass:
        objects.append(torus("Ceramic handle", (radius*1.12,0,0.52), 0.19 if not tall else 0.16, 0.055, ceramic, (math.pi/2,0,0)))
        objects.append(torus("Copper lip", (0,0,top-0.01), radius*0.98, 0.014, mat("Copper", (0.48,0.21,0.07), 0.23, 0.68)))
        objects.append(cylinder("Saucer", (0,0,0.13), radius*1.42, 0.05, mat("Graphite ceramic", (0.045,0.04,0.035), 0.28, 0.1)))
    else:
        objects.append(torus("Glass rim", (0,0,top), radius*0.98, 0.012, glass_mat))

    if not cold and any(k in name for k in ("cappuccino","flat white","latte","matcha","usucha","koicha")):
        foam = mat("Milk foam", (0.88,0.77,0.62), 0.4)
        objects.append(cylinder("Foam", (0,0,liquid_z+0.016), radius*0.76, 0.018, foam, 0.005))
        art = mat("Latte-art crema", (0.46,0.25,0.11), 0.45)
        for idx in range(3):
            pts = []
            for step in range(16):
                y = -0.18 + step*0.024
                x = math.sin(step/15*math.tau + idx*0.55)*(0.012+idx*0.015)
                pts.append((x,y,liquid_z+0.029))
            objects.append(line("Latte art", pts, art, 0.006))
    if cold:
        ice_mat = mat("Ice", (0.68,0.80,0.84), 0.08, 0, 0.55, 0.42)
        for _ in range(3):
            ice = cube("Ice cube", (rng.uniform(-radius*.42,radius*.42),rng.uniform(-radius*.35,radius*.35),liquid_z+rng.uniform(.08,.16)), (.15,.14,.13), ice_mat, .02)
            ice.rotation_euler = (rng.uniform(-.25,.25),rng.uniform(-.25,.25),rng.random())
            objects.append(ice)
    if "frapp" in name:
        cream = mat("Whipped cream", (0.90,0.79,0.65), 0.44)
        for i in range(3):
            objects.append(sphere("Whipped cream", (0,0,top+.07+i*.04), (.18-i*.03,.18-i*.03,.07), cream))
    return objects


def make_method(product, liquid):
    name = product.get("name", "").lower()
    glass = mat("Heat-safe glass", (0.55,0.39,0.24), 0.09, 0, 0.58, 0.30)
    dark = mat("Coffee", liquid, 0.2)
    wood = mat("Walnut", (0.18,0.07,0.03), 0.45)
    metal = mat("Brushed copper", (0.48,0.21,0.07), 0.23, 0.65)
    if "chemex" in name:
        return [
            lathe("Chemex carafe",[(.16,.18),(.40,.24),(.46,.55),(.30,.95),(.17,1.16),(.13,1.18),(.13,1.10),(.23,.91),(.35,.37),(.16,.22)],glass),
            torus("Wood collar",(0,0,.82),.31,.045,wood),
            cylinder("Coffee",(0,0,.47),.34,.02,dark)
        ]
    if "aero" in name:
        return [
            cylinder("AeroPress chamber",(0,0,.72),.28,.9,glass),
            cylinder("Plunger",(0,0,1.22),.30,.13,mat("AeroPress charcoal",(.025,.025,.024),.3)),
            cylinder("Filter cap",(0,0,.24),.31,.12,metal)
        ]
    if "v60" in name:
        return [
            lathe("V60 dripper",[(.12,.68),(.42,.78),(.48,.84),(.43,.9),(.11,1.46),(.09,1.48)],mat("Ceramic dripper",(.12,.09,.07),.24)),
            cylinder("Server",(0,0,.40),.42,.28,glass),
            cylinder("Coffee",(0,0,.55),.35,.02,dark)
        ]
    return [
        cylinder("French press glass",(0,0,.70),.38,.92,glass),
        cylinder("Coffee",(0,0,.42),.35,.50,dark),
        cylinder("Press lid",(0,0,1.18),.42,.08,metal),
        cylinder("Plunger rod",(0,0,1.38),.035,.34,metal),
        sphere("Knob",(0,0,1.56),(.10,.10,.07),wood)
    ]


def make_bagel(rng):
    bread = mat("Toasted bread",(.65,.31,.09),.7)
    crust = mat("Crust",(.88,.53,.19),.66)
    cream = mat("Cream cheese",(.87,.78,.63),.5)
    green = mat("Greens",(.12,.26,.07),.72)
    red = mat("Tomato",(.60,.07,.035),.36)
    meat = mat("Filling",(.36,.13,.07),.56)
    objects = [
        torus("Bagel", (0,0,.49), .43,.18,bread),
        torus("Golden crust",(0,0,.59),.43,.075,crust),
        torus("Cream cheese",(0,0,.48),.40,.035,cream)
    ]
    for i in range(8):
        a=i*math.pi/4+rng.uniform(-.1,.1)
        objects.append(sphere("Sesame seed",(math.cos(a)*.43,math.sin(a)*.43,.68),(.032,.018,.012),mat("Sesame",(.88,.76,.50),.7)))
    for i,m in enumerate((green,red,meat)):
        a=i*2.1
        objects.append(sphere("Filling detail",(math.cos(a)*.27,math.sin(a)*.27,.64),(.16,.10,.035),m))
    return objects


def make_bowl(rng):
    ceramic=mat("Bowl ceramic",(.08,.07,.06),.30,.12)
    green=mat("Fresh greens",(.12,.27,.08),.72)
    red=mat("Tomato",(.62,.10,.045),.36)
    cheese=mat("Cheese",(.83,.72,.49),.48)
    berry=mat("Fruit",(.27,.035,.09),.38)
    objects=[lathe("Serving bowl",[(.15,.18),(.38,.22),(.52,.45),(.57,.55),(.54,.57),(.47,.46),(.34,.28),(.15,.25)],ceramic)]
    objects.append(cylinder("Bowl base",(0,0,.50),.47,.025,green))
    for i in range(17):
        a=rng.random()*math.tau
        r=rng.uniform(.06,.36)
        x,y=math.cos(a)*r,math.sin(a)*r
        objects.append(sphere("Fresh ingredient",(x,y,rng.uniform(.55,.63)),(.08,.035,.035),(green,red,cheese,berry)[i%4]))
    return objects


def make_dessert(product, rng):
    name=product.get("name","").lower()
    pastry=mat("Pastry crumb",(.58,.28,.10),.74)
    cream=mat("Vanilla cream",(.89,.78,.61),.47)
    chocolate=mat("Chocolate",(.18,.055,.025),.32)
    berry=mat("Berry",(.48,.045,.09),.38)
    if "brownie" in name:
        return [cube("Brownie",(0,0,.42),(.92,.72,.42),chocolate,.09),
                sphere("Chocolate garnish",(.12,.08,.66),(.12,.08,.035),cream)]
    if "galleta" in name or "cookie" in name:
        objs=[cylinder("Cookie",(0,0,.35),.51,.18,pastry,.055)]
        for _ in range(8):
            objs.append(sphere("Chocolate chip",(rng.uniform(-.35,.35),rng.uniform(-.35,.35),.45),(.045,.045,.025),chocolate))
        return objs
    if "pie" in name or "strudel" in name:
        return [cube("Pastry slice",(0,0,.42),(.92,.58,.42),pastry,.10),
                cube("Filling layer",(0,0,.62),(.83,.49,.09),cream,.06),
                sphere("Fruit garnish",(.10,.06,.70),(.11,.08,.04),berry)]
    return [cylinder("Cake base",(0,0,.36),.48,.22,pastry,.035),
            cylinder("Cream layer",(0,0,.50),.48,.10,cream,.02),
            cylinder("Cake top",(0,0,.63),.46,.17,cream,.06),
            sphere("Berry garnish",(.18,.10,.77),(.07,.055,.06),berry)]


def make_coffee_bag():
    bag=mat("Matte charcoal coffee pouch",(.025,.023,.021),.31)
    label=mat("Warm paper label",(.73,.56,.35),.62)
    copper=mat("Copper foil",(.45,.20,.065),.22,.62)
    bean=mat("Roasted beans",(.12,.045,.018),.4)
    return [cube("Coffee pouch",(0,0,.72),(.78,.38,1.12),bag,.09),
            cube("Top seal",(0,0,1.30),(.79,.39,.12),bag,.025),
            cube("Front label",(0,-.198,.76),(.58,.018,.58),label,.025),
            cube("Copper label band",(0,-.212,1.02),(.56,.012,.035),copper,.006),
            sphere("Coffee bean",(-.36,-.24,.15),(.07,.045,.035),bean),
            sphere("Coffee bean",(.34,-.21,.15),(.07,.045,.035),bean)]


def make_extra(product, liquid):
    name=product.get("name","").lower()
    if "leche" in name:
        paper=mat("Milk carton",(.84,.78,.67),.5)
        cap=mat("Cap",(.35,.25,.14),.35)
        return [cube("Milk carton",(0,0,.58),(.58,.46,1.0),paper,.06),
                cylinder("Carton cap",(.18,-.03,1.10),.06,.06,cap)]
    sauce=mat("Complement",liquid,.25)
    ceramic=mat("Small dish",(.075,.065,.055),.25,.12)
    return [lathe("Complement dish",[(.13,.18),(.35,.20),(.44,.28),(.42,.32),(.34,.25),(.13,.22)],ceramic),
            cylinder("Complement",(0,0,.30),.34,.018,sauce)]


def build_product(product):
    seed=int(hashlib.sha256(product["id"].encode("utf8")).hexdigest()[:8],16)
    rng=random.Random(seed)
    liquid,accent,cup_color=palette(product)
    ceramic=mat("Koffein charcoal ceramic",cup_color,.24,.08)
    segment=product.get("segment","")
    category=product.get("category","").lower()
    if segment=="Café en grano":
        return make_coffee_bag()
    if segment=="Extras":
        return make_extra(product,liquid)
    if segment=="Alimentos":
        if "bagel" in category:
            return make_bagel(rng)
        if "bowl" in category:
            return make_bowl(rng)
        return make_dessert(product,rng)
    if category=="Métodos":
        return make_method(product,liquid)
    return make_drink(product,rng,liquid,accent,ceramic)


def setup_studio():
    stage=mat("Obsidian display plinth",(.025,.023,.021),.24,.17)
    floor=mat("Studio floor",(.018,.016,.014),.46)
    copper=mat("Copper stage ring",(.45,.19,.055),.24,.72)
    cylinder("Obsidian display plinth",(0,0,-.035),.91,.17,stage,.035)
    torus("Copper plinth ring",(0,0,.015),.88,.012,copper)
    cube("Studio floor",(0,0,-.17),(200,200,.08),floor,.01)

    world=bpy.data.worlds.new("Koffein dark studio") if not bpy.data.worlds else bpy.data.worlds[0]
    bpy.context.scene.world=world
    world.use_nodes=True
    world.node_tree.nodes["Background"].inputs["Color"].default_value=(.025,.018,.012,1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value=.32

    def area(name,loc,power,color,size):
        data=bpy.data.lights.new(name,"AREA")
        data.energy=power
        data.color=color
        data.shape="DISK"
        data.size=size
        obj=bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(obj)
        obj.location=loc
        obj.rotation_euler=(Vector((0,0,.62))-obj.location).to_track_quat("-Z","Y").to_euler()

    area("Warm key",(3.5,-4,5.5),850,(1,.68,.39),4)
    area("Soft fill",(-3,-2,2.8),520,(1,.88,.73),3.5)
    area("Copper rim",(1,3,4.2),1100,(1,.39,.12),2.5)

    camera_data=bpy.data.cameras.new("Koffein product camera")
    camera=bpy.data.objects.new("Koffein product camera",camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location=(3,-5.2,3.2)
    target=Vector((0,0,.62))
    camera.rotation_euler=(target-camera.location).to_track_quat("-Z","Y").to_euler()
    camera_data.lens=58
    bpy.context.scene.camera=camera


def build_one(product, model_dir, poster_dir):
    clear_scene()
    model_objects=build_product(product)
    setup_studio()
    scene=bpy.context.scene
    try:
        scene.render.engine="CYCLES"
        scene.cycles.samples=12
        scene.cycles.use_denoising=True
        scene.cycles.device="CPU"
    except Exception:
        scene.render.engine="BLENDER_EEVEE_NEXT"
    scene.render.resolution_x=512
    scene.render.resolution_y=512
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="JPEG"
    scene.render.image_settings.quality=88
    scene.render.filepath=str(poster_dir/(product["id"]+".jpg"))
    try:
        scene.view_settings.view_transform="AgX"
    except Exception:
        pass
    scene.camera.data.dof.use_dof=True
    scene.camera.data.dof.focus_distance=5.7
    scene.camera.data.dof.aperture_fstop=5.6
    bpy.ops.render.render(write_still=True)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in model_objects:
        obj.select_set(True)
    if model_objects:
        bpy.context.view_layer.objects.active=model_objects[0]
    output=model_dir/(product["id"]+".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(output), export_format="GLB", use_selection=True,
        export_apply=True, export_texcoords=True, export_normals=True,
        export_materials="EXPORT"
    )
    return output


def main():
    args=get_args()
    catalog=json.loads(Path(args.catalog).read_text(encoding="utf8"))
    model_dir=Path(args.models)
    poster_dir=Path(args.posters)
    model_dir.mkdir(parents=True,exist_ok=True)
    poster_dir.mkdir(parents=True,exist_ok=True)
    assets={}
    for index,product in enumerate(catalog,1):
        print("[{}/{}] Building {}".format(index,len(catalog),product["id"]),flush=True)
        glb=build_one(product,model_dir,poster_dir)
        assets[product["id"]]={
            "status":"ready",
            "model":"/models/"+glb.name,
            "poster":"/assets/products/"+product["id"]+".jpg",
            "kind":"procedural-concept",
            "approval":"pending-koffein-review"
        }
    manifest={
        "schemaVersion":1,
        "generator":"Koffein 3D Product Foundry / Blender procedural geometry",
        "catalogCount":len(catalog),
        "assets":assets,
        "notice":"Concept models and rendered posters. Not verified photographs or exact replicas of Koffein recipes, glassware, portions, or plating."
    }
    (model_dir/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    print("Generated {} unique GLB models and posters.".format(len(assets)),flush=True)


if __name__=="__main__":
    main()
