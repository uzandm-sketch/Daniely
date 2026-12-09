"""Render the fitted earring meshes at catalogue scale with the approved metal and diamond references.

Run from the site checkout with Blender 4: blender -b -t 6 -P scripts/render-prong-stud-photos.py
Arguments after -- can limit the run, for example -- --cut pear --weights 100 150.
"""
import argparse
import gzip
import json
import math
import struct
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "public/images"
METALS = json.loads((ROOT / "lib/studio-materials.json").read_text())
Y = np.array([.2126, .7152, .0722], dtype=np.float32)
FINISHES = ["yellow", "white", "rose"]
VIEWS = {"front": (0, -1, 0), "profile": (1, 0, 0),
         "basket": (1, 0, 0), "end": (1e-5, 0, 1)}
CUTS = ["round","oval","pear","marquise","emerald","princess","asscher","radiant","cushion","heart"]
parser = argparse.ArgumentParser()
parser.add_argument("--cut", nargs="+", choices=CUTS, default=CUTS)
parser.add_argument("--poses", nargs="+", choices=VIEWS, default=["front","profile"])
parser.add_argument("--weights", nargs="+", type=int, default=[100,150,200,250,300])
parser.add_argument("--samples", type=int, default=48)
parser.add_argument("--pixels", type=int, default=840)
parser.add_argument("--output", type=Path, default=IMAGES / "prong-studs")
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
TEMP = tempfile.TemporaryDirectory()
WORK = Path(TEMP.name)


def load_mesh(path):
    with gzip.open(path, "rb") as mesh:
        signature, vertices, indices, facets = struct.unpack("<4sIII", mesh.read(16))
        assert signature == b"DN3Q"
        def columns(n, scale, signed=True):
            flat = np.frombuffer(mesh.read(n*6), dtype=np.uint8).reshape(3, 2, n).astype(np.uint16)
            words = (flat[:,0] + (flat[:,1] << 8)).cumsum(1).astype(np.uint16)
            if not signed:
                return words.T
            return words.view(np.int16).T.astype(np.float64) / scale
        metal = columns(vertices,512)
        normals = columns(vertices,32767)
        faces = columns(indices//3,1,False)
        stone = columns(facets,2048)
        columns(facets,32767)
        assert not mesh.read(1)
        return metal, normals, faces, stone


def surface(name, shader, **inputs):
    m = bpy.data.materials.new(name); m.use_nodes=True
    nodes=m.node_tree.nodes; nodes.clear()
    n=nodes.new(shader); out=nodes.new("ShaderNodeOutputMaterial")
    for key,value in inputs.items(): n.inputs[key].default_value=value
    m.node_tree.links.new(n.outputs[0],out.inputs["Surface"])
    return m


def studio():
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    scene=bpy.context.scene
    scene.render.engine="CYCLES"
    scene.cycles.samples=args.samples
    scene.cycles.use_denoising=False
    scene.cycles.seed=47
    scene.cycles.max_bounces=18
    scene.cycles.transmission_bounces=14
    scene.cycles.glossy_bounces=8
    scene.cycles.diffuse_bounces=2
    scene.cycles.caustics_refractive=False
    scene.cycles.caustics_reflective=False
    scene.render.film_transparent=True
    scene.cycles.film_transparent_glass=False
    scene.render.resolution_x=scene.render.resolution_y=args.pixels
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG"
    scene.render.image_settings.color_mode="RGBA"
    scene.view_settings.view_transform="Standard"
    scene.view_settings.exposure=0
    world=bpy.data.worlds.new("Neutral showroom")
    scene.world=world;world.use_nodes=True
    nodes=world.node_tree.nodes; nodes.clear()
    out=nodes.new("ShaderNodeOutputWorld");bg=nodes.new("ShaderNodeBackground")
    env=nodes.new("ShaderNodeTexEnvironment")
    env.image=bpy.data.images.load(str(IMAGES/"orbit-studio.webp"))
    tc=nodes.new("ShaderNodeTexCoord");rot=nodes.new("ShaderNodeVectorRotate")
    rot.rotation_type="Z_AXIS";rot.inputs["Angle"].default_value=1.05
    links=world.node_tree.links
    links.new(tc.outputs["Generated"],rot.inputs["Vector"])
    links.new(rot.outputs["Vector"],env.inputs["Vector"])
    links.new(env.outputs["Color"],bg.inputs["Color"])
    bg.inputs["Strength"].default_value=.95
    links.new(bg.outputs[0],out.inputs[0])
    # Softboxes are visible in specular reflections even though the room is off camera.
    for pos,width,height,power in [((-15,-18,17),11,21,1550),((16,-5,12),6,20,1100),((-5,9,17),10,9,1000),((1,-4,-12),4,13,230)]:
        lamp=bpy.data.lights.new("Studio strip","AREA");lamp.shape="RECTANGLE";lamp.size=width;lamp.size_y=height;lamp.energy=power
        obj=bpy.data.objects.new("Softbox",lamp);scene.collection.objects.link(obj);obj.location=pos
        obj.rotation_euler=(-Vector(pos)).to_track_quat("-Z","Y").to_euler()
    cam=bpy.data.cameras.new("Catalogue");cam.type="ORTHO"
    camera=bpy.data.objects.new("Camera",cam);scene.collection.objects.link(camera);scene.camera=camera
    white=surface("Polished metal","ShaderNodeBsdfPrincipled",**{"Base Color":(.86,.86,.86,1),"Metallic":1,"Roughness":.095})
    gem=surface("Colourless brilliant","ShaderNodeBsdfGlass",Color=(.99,.995,1,1),IOR=2.417,Roughness=.0015)
    mid=surface("Metal matte","ShaderNodeEmission",Color=(1,0,0,1))
    did=surface("Diamond matte","ShaderNodeEmission",Color=(0,1,0,1))
    return scene,camera,white,gem,mid,did


def geometry(name, coords, faces, material, normals=None):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(coords.tolist(),[],faces.tolist());mesh.update()
    obj=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(material)
    if normals is not None:
        mesh.polygons.foreach_set("use_smooth", [True]*len(mesh.polygons))
        mesh.normals_split_custom_set_from_vertices(normals.tolist())
    return obj


def read_image(path):
    with Image.open(path) as im:
        return np.asarray(im.convert("RGBA"),dtype=np.float32)/255


def calibrated_values(values, mask, levels, maximum):
    samples=values[mask>.98]
    if len(samples)<60: return values
    source=np.quantile(samples,METALS["quantiles"])
    source, keep=np.unique(source,return_index=True)
    target=np.clip(np.asarray(levels)[keep]/255,source-maximum,source+maximum)
    return np.interp(values,[0,*source,1],[0,*target,1])


def reference_crown(cut):
    # Use the same photographed stone faceting as the catalogue. The pear source
    # is a registered Solitaire no. 3 crown with the three former claws masked.
    family = "ring-crowns-v1" if cut in ("round","oval","pear","emerald") else "diamond-facets"
    file = IMAGES/family/(cut+".webp")
    source=Image.open(file).convert("RGBA")
    if cut=="pear": source=source.transpose(Image.Transpose.ROTATE_180)
    source=source.crop(source.getchannel("A").point(lambda p:255 if p>135 else 0).getbbox())
    return source


def projected_gem(gem, right, up, centre, scale, shape):
    pts=np.column_stack([(gem@right-centre[0])/scale+.5,.5-(gem@up-centre[1])/scale])*shape
    outline=Image.new("L",(shape,shape))
    draw=ImageDraw.Draw(outline)
    for tri in pts.reshape(-1,3,2): draw.polygon([tuple(x) for x in tri],fill=255)
    return np.asarray(outline)


def registered_photo(cut, silhouette, rgb):
    source=reference_crown(cut)
    alpha=source.getchannel("A")
    # The convex outer silhouette bridges old prong occlusions. Their masked
    # centres retain the actual light-traced diamond below the registration.
    from mathutils.geometry import convex_hull_2d
    arr=np.asarray(alpha)>90
    points=[]
    for y,row in enumerate(arr):
        xs=np.flatnonzero(row)
        if len(xs): points.extend([Vector((int(xs[0]),y)),Vector((int(xs[-1]),y))])
    hull=Image.new("L",source.size);d=ImageDraw.Draw(hull)
    d.polygon([tuple(points[i]) for i in convex_hull_2d(points)],fill=255)
    h=np.asarray(hull)
    dest=np.zeros((*silhouette.shape,4),dtype=np.float32)
    ys=np.flatnonzero(np.any(silhouette,axis=1));sy0,sy1=ys[0],ys[-1]
    for y in ys:
        xs=np.flatnonzero(silhouette[y]); x0,x1=xs[0],xs[-1]
        sy=(y-sy0)/(sy1-sy0)*(source.height-1)
        srcxs=np.flatnonzero(h[round(sy)])
        if len(srcxs)<2:continue
        a,b=srcxs[0],srcxs[-1]
        patch=source.resize((x1-x0+1,1),Image.Resampling.BILINEAR,
            box=(max(0,a),max(0,sy-.6),min(source.width,b+1),min(source.height,sy+.6)))
        dest[y,x0:x1+1]=np.asarray(patch,dtype=np.float32)/255
    ref=dest[:,:,:3];light=ref@Y
    # White and steel diamond reflections match the round reference across all golds.
    ref=light[:,:,None]+.32*(ref-light[:,:,None])
    blend=dest[:,:,3:4]*.80
    return rgb*(1-blend)+ref*blend


def write_views(cut,weight,pose,beauty,ids,silhouette,scale):
    rgb=beauty[:,:,:3]; alpha=ids[:,:,3];metal=ids[:,:,0]
    gem=ids[:,:,1]
    # Mask colours are pure red or green, normalized before they are mixed so
    # antialiased edges keep their fractional coverage against the background.
    metal=metal/(metal+gem+1e-8); stone=1-metal
    stone_rgb=rgb.copy()
    if pose=="front": stone_rgb=registered_photo(cut,silhouette,rgb)
    light=stone_rgb@Y
    adjusted=calibrated_values(light,stone*alpha,METALS["diamond"]["levels"],.09).astype(np.float32)
    stone_rgb=np.clip((adjusted-light)[:,:,None]+stone_rgb,0,1)
    before=rgb@Y
    out=args.output/cut/str(weight);out.mkdir(parents=True,exist_ok=True)
    if pose=="front" and weight==100:
        surface_alpha=np.where(silhouette>0,gem*alpha,0)
        crown=Image.fromarray(np.rint(np.dstack([stone_rgb,surface_alpha])*255).astype(np.uint8))
        bounds=Image.fromarray(silhouette).getbbox()
        crown=crown.crop(bounds).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        crown.thumbnail((350,540),Image.Resampling.LANCZOS)
        crown.save(out.parent/"crown.webp",quality=90,method=5,alpha_quality=100,exact=True)
    for colour in FINISHES:
        tone=METALS["metal"][colour]
        exposure=calibrated_values(before,metal*alpha,tone["levels"],.24)
        metal_rgb=np.asarray(tone["rgb"],dtype=np.float32)[np.rint(exposure*255).astype(np.uint8)]/255
        final=metal_rgb*metal[:,:,None]+stone_rgb*stone[:,:,None]
        pix=np.dstack([final,alpha]);obj=Image.fromarray(np.rint(np.clip(pix,0,1)*255).astype(np.uint8))
        bbox=obj.getchannel("A").getbbox()
        if pose=="front":
            obj=obj.crop(bbox)
            if colour=="yellow":
                calibration=out.parent/"calibration.json"
                sizes=json.loads(calibration.read_text()) if calibration.exists() else {}
                sizes[str(weight)]=round(obj.height*scale/args.pixels,4)
                calibration.write_text(json.dumps(sizes,indent=2)+"\n")
            obj.save(out/(colour+"-cutout.webp"),quality=91,method=5,alpha_quality=100,exact=True)
        else:
            w,h=obj.size
            yy,xx=np.mgrid[:h,:w]
            shade=(.37*(yy/h)+.22*np.hypot(xx/w-.37,yy/h-.28))
            paper=np.array([250,247,244])-np.array([14,14,13])*shade[:,:,None]
            backdrop=Image.fromarray(paper.astype(np.uint8)).convert("RGBA")
            # A subdued contact shadow sits under the lower edge of the settled stud.
            sh=Image.new("L",(w,h));sd=ImageDraw.Draw(sh)
            x0,y0,x1,y1=bbox
            footprint=obj.getchannel("A").crop(bbox).resize((x1-x0,max(6,(y1-y0)//20)),Image.Resampling.LANCZOS)
            sh.paste(footprint,(x0,y1-2));sh=sh.filter(ImageFilter.GaussianBlur(w*.012)).point(lambda v:round(v*.15))
            tint=Image.new("RGBA",(w,h),(76,58,37));tint.putalpha(sh);backdrop.alpha_composite(tint);backdrop.alpha_composite(obj)
            backdrop.convert("RGB").save(out/(colour+"-"+pose+".webp"),quality=89,method=5)


def frame(scene,camera,direction,coords,pose):
    direction=Vector(direction).normalized()
    orient=(-direction).to_track_quat("-Z","Y");camera.rotation_euler=orient.to_euler()
    right=np.array(orient@Vector((1,0,0)));up=np.array(orient@Vector((0,1,0)))
    sx,sy=coords@right,coords@up
    mid=np.array([(sx.max()+sx.min())/2,(sy.max()+sy.min())/2])
    centre=right*mid[0]+up*mid[1]+np.array(direction)*np.mean(coords@np.array(direction))
    camera.location=Vector(centre)+direction*65
    # Front PNGs are tight crops. All profiles share one mm-to-pixel scale.
    scale = 20.8
    if pose in ("front", "basket", "end"):
        margin = 1.06 if pose=="front" else 1.22
        scale = max(np.ptp(sx),np.ptp(sy))*margin
    camera.data.ortho_scale=scale
    return right,up,mid,scale


scene,camera,white,diamond,matt_metal,matt_gem=studio()
for cut in args.cut:
    for weight in args.weights:
        v,n,f,g=load_mesh(ROOT/"public/models/prong-studs"/cut/(str(weight)+".bin"))
        # The viewer normalizes physical millimetres by 1.63 for these models.
        v,g=v/1.63,g/1.63
        settings=geometry("Setting",v,f,white,n)
        stone=geometry("Stone",g,np.arange(len(g)).reshape(-1,3),diamond)
        for pose in args.poses:
            direction=VIEWS[pose]
            framed = v[v[:,1] < g[:,1].max()+1.2] if pose in ("basket", "end") else v
            right,up,mid,scale=frame(scene,camera,direction,np.vstack([framed,g]),pose)
            for name,materials in [("beauty",(white,diamond)),("ids",(matt_metal,matt_gem))]:
                settings.data.materials[0],stone.data.materials[0]=materials
                scene.cycles.samples=args.samples if name=="beauty" else 8

                scene.render.filepath=str(WORK/(name+".png"));bpy.ops.render.render(write_still=True)
            silhouette=projected_gem(g,right,up,mid,scale,args.pixels) if pose=="front" else None
            write_views(cut,weight,pose,read_image(WORK/"beauty.png"),read_image(WORK/"ids.png"),silhouette,scale)
        for obj in (stone,settings):
            mesh=obj.data;bpy.data.objects.remove(obj,do_unlink=True);bpy.data.meshes.remove(mesh)
        print("Finished",cut,weight,flush=True)
