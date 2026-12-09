"""Studio views of the assembled halo / bezel pieces. Run in Blender 4 (Cycles CPU).

Example: blender -b -t 5 -P scripts/render-paired-catalogue.py -- --cut round
Input meshes and original settings use physical mm. The original diamond coordinates
register the catalogue photographs; the actual completed metal and gem meshes set
every visible outline, occlusion and dimension.
"""
import argparse
import json
import math
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "public/images"
MATERIALS = json.loads((ROOT / "lib/studio-materials.json").read_text())
CUTS = "round oval pear marquise emerald princess asscher cushion radiant heart".split()
parser = argparse.ArgumentParser()
parser.add_argument("--data", type=Path, default=Path("/tmp/daniely-paired"))
parser.add_argument("--cut", nargs="+", choices=CUTS, default=CUTS)
parser.add_argument("--weight", type=int, default=100)
parser.add_argument("--product", nargs="+", choices=["ear","bracelet"], default=["ear","bracelet"])
parser.add_argument("--style", nargs="+", choices=["halo","bezel"], default=["halo","bezel"])
parser.add_argument("--samples", type=int, default=24)
parser.add_argument("--pixels", type=int, default=700)
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
scratch = tempfile.TemporaryDirectory()
tmp = Path(scratch.name)


def mesh_object(name, vertices, faces, normals=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices.tolist(), [], faces.tolist())
    data.update()
    if name == "Metal":
        data.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
        if normals is not None and normals.shape == vertices.shape:
            data.normals_split_custom_set_from_vertices(normals.tolist())
    obj = bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def shader(name, kind, **settings):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    nodes.clear()
    bsdf=nodes.new(kind)
    for key,val in settings.items(): bsdf.inputs[key].default_value=val
    out=nodes.new("ShaderNodeOutputMaterial")
    mat.node_tree.links.new(bsdf.outputs[0],out.inputs["Surface"])
    return mat


def crown_material(cut):
    mat=shader("Diamond "+cut,"ShaderNodeBsdfGlass",Color=(.996,.998,1,1),IOR=2.417,Roughness=.001)
    tree=mat.node_tree
    nodes=tree.nodes
    glass=nodes.get("Glass BSDF")
    texture=nodes.new("ShaderNodeTexImage")
    texture.image=bpy.data.images.load(str(IMAGES/("pendant-"+cut)/"couronne-e.webp"),check_existing=True)
    texture.extension="EXTEND"
    emission=nodes.new("ShaderNodeEmission")
    tree.links.new(texture.outputs["Color"],emission.inputs["Color"])
    emission.inputs["Strength"].default_value=.98
    # The reference contributes to visible crown facets. Pavilion and girdle
    # surfaces, and every secondary ray, use diamond refraction/reflection.
    geom=nodes.new("ShaderNodeNewGeometry")
    normal_z=nodes.new("ShaderNodeSeparateXYZ");tree.links.new(geom.outputs["Normal"],normal_z.inputs[0])
    optical=nodes.new("ShaderNodeMapRange")
    optical.inputs["From Min"].default_value=.09;optical.inputs["From Max"].default_value=.41
    tree.links.new(normal_z.outputs["Z"],optical.inputs["Value"])
    fac=optical.outputs["Result"]
    value=nodes.new("ShaderNodeValue");value.name="Photographic weight"
    for factor in [nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"],texture.outputs["Alpha"],value.outputs[0]]:
        mul=nodes.new("ShaderNodeMath");mul.operation="MULTIPLY"
        tree.links.new(fac,mul.inputs[0]);tree.links.new(factor,mul.inputs[1]);fac=mul.outputs[0]
    mix=nodes.new("ShaderNodeMixShader");tree.links.new(fac,mix.inputs[0]);tree.links.new(glass.outputs[0],mix.inputs[1]);tree.links.new(emission.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],nodes.get("Material Output").inputs["Surface"])
    return mat


def studio():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    scene=bpy.context.scene
    scene.render.engine="CYCLES"
    scene.cycles.samples=args.samples;scene.cycles.use_denoising=False
    scene.cycles.seed=71;scene.cycles.max_bounces=14;scene.cycles.transmission_bounces=12
    scene.cycles.glossy_bounces=6;scene.cycles.diffuse_bounces=1
    scene.cycles.caustics_refractive=False;scene.cycles.caustics_reflective=False
    scene.render.film_transparent=True;scene.cycles.film_transparent_glass=False
    scene.render.resolution_x=scene.render.resolution_y=args.pixels;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG";scene.render.image_settings.color_mode="RGBA"
    scene.view_settings.view_transform="Standard"
    world=bpy.data.worlds.new("Daniely showroom");scene.world=world;world.use_nodes=True
    n=world.node_tree.nodes;n.clear();link=world.node_tree.links.new
    bg=n.new("ShaderNodeBackground");env=n.new("ShaderNodeTexEnvironment")
    env.image=bpy.data.images.load(str(IMAGES/"orbit-studio.webp"),check_existing=True)
    rot=n.new("ShaderNodeVectorRotate");rot.rotation_type="Z_AXIS";rot.inputs["Angle"].default_value=.68
    link(n.new("ShaderNodeTexCoord").outputs["Generated"],rot.inputs["Vector"])
    link(rot.outputs["Vector"],env.inputs["Vector"]);link(env.outputs["Color"],bg.inputs["Color"])
    bg.inputs["Strength"].default_value=1.15;link(bg.outputs[0],n.new("ShaderNodeOutputWorld").inputs[0])
    for p,w,h,e in [((-16,-10,22),10,24,2100),((13,5,16),6,17,1100),((2,20,8),9,8,700),((-10,-5,-12),3,13,300)]:
        light=bpy.data.lights.new("Softbox","AREA");light.shape="RECTANGLE";light.size=w;light.size_y=h;light.energy=e
        o=bpy.data.objects.new("Softbox",light);scene.collection.objects.link(o);o.location=p;o.rotation_euler=(-Vector(p)).to_track_quat("-Z","Y").to_euler()
    camera=bpy.data.cameras.new("Catalogue");camera.type="ORTHO"
    obj=bpy.data.objects.new("Camera",camera);scene.collection.objects.link(obj);scene.camera=obj
    metal=shader("Studio metal","ShaderNodeBsdfPrincipled",**{"Base Color":(.89,.89,.89,1),"Metallic":1.,"Roughness":.088})
    mat_m=shader("Gold mask","ShaderNodeEmission",Color=(1,0,0,1))
    mat_s=shader("Gem mask","ShaderNodeEmission",Color=(0,1,0,1))
    return scene,obj,metal,mat_m,mat_s


def prepare_gems(model, head, cut, centre_mat, melee_mat):
    # The fitting may rotate the head by 90 degrees on its chain. Using the
    # corresponding triangle coordinates from the source head rotates each
    # photograph with its real diamond, including the separate round melee.
    faces=model["gf"];polys=model["gv"][faces]
    original=head["gv"][head["gf"]]
    assert original.shape == polys.shape, "Stone faces diverged from the source head"
    src_edges=np.linalg.norm(original[:,0]-original[:,1],axis=1)
    dst_edges=np.linalg.norm(polys[:,0]-polys[:,1],axis=1)
    assert np.max(abs(src_edges-dst_edges))<.02
    count=int(head["central_count"])
    uv=np.empty((len(faces),3,2),dtype=np.float32)
    slices=[(0,count)]
    assert (len(faces)-count)%110==0
    slices.extend((i,i+110) for i in range(count,len(faces),110))
    for start,end in slices:
        xy=original[start:end,:,:2]
        lo=xy.min(axis=(0,1));span=np.ptp(xy,axis=(0,1))
        uv[start:end]=(xy-lo)/span
    stone=mesh_object("Stones",model["gv"],faces)
    data=stone.data;data.materials.append(centre_mat);data.materials.append(melee_mat)
    indices=np.ones(len(faces),dtype=np.int32);indices[:count]=0
    data.polygons.foreach_set("material_index",indices)
    layer=data.uv_layers.new(name="Source setting XY");layer.data.foreach_set("uv",uv.ravel())
    return stone


def aim(camera, product, angle, vertices, bounds):
    if angle=="front":direction=np.array([.0,.0,1.]);right=np.array([1.,0.,0.])
    elif angle=="complete":direction=np.array([-.12,-.50,.86]);right=np.array([1.,0.,0.])
    elif product=="ear":direction=np.array([.94,-.10,.36]);right=np.cross(np.array([0.,1.,0.]),direction)
    else:direction=np.array([.065,-.90,.47]);right=np.array([1.,0.,0.])
    direction/=np.linalg.norm(direction);right-=direction*np.dot(right,direction);right/=np.linalg.norm(right)
    up=np.cross(direction,right)
    from mathutils import Matrix
    camera.rotation_euler=Matrix((right,up,direction)).transposed().to_euler()
    if angle=="complete" or (angle=="profile" and product=="ear"):
        limits=vertices@np.stack([right,up],axis=1)
        extrema=np.array([limits.min(0),limits.max(0)])
        span=(extrema[1]-extrema[0]).max()
        xy=extrema.mean(0);scale=span*(1.16 if angle=="complete" else 1.23)
    else:
        centre=bounds.mean(0);ext=np.ptp(bounds,axis=0);xy=np.array([centre@right,centre@up])
        if product=="ear":scale=max(13.0,max(ext[:2])*1.35)
        elif angle=="front":scale=max(21.0,ext[0]*2.37,ext[1]*1.70)
        else:scale=max(19.,ext[0]*2.18,ext[1]*1.62)
    centre=right*xy[0]+up*xy[1]
    camera.location=Vector(centre+direction*120);camera.data.ortho_scale=scale
    camera.data.clip_end=450
    return {"mmPerPixel":float(scale/args.pixels),"right":right.tolist(),"up":up.tolist(),"centre":centre.tolist()}


def head_silhouette(head, camera_info):
    # A butterfly hidden by the lobe must never leak into the on-ear sprite.
    # Rasterize the head alone at double resolution; preserve Cycles antialiasing
    # on the photographed outline, removing only protruding hardware.
    side=args.pixels*2
    image=Image.new("L",(side,side)); draw=ImageDraw.Draw(image)
    centre=np.asarray(camera_info["centre"]);axes=np.stack([camera_info["right"],camera_info["up"]],axis=1)
    for vertices,faces in [(head["mv"],head["mf"]),(head["gv"],head["gf"])]:
        pts=(vertices-centre)@axes*(2/camera_info["mmPerPixel"])
        pts[:,0]+=side/2;pts[:,1]=side/2-pts[:,1]
        xy=np.rint(pts).astype(np.int32)
        for triangle in xy[faces].reshape(-1,6).tolist(): draw.polygon(triangle,fill=255)
    return image.filter(ImageFilter.MaxFilter(5)).resize((args.pixels,args.pixels),Image.Resampling.LANCZOS)


def grade(beauty,mask,product,pose,path,meta,head):
    rgb=beauty[:,:,:3];alpha=mask[:,:,3];weights=mask[:,:,:2]
    metal=weights[:,:,0]/np.maximum(weights.sum(2),1e-8)
    level=rgb@np.array([.2126,.7152,.0722],dtype=np.float32)
    t=MATERIALS["metal"]["yellow"]
    values=level[(metal>.97)&(alpha>.97)]
    if len(values):
        knots,idx=np.unique(np.quantile(values,MATERIALS["quantiles"]),return_index=True)
        tar=np.asarray(t["levels"])[idx]/255
        tone=np.interp(level,[0,*knots,1],[0,*np.clip(tar,knots-.23,knots+.23),1])
        golden=np.asarray(t["rgb"],np.float32)[np.rint(tone*255).astype(np.uint8)]/255
        rgb=golden*metal[:,:,None]+rgb*(1-metal[:,:,None])
    rgba=Image.fromarray(np.rint(np.clip(np.dstack([rgb,alpha]),0,1)*255).astype(np.uint8))
    b=rgba.getchannel("A").getbbox()
    if not b: raise RuntimeError("Empty photograph "+str(path))
    if product=="ear" and pose=="front":
        wearable=rgba.copy()
        wearable.putalpha(ImageChops.darker(rgba.getchannel("A"),head_silhouette(head,meta)))
        wearable_bounds=wearable.getchannel("A").getbbox()
        wearable.crop(wearable_bounds).save(path.with_name("face-cutout.webp"),quality=90,alpha_quality=100,method=5)
        meta["wearableBounds"]=list(wearable_bounds)
    w,h=rgba.size;yy,xx=np.mgrid[:h,:w]
    shade=.38*yy/h+.23*np.hypot(xx/w-.38,yy/h-.31)
    paper=np.array([250,248,245])-np.array([14,14,14])*shade[:,:,None]
    canvas=Image.fromarray(paper.astype("uint8")).convert("RGBA")
    shadow=rgba.getchannel("A").filter(ImageFilter.GaussianBlur(4.1 if pose=="front" else 5.8))
    shadow=shadow.point(lambda x:round(x*(.13 if product=="bracelet" else .10)))
    shade=Image.new("RGBA",(w,h),(80,64,48));shade.putalpha(shadow)
    canvas.alpha_composite(shade,dest=(0,4));canvas.alpha_composite(rgba)
    canvas.convert("RGB").save(path,quality=89,method=5)
    return {**meta,"alphaBounds":list(b)}


scene,camera,gold,mask_gold,mask_stones=studio();mats={cut:crown_material(cut) for cut in CUTS}
for cut in args.cut:
    for product in args.product:
        for style in args.style:
            src=args.data/"models"/product/style/cut/(str(args.weight)+".npz")
            if not src.exists(): raise FileNotFoundError(src)
            with np.load(src,allow_pickle=False) as model, np.load(args.data/"heads"/style/cut/(str(args.weight)+".npz"),allow_pickle=False) as head:
                bounds=model["head_bounds"] if "head_bounds" in model else np.stack([head["mv"].min(0),head["mv"].max(0)])
                vertices=model["mv"];normal=model["mn"] if "mn" in model else None
                settings=mesh_object("Metal",vertices,model["mf"],normal);settings.data.materials.append(gold)
                gems=prepare_gems(model,head,cut,mats[cut],mats["round"])
                out=args.data/"renders"/product/style/cut/str(args.weight);out.mkdir(parents=True,exist_ok=True)
                register={}
                for view in (["front","profile","complete"] if product=="bracelet" else ["front","profile"]):
                    camera_info=aim(camera,product,view,vertices,bounds)
                    k={"front":.84,"profile":.43 if product=="bracelet" else .22,"complete":.72}[view]
                    for m in (mats["round"],mats[cut]):m.node_tree.nodes["Photographic weight"].outputs[0].default_value=k
                    for role in ["photo","mask"]:
                        settings.data.materials[0]=gold if role=="photo" else mask_gold
                        gems.data.materials[0]=mats[cut] if role=="photo" else mask_stones
                        gems.data.materials[1]=mats["round"] if role=="photo" else mask_stones
                        scene.cycles.samples=args.samples if role=="photo" else 4
                        scene.render.filepath=str(tmp/(role+".png"));bpy.ops.render.render(write_still=True)
                    images=[]
                    for role in ["photo","mask"]:
                        with Image.open(tmp/(role+".png")) as im:images.append(np.asarray(im.convert("RGBA"),dtype=np.float32)/255)
                    register[view]=grade(*images,product,view,out/(view+".webp"),camera_info,head)
                (out/"framing.json").write_text(json.dumps(register,separators=(",",":"))+"\n")
                for obj in (settings,gems):
                    geom=obj.data;bpy.data.objects.remove(obj,do_unlink=True);bpy.data.meshes.remove(geom)
                print("FINISHED",product,style,cut,args.weight,flush=True)
