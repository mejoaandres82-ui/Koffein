from __future__ import annotations
import hashlib, json, math, struct, zipfile
from pathlib import Path
import cv2
import numpy as np
import trimesh
from PIL import Image

OUT = Path(__file__).resolve().parent
H, R, BOTTOM = 65.8, 41.3, 7.4
SEGMENTS, PROFILE_STEPS, SIZE, SEED = 512, 12, 1024, 20261207
TEXTURE_SIZE = SIZE
PROFILE = [
    (29.0,0.0),(33.0,0.0),(35.2,.12),(36.8,.50),(38.0,1.30),(39.1,2.60),
    (39.85,4.30),(40.25,6.20),(40.50,9.0),(40.68,14.0),(40.85,24.0),
    (41.0,36.0),(41.08,48.0),(41.10,55.0),(41.05,59.0),(40.98,61.5),
    (40.86,63.0),(40.60,64.4),(40.15,65.35),(39.50,65.85),(36.65,65.85),
    (36.15,65.55),(35.90,64.90),(35.85,63.70),(36.35,59.0),(36.38,50.0),
    (36.35,38.0),(36.20,26.0),(35.95,16.0),(35.55,11.0),(34.60,8.40),
    (32.0,7.40),(29.0,7.40),
]

def catmull(points=PROFILE, steps=PROFILE_STEPS):
    p=np.asarray(points,dtype=np.float64); out=[]
    for i in range(len(p)-1):
        p0,p1=p[max(0,i-1)],p[i]; p2,p3=p[i+1],p[min(len(p)-1,i+2)]
        for j in range(steps):
            t=j/steps; t2=t*t; t3=t2*t
            q=.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t2+(-p0+3*p1-3*p2+p3)*t3)
            out.append(q)
    out.append(p[-1]); a=np.asarray(out); a[:,0]=np.maximum(a[:,0],0); a[:,1]=np.maximum(a[:,1],0)
    return a

def lathe_mesh(profile=PROFILE,segments=SEGMENTS):
    p=catmull(profile); arc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; total=float(arc[-1])
    verts=[]; uvs=[]
    for (r,z),s in zip(p,arc):
        for j in range(segments):
            a=2*math.pi*j/segments; verts.append((r*math.cos(a),r*math.sin(a),z)); uvs.append((j/segments,float(s/total)))
    faces=[]; nr=len(p)
    for i in range(nr-1):
        for j in range(segments):
            jn=(j+1)%segments; a=i*segments+j; b=i*segments+jn; c=(i+1)*segments+jn; d=(i+1)*segments+j
            faces.extend(((a,b,c),(a,c,d)))
    bottom=len(verts); verts.append((0,0,0)); uvs.append((.5,0))
    inner=len(verts); verts.append((0,0,BOTTOM)); uvs.append((.5,1))
    row=(nr-1)*segments
    for j in range(segments):
        jn=(j+1)%segments; faces.extend(((bottom,jn,j),(inner,row+j,row+jn)))
    mesh=trimesh.Trimesh(vertices=np.asarray(verts),faces=np.asarray(faces),process=True)
    mesh.visual=trimesh.visual.TextureVisuals(uv=np.asarray(uvs)); trimesh.repair.fix_normals(mesh)
    return mesh,total

def periodic_noise(rng,size,grid):
    coarse=rng.normal(0,1,(grid,grid)).astype(np.float32); tiled=np.tile(coarse,(3,3))
    x=np.linspace(0,grid,size,endpoint=False,dtype=np.float32); y=x.copy()
    mx=np.broadcast_to((grid+x)[None,:],(size,size)).copy(); my=np.broadcast_to((grid+y)[:,None],(size,size)).copy()
    n=cv2.remap(tiled,mx,my,interpolation=cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
    n-=n.mean(); n/=n.std()+1e-8
    return n

def make_maps():
    rng=np.random.default_rng(SEED); n1=periodic_noise(rng,SIZE,24); n2=periodic_noise(rng,SIZE,112)
    n3=periodic_noise(rng,SIZE,420); n4=periodic_noise(rng,SIZE,1050)
    y=np.arange(SIZE,dtype=np.float32)[:,None]
    throw=np.repeat(np.sin(y/13*2*math.pi+.18*np.sin(y/73)),SIZE,axis=1)
    fade=np.ones(SIZE,dtype=np.float32); fade[:75]=np.linspace(.12,1,75); fade[-120:]=np.linspace(1,.1,120); throw*=fade[:,None]
    height=.0018*n1+.0015*n2+.00115*n3+.00055*n4+.00048*throw
    rough=np.clip(.255+.012*n1+.010*n2+.007*n3,.215,.305)
    for _ in range(850):
        yy=int(rng.integers(SIZE)); xx=int(rng.integers(SIZE)); rad=int(rng.choice((1,1,1,2)))
        y0=max(0,yy-2*rad); y1=min(SIZE,yy+2*rad+1); x0=max(0,xx-2*rad); x1=min(SIZE,xx+2*rad+1)
        gy,gx=np.mgrid[y0:y1,x0:x1]; pit=np.exp(-(((gy-yy)**2+(gx-xx)**2)/(rad*rad+1e-5))*1.7)
        height[y0:y1,x0:x1]-=.0014*pit; rough[y0:y1,x0:x1]+=.025*pit
    rough=np.clip(rough,.215,.34)
    tonal=.52*n1+.26*n2+.12*n3; base=np.empty((SIZE,SIZE,3),np.uint8)
    for c,lvl in enumerate((10,10.2,11)): base[:,:,c]=np.clip(lvl+.9*tonal+rng.normal(0,.22,(SIZE,SIZE)),7,14).astype(np.uint8)
    du,dv=np.gradient(height); mmu=(2*math.pi*40.8)/SIZE; mmv=150/SIZE
    sx=-(du/mmu)*3.2; sy=-(dv/mmv)*3.2; inv=1/np.sqrt(sx*sx+sy*sy+1)
    normal=np.clip(np.stack((128+127*sx*inv,128+127*sy*inv,128+127*inv),axis=-1),0,255).astype(np.uint8)
    orm=np.zeros((SIZE,SIZE,3),np.uint8); orm[:,:,0]=255; orm[:,:,1]=(rough*255).astype(np.uint8)
    Image.fromarray(base).save(OUT/'reference_black_basecolor.png',optimize=True)
    Image.fromarray(normal).save(OUT/'reference_normal.png',optimize=True)
    Image.fromarray(orm).save(OUT/'reference_orm.png',optimize=True)
    h=height-height.min(); h=h/(h.max()+1e-9)
    Image.fromarray(np.clip(h*65535,0,65535).astype(np.uint16)).save(OUT/'reference_microheight_16bit.png',optimize=True)
    return Image.open(OUT/'reference_black_basecolor.png'),Image.open(OUT/'reference_orm.png'),Image.open(OUT/'reference_normal.png')

def patch_clearcoat(path):
    data=Path(path).read_bytes(); magic,ver,_=struct.unpack_from('<4sII',data,0)
    if magic!=b'glTF' or ver!=2: raise ValueError('Bad GLB')
    n,typ=struct.unpack_from('<I4s',data,12)
    if typ!=b'JSON': raise ValueError('Missing GLB JSON chunk')
    doc=json.loads(data[20:20+n].decode().rstrip(' \0')); used=doc.setdefault('extensionsUsed',[])
    if 'KHR_materials_clearcoat' not in used: used.append('KHR_materials_clearcoat')
    for mat in doc.get('materials',[]): mat.setdefault('extensions',{})['KHR_materials_clearcoat']={'clearcoatFactor':.14,'clearcoatRoughnessFactor':.22}
    chunk=json.dumps(doc,separators=(',',':')).encode(); chunk+=b' '*((-len(chunk))%4); rest=data[20+n:]
    total=12+8+len(chunk)+len(rest); Path(path).write_bytes(struct.pack('<4sII',b'glTF',2,total)+struct.pack('<I4s',len(chunk),b'JSON')+chunk+rest)

def main():
    base,orm,normal=make_maps(); mesh,arc=lathe_mesh()
    material=trimesh.visual.material.PBRMaterial(name='OBSIDIAN | deep black satin ceramic',baseColorFactor=[255,255,255,255],baseColorTexture=base,metallicFactor=0.0,roughnessFactor=1.0,metallicRoughnessTexture=orm,normalTexture=normal,doubleSided=False)
    mesh.visual.material=material
    glbmesh=mesh.copy(); glbmesh.vertices*=.001
    single=trimesh.Scene(); single.add_geometry(glbmesh,geom_name='OBSIDIAN black ceramic cup',node_name='OBSIDIAN black ceramic cup')
    single_path=OUT/'obsidian_reference_cup.glb'; single.export(single_path); patch_clearcoat(single_path)
    pair=trimesh.Scene(); pair.add_geometry(glbmesh.copy(),geom_name='Foreground cup',node_name='Foreground cup')
    back=glbmesh.copy(); back.apply_scale(.84); pair.add_geometry(back,geom_name='Background cup',node_name='Background cup',transform=trimesh.transformations.translation_matrix((-.105,.09,0)))
    pair_path=OUT/'obsidian_reference_cup_pair.glb'; pair.export(pair_path); patch_clearcoat(pair_path)
    mesh.export(OUT/'obsidian_reference_cup.obj'); mesh.export(OUT/'obsidian_reference_cup.stl')
    (OUT/'material.mtl').write_text('newmtl OBSIDIAN_Black_Satin\nKa 0.012 0.012 0.014\nKd 0.04 0.04 0.045\nKs 0.22 0.22 0.22\nNs 52.0\nd 1.0\nillum 2\nmap_Kd reference_black_basecolor.png\n',encoding='utf-8')
    obj=OUT/'obsidian_reference_cup.obj'; obj.write_text(obj.read_text().replace('usemtl OBSIDIAN | deep black satin ceramic','usemtl OBSIDIAN_Black_Satin'))
    loaded=trimesh.load(single_path,force='scene'); g=list(loaded.geometry.values())
    pload=trimesh.load(pair_path,force='scene'); pg=list(pload.geometry.values())
    assert len(g)==1 and g[0].is_watertight and g[0].body_count==1
    assert len(pg)==2 and all(x.is_watertight and x.body_count==1 for x in pg)
    doc={'name':'OBSIDIAN / Reference Cup — realism pass 3','units':'mm','dimensions':{'height':65.9,'maximum_outer_diameter':82.2,'opening_diameter':73.3,'nominal_wall_thickness':4.6,'bottom_thickness':BOTTOM},'morphology':'low cylindrical handleless cup; near-vertical wall; rounded lower transition; softened lip; actual inner wall and floor','material':{'type':'black glazed ceramic dielectric','metallic_factor':0.0,'roughness_factor':1.0,'roughness_source':'ORM.g','roughness_mean':float(np.asarray(orm)[:,:,1].mean()/255),'ior':1.48,'clearcoat_factor':.14,'clearcoat_roughness':.22,'maps':'1024x1024 basecolor sRGB, normal Non-Color, ORM Non-Color, 16-bit microheight'},'mesh':{'radial_segments':SEGMENTS,'profile_steps':PROFILE_STEPS,'vertices':len(mesh.vertices),'faces':len(mesh.faces),'components':mesh.body_count,'watertight':mesh.is_watertight,'winding_consistent':mesh.is_winding_consistent,'glb_units':'metres','obj_stl_units':'millimetres','profile_arc_length_mm':arc},'pair_glb':{'mesh_count':len(pg),'all_watertight':all(x.is_watertight for x in pg)},'limitations':['Dimensions inferred from a photograph, not measured from a physical sample.','Microgeometry is represented by normal and bump source maps, not full geometric displacement.','Look-development glaze; no manufacturing or food-contact certification.']}
    (OUT/'obsidian_reference_cup_spec.json').write_text(json.dumps(doc,indent=2))
    files=['obsidian_reference_cup.glb','obsidian_reference_cup_pair.glb','obsidian_reference_cup.obj','obsidian_reference_cup.stl','material.mtl','obsidian_reference_cup_spec.json','reference_black_basecolor.png','reference_normal.png','reference_orm.png','reference_microheight_16bit.png','requirements.txt','build_reference_cup_realism_v2.py','build_blender_scene.py','README.md']
    hashes={f:{'bytes':(OUT/f).stat().st_size,'sha256':hashlib.sha256((OUT/f).read_bytes()).hexdigest()} for f in files if (OUT/f).exists()}
    (OUT/'build_manifest.json').write_text(json.dumps({'build':'obsidian-reference-cup-realism-v3','files':hashes},indent=2))
    core=files+['build_manifest.json']
    with zipfile.ZipFile(OUT/'obsidian_reference_cup_realism_v2_package.zip','w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
        for f in core:
            if (OUT/f).is_file(): z.write(OUT/f,arcname=f)
    print(json.dumps({'single_glb_bytes':single_path.stat().st_size,'pair_glb_bytes':pair_path.stat().st_size,'vertices':len(mesh.vertices),'faces':len(mesh.faces),'watertight':mesh.is_watertight,'pair_watertight':all(x.is_watertight for x in pg)},indent=2))

if __name__=='__main__': main()
